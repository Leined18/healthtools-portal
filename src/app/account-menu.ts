import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ModuleCatalogItem } from './module-catalog.service';

/** Menú de la cuenta: quién ha entrado, lo que sirve a toda la plataforma (Administración, ideas) y salir. */
@Component({
  selector: 'app-account-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './account-menu.scss',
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
      aria-controls="account-menu"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="'Tu cuenta: ' + (name() || 'sesión iniciada')"
      (click)="open.set(!open())"
    >
      <span class="avatar" aria-hidden="true">{{ initials() || '·' }}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>
    @if (open()) {
      <div id="account-menu" class="menu">
        @if (name()) {
          <p class="who">{{ name() }}</p>
        }
        @for (module of modules(); track module.id) {
          <button type="button" (click)="choose(module)">{{ module.name }}</button>
        }
        @if (inModule(); as name) {
          <button type="button" (click)="open.set(false); install.emit()">
            Instalar {{ name }} como app
          </button>
        }
        <button type="button" (click)="open.set(false); ideas.emit()">Feedback</button>
        <button class="logout" type="button" (click)="open.set(false); logout.emit()">
          Cerrar sesión
        </button>
      </div>
    }
  `,
})
export class AccountMenu {
  readonly name = input<string | null>(null);
  readonly initials = input('');
  readonly modules = input<readonly ModuleCatalogItem[]>([]);
  /** Nombre del módulo abierto, que se puede instalar como app propia; null fuera de uno. */
  readonly inModule = input<string | null>(null);
  readonly install = output<void>();
  readonly opened = output<ModuleCatalogItem>();
  readonly ideas = output<void>();
  readonly logout = output<void>();

  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected choose(module: ModuleCatalogItem): void {
    this.open.set(false);
    this.opened.emit(module);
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
