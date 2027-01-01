import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AuthenticatedProfileService,
  AuthenticatedUserProfile,
} from './authenticated-profile.service';
import { explain } from './ideas.service';

/** Pide el nombre a quien entra solo con su correo: sin él, los demás no saben quién es. */
@Component({
  selector: 'app-ask-name',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './ask-name.scss',
  template: `
    <dialog #dialog aria-labelledby="ask-name-title" (close)="closed.emit()">
      <form (submit)="save($event, name)" novalidate>
        <h2 id="ask-name-title">¿Cómo te llamas?</h2>
        <p id="ask-name-hint">
          Es el nombre que verán las personas con las que compartes VitaTools. No verán tu correo.
        </p>
        <label for="ask-name">Tu nombre</label>
        <input
          #name
          id="ask-name"
          type="text"
          maxlength="80"
          autocomplete="name"
          aria-describedby="ask-name-hint ask-name-problem"
          [attr.aria-invalid]="problem() ? 'true' : null"
        />
        <p id="ask-name-problem" class="problem" role="alert">{{ problem() }}</p>
        <div class="actions">
          <button class="later" type="button" (click)="dialog.close()">Ahora no</button>
          <button class="save" type="submit" [disabled]="saving()">
            {{ saving() ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class AskName {
  readonly named = output<AuthenticatedUserProfile>();
  /** Lo deja para otro momento: se le pedirá la próxima vez que entre. */
  readonly closed = output<void>();

  protected readonly saving = signal(false);
  protected readonly problem = signal('');

  private readonly profiles = inject(AuthenticatedProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected save(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    const name = input.value.trim();
    if (!name || name.includes('@')) {
      this.problem.set(name ? 'Escribe tu nombre, no tu correo.' : 'Escribe tu nombre.');
      input.focus();
      return;
    }
    this.saving.set(true);
    this.problem.set('');
    this.profiles
      .rename(name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile) => this.named.emit(profile),
        error: (error: unknown) => {
          this.saving.set(false);
          this.problem.set(explain(error));
        },
      });
  }
}
