import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { IdeaForm } from './idea-form';
import { ModuleCatalogItem } from './module-catalog.service';

/** Decir qué mejorar sin salir de donde se está: lo que se tiene abierto sigue detrás, tal cual. */
@Component({
  selector: 'app-feedback-dialog',
  imports: [IdeaForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './feedback-dialog.scss',
  template: `
    <dialog #dialog aria-labelledby="feedback-title" (close)="closed.emit()">
      <header>
        <h2 id="feedback-title">Feedback</h2>
        <button type="button" class="close" aria-label="Cerrar" (click)="dialog.close()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <app-idea-form
        [authenticated]="authenticated()"
        [modules]="modules()"
        [about]="about()"
        (login)="login.emit()"
      />
      <button type="button" class="all" (click)="dialog.close(); all.emit()">
        Ver lo que ya se ha pedido
      </button>
    </dialog>
  `,
})
export class FeedbackDialog {
  readonly authenticated = input(false);
  readonly modules = input<readonly ModuleCatalogItem[]>([]);
  readonly about = input<string | null>(null);
  readonly login = output<void>();
  readonly all = output<void>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }
}
