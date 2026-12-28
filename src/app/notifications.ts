import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, exhaustMap, filter, fromEvent, merge, of, skip, timer } from 'rxjs';
import { Notification, NotificationList, NotificationsService } from './notifications.service';

/** Cada cuánto se mira si hay algo nuevo con la página a la vista. */
const EVERY_MS = 2 * 60_000;

/** La campana de la barra superior: cuántas cosas esperan a la administración y cuáles son. */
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
      (click)="open.set(!open())"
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
            <button type="button" class="item" (click)="choose(item)">
              <strong>{{ item.title }}</strong>
              <span class="detail">{{ item.detail }}</span>
              <time [attr.datetime]="item.at">{{ item.at | date: 'd/M/yyyy, H:mm' }}</time>
            </button>
          } @empty {
            <p>No tienes nada pendiente.</p>
          }
          @if (l.total > l.items.length) {
            <p>Y {{ l.total - l.items.length }} más.</p>
          }
        } @else {
          <p>{{ failed() ? 'No se pudieron cargar. Se volverá a intentar.' : 'Cargando…' }}</p>
        }
      </section>
    }
    <span class="ht-visually-hidden" role="status">{{ total() > 0 ? label() : '' }}</span>
  `,
})
export class Notifications {
  /** Si se está viendo el buzón de ideas: al entrar o salir se vuelve a mirar, porque ahí se deciden. */
  readonly inIdeas = input(false);
  /** Quiere atenderla: las solicitudes se deciden en Administración y las ideas, en el buzón. */
  readonly opened = output<Notification['kind']>();

  private readonly service = inject(NotificationsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly open = signal(false);
  protected readonly list = signal<NotificationList | null>(null);
  protected readonly failed = signal(false);
  protected readonly total = computed(() => this.list()?.total ?? 0);
  protected readonly label = computed(() => {
    const total = this.total();
    return total === 0
      ? 'Notificaciones'
      : `Notificaciones: ${total} ${total === 1 ? 'pendiente' : 'pendientes'}`;
  });

  constructor() {
    // Al abrir la página, al volver a ella y cada poco mientras se ve. Si falla, se queda lo último que se supo.
    merge(
      timer(0, EVERY_MS),
      toObservable(this.inIdeas).pipe(skip(1)),
      fromEvent(document, 'visibilitychange'),
    )
      .pipe(
        filter(() => document.visibilityState === 'visible'),
        exhaustMap(() => this.service.pending().pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((list) => {
        this.failed.set(list === null);
        if (list) {
          this.list.set(list);
        }
      });
  }

  protected choose(item: Notification): void {
    this.open.set(false);
    this.opened.emit(item.kind);
  }

  protected closeIfOutside(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  protected closeAndFocus(): void {
    if (this.open()) {
      this.open.set(false);
      this.trigger().nativeElement.focus();
    }
  }
}
