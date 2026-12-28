import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, filter, fromEvent, merge, of, skip, switchMap, tap, timer } from 'rxjs';
import { Notification, NotificationList, NotificationsService } from './notifications.service';

/** Cada cuánto se mira si hay algo nuevo con la página a la vista. */
const EVERY_MS = 2 * 60_000;
/** El mismo límite que comprueba el servidor. */
const MAX_ANNOUNCEMENT = 300;

/** La campana de la barra superior: lo que espera respuesta y los avisos de quien ha entrado. */
@Component({
  selector: 'app-notifications',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './notifications.scss',
  host: {
    '(document:click)': 'closeIfOutside($event)',
    '(document:keydown.escape)': 'closeAndFocus()',
    // Un clic dentro del iframe de un módulo no llega a este documento, pero la ventana pierde el foco.
    '(window:blur)': 'open.set(false)',
  },
  template: `
    <button
      #trigger
      class="trigger"
      type="button"
      title="Notificaciones"
      aria-controls="notifications"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="label()"
      (click)="toggle()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16ZM10 21h4" />
      </svg>
      @if (total() > 0) {
        <span class="count" aria-hidden="true">{{ total() > 9 ? '9+' : total() }}</span>
      }
    </button>
    @if (open()) {
      <section id="notifications" class="panel" aria-labelledby="notifications-title">
        <h2 id="notifications-title">Notificaciones</h2>
        @if (list(); as l) {
          @for (item of l.items; track item.id) {
            <article class="item" [class.new]="item.waiting || item.unread">
              @if (item.opens) {
                <button type="button" class="title" (click)="choose(item)">
                  {{ item.title }}
                </button>
              } @else {
                <strong class="title">{{ item.title }}</strong>
              }
              <span class="detail" [class.whole]="item.announcement">{{ item.detail }}</span>
              <span class="foot">
                <time [attr.datetime]="item.at">{{ item.at | date: 'd/M/yyyy, H:mm' }}</time>
                @if (admin() && item.announcement) {
                  <button type="button" class="link" [disabled]="busy()" (click)="withdraw(item)">
                    Retirar
                  </button>
                }
              </span>
            </article>
          } @empty {
            <p>No tienes notificaciones.</p>
          }
          @if (l.more > 0) {
            <p>Y {{ l.more }} más por atender.</p>
          }
        } @else {
          <p>{{ failed() ? 'No se pudieron cargar. Se volverá a intentar.' : 'Cargando…' }}</p>
        }
        @if (admin()) {
          @if (writing()) {
            <form #form class="announce" (submit)="announce($event)">
              <label for="announcement">Mensaje para todas las personas</label>
              <textarea
                id="announcement"
                rows="3"
                [attr.maxlength]="max"
                [value]="draft()"
                (input)="draft.set($any($event.target).value)"
              ></textarea>
              <div class="actions">
                <button type="button" class="link" (click)="writing.set(false)">Cancelar</button>
                <button type="submit" class="send" [disabled]="busy() || !draft().trim()">
                  Enviar a todos
                </button>
              </div>
            </form>
          } @else {
            <button type="button" class="link write" (click)="write()">Avisar a todos</button>
          }
          @if (problem(); as message) {
            <p role="alert">{{ message }}</p>
          }
        }
      </section>
    }
    <span class="ht-visually-hidden" role="status">{{ total() > 0 ? label() : '' }}</span>
  `,
})
export class Notifications {
  /** Quien ha entrado administra VitaTools: ve lo que espera una decisión y puede escribir a todos. */
  readonly admin = input(false);
  /** Tiene acceso a HomeTools: le pueden invitar a un espacio. */
  readonly home = input(false);
  /** Si se está viendo el buzón de ideas: al entrar o salir se vuelve a mirar, porque ahí se deciden. */
  readonly inIdeas = input(false);
  /** Si se está usando Almacén: al salir de él se le vuelve a preguntar, porque ahí se atiende lo suyo. */
  readonly inAlmacen = input(false);
  /** Quiere ir a donde se atiende o se ve. */
  readonly opened = output<Pick<Notification, 'opens' | 'entry'>>();

