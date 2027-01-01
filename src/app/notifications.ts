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
import {
  catchError,
  filter,
  fromEvent,
  merge,
  of,
  skip,
  Subject,
  switchMap,
  tap,
  timer,
} from 'rxjs';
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
      <section
        #panel
        tabindex="-1"
        id="notifications"
        class="panel"
        aria-labelledby="notifications-title"
      >
        <header class="head">
          <h2 id="notifications-title">Notificaciones</h2>
          <button
            type="button"
            class="round"
            title="Actualizar"
            aria-label="Actualizar las notificaciones"
            [class.turning]="loading()"
            [disabled]="loading()"
            (click)="refresh()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
            </svg>
          </button>
        </header>
        @if (list(); as l) {
          @for (item of l.items; track item.id) {
            <article class="item" [class.new]="fresh().has(item.id)">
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
              <button
                type="button"
                class="round remove"
                title="Quitar"
                [attr.aria-label]="'Quitar la notificación: ' + item.title"
                (click)="remove([item])"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>
              </button>
            </article>
          } @empty {
            <p>No tienes notificaciones.</p>
          }
          @if (l.more > 0) {
            <p>Y {{ l.more }} más por atender.</p>
          }
          @if (l.items.length > 1) {
            <button type="button" class="link clear" (click)="remove(l.items)">Quitar todas</button>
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
        }
        @if (problem(); as message) {
          <p role="alert">{{ message }}</p>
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
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly max = MAX_ANNOUNCEMENT;
  protected readonly open = signal(false);
  protected readonly list = signal<NotificationList | null>(null);
  protected readonly failed = signal(false);
  protected readonly writing = signal(false);
  protected readonly draft = signal('');
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly loading = signal(false);
  /** Lo que era nuevo al abrir la campana: se señala hasta cerrarla, aunque ya no cuente. */
  protected readonly fresh = signal<ReadonlySet<string>>(new Set());
  /** Lo visto y lo quitado en esta visita: una lectura que ya iba de camino no lo devuelve. */
  private readonly seen = new Set<string>();
  private readonly removed = new Set<string>();
  private readonly asked = new Subject<void>();

  protected readonly total = computed(() => {
    return this.list()?.items.filter(({ unread }) => unread).length ?? 0;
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
      this.asked,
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
        tap(() => this.loading.set(true)),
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
          this.show(list);
        }
        this.loading.set(false);
      });
  }

  protected toggle(): void {
    this.open.update((open) => !open);
    if (this.open()) {
      this.fresh.set(new Set());
      this.problem.set(null);
      this.markSeen();
      this.asked.next();
    }
  }

  /** A petición de la persona se pregunta a todos, también a Almacén. */
  protected refresh(): void {
    this.service.almacenChanged();
    this.asked.next();
  }

  /** Las quita de la campana. Lo que espera respuesta sigue esperándola en su sitio. */
  protected remove(items: readonly Notification[]): void {
    const ids = items.map(({ id }) => id);
    ids.forEach((id) => this.removed.add(id));
    this.problem.set(null);
    this.list.update((list) => list && this.without(list));
    // El botón pulsado desaparece con lo quitado: quien usa teclado sigue dentro de la lista.
    this.panel()?.nativeElement.focus({ preventScroll: true });
    this.service.mark(ids, true).subscribe({
      // Puede que ahora quepan otras que no cabían.
      next: () => this.asked.next(),
      error: () => {
        ids.forEach((id) => this.removed.delete(id));
        this.fail('No se pudo quitar. Inténtalo de nuevo.');
        this.asked.next();
      },
    });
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

  private show(list: NotificationList): void {
    this.list.set(this.without(list));
    if (this.open()) {
      this.markSeen();
    }
  }

  private without({ items, more }: NotificationList): NotificationList {
    return {
      items: items
        .filter(({ id }) => !this.removed.has(id))
        .map((item) => (this.seen.has(item.id) ? { ...item, unread: false } : item)),
      more,
    };
  }

  /** Lo que se está viendo deja de contar. */
  private markSeen(): void {
    const ids = (this.list()?.items ?? []).filter(({ unread }) => unread).map(({ id }) => id);
    if (ids.length) {
      ids.forEach((id) => this.seen.add(id));
      this.fresh.update((fresh) => new Set([...fresh, ...ids]));
      this.list.update((list) => list && this.without(list));
      // Si falla, la próxima visita los vuelve a contar.
      this.service.mark(ids, false).subscribe({ error: () => undefined });
    }
  }

  private fail(message: string): void {
    this.busy.set(false);
    this.problem.set(message);
  }
}