  private readonly service = inject(NotificationsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly form = viewChild<ElementRef<HTMLFormElement>>('form');
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly max = MAX_ANNOUNCEMENT;
  protected readonly open = signal(false);
  protected readonly list = signal<NotificationList | null>(null);
  protected readonly failed = signal(false);
  protected readonly writing = signal(false);
  protected readonly draft = signal('');
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  /** Hasta qué fecha ha visto los avisos en esta visita: en la lista siguen marcados como nuevos, pero ya no cuentan. */
  private readonly seenUntil = signal('');

  protected readonly total = computed(() => {
    const list = this.list();
    return list
      ? list.more + list.items.filter((item) => item.waiting || this.isUnseen(item)).length
      : 0;
  });
  protected readonly label = computed(() => {
    const total = this.total();
    return total === 0
      ? 'Notificaciones'
      : `Notificaciones: ${total} ${total === 1 ? 'nueva' : 'nuevas'}`;
  });
  private readonly context = computed(() => `${this.inIdeas()} ${this.admin()} ${this.home()}`);

  constructor() {
    // Al abrir la página, al volver a ella y cada poco mientras se ve. Si falla, se queda lo último que se supo.
    merge(
      timer(0, EVERY_MS),
      toObservable(this.context).pipe(skip(1)),
      fromEvent(document, 'visibilitychange'),
      // Al salir de un módulo: quizá se atendió ahí algo de la lista.
      fromEvent(window, 'focus').pipe(
        tap(() => {
          if (this.inAlmacen()) {
            this.service.almacenChanged();
          }
        }),
      ),
      toObservable(this.inAlmacen).pipe(
        skip(1),
        tap(() => this.service.almacenChanged()),
      ),
    )
      .pipe(
        filter(() => document.visibilityState === 'visible'),
        switchMap(() =>
          this.service
            .load({ admin: this.admin(), home: this.home() })
            .pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((list) => {
        this.failed.set(list === null);
        if (list) {
          this.list.set(list);
        }
      });
  }

  protected toggle(): void {
    this.open.update((open) => !open);
    if (this.open()) {
      this.markSeen();
    }
  }

  protected choose({ opens, entry }: Notification): void {
    this.open.set(false);
    this.opened.emit({ opens, entry });
  }

  /** Abre el mensaje para todos, listo para escribir y con «Enviar» a la vista aunque la lista sea larga. */
  protected write(): void {
    this.writing.set(true);
    afterNextRender(
      () => {
        const form = this.form()?.nativeElement;
        form?.querySelector('textarea')?.focus({ preventScroll: true });
        form?.scrollIntoView?.({ block: 'end' });
      },
      { injector: this.injector },
    );
  }

  protected announce(event: Event): void {
    event.preventDefault();
    const text = this.draft().trim();
    if (!text || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    this.service.announce(text).subscribe({
      next: (sent) => {
        this.busy.set(false);
        this.writing.set(false);
        this.draft.set('');
        this.list.update((list) => {
          const items = list?.items ?? [];
          const waiting = items.filter((item) => item.waiting);
          const notices = items.filter((item) => !item.waiting);
          return { items: [...waiting, sent, ...notices], more: list?.more ?? 0 };
        });
        this.markSeen();
      },
      error: () => this.fail('No se pudo enviar. Inténtalo de nuevo.'),
    });
  }

  protected withdraw(item: Notification): void {
    this.busy.set(true);
    this.problem.set(null);
    this.service.withdraw(item.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.list.update(
          (list) => list && { ...list, items: list.items.filter(({ id }) => id !== item.id) },
        );
      },
      error: () => this.fail('No se pudo retirar. Inténtalo de nuevo.'),
    });
  }

  protected closeIfOutside(event: Event): void {
    // El camino, y no el destino: al pulsar «Avisar a todos» el botón desaparece antes de que el clic llegue aquí.
    if (!event.composedPath().includes(this.host.nativeElement)) {
      this.open.set(false);
    }
  }

  protected closeAndFocus(): void {
    if (this.open()) {
      this.open.set(false);
      this.trigger().nativeElement.focus();
    }
  }

  private markSeen(): void {
    const newest = this.list()
      ?.items.filter((item) => this.isUnseen(item))
      .map(({ at }) => at)
      .sort()
      .at(-1);
    if (newest) {
      this.seenUntil.set(newest);
      // Si falla, la próxima visita los vuelve a contar.
      this.service.markSeen(newest).subscribe({ error: () => undefined });
    }
  }

  private isUnseen(item: Notification): boolean {
    return item.unread && item.at > this.seenUntil();
  }

  private fail(message: string): void {
    this.busy.set(false);
    this.problem.set(message);
  }
}
