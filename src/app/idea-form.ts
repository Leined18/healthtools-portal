import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GENERAL, readable } from './idea-board';
import { explain, Idea, IdeasService } from './ideas.service';
import { MeToo } from './me-too';
import { ModuleCatalogItem } from './module-catalog.service';
import { similarIdeas } from './similar-ideas';

/** Escribir en Feedback. El mismo formulario en su página y en el cuadro que se abre desde cualquier módulo. */
@Component({
  selector: 'app-idea-form',
  imports: [MeToo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './idea-form.scss',
  template: `
    <form (submit)="propose($event, text, alias, module)">
      <label for="idea-text">¿Qué mejorarías?</label>
      <textarea
        #text
        id="idea-text"
        rows="3"
        maxlength="1000"
        aria-describedby="idea-hint"
        placeholder="Me gustaría que…"
        (input)="write(text.value)"
      ></textarea>
      @if (similar().length) {
        <div class="similar" role="status">
          <p><strong>¿Es alguna de estas?</strong> Súmate y tendrá más fuerza.</p>
          <ul>
            @for (idea of similar(); track idea.id) {
              @let words = readable(idea.text);
              <li>
                <span>{{ words.title || words.body }}</span>
                <app-me-too [idea]="idea" [disabled]="busy()" (pressed)="supported.emit(idea)" />
              </li>
            }
          </ul>
        </div>
      }
      <label for="idea-module">De qué va</label>
      <select #module id="idea-module">
        <option value="">{{ general }}</option>
        @for (option of modules(); track option.id) {
          <option [value]="option.id" [selected]="option.id === about()">{{ option.name }}</option>
        }
      </select>
      <label for="idea-alias">Cómo firmas <span class="hint">(opcional)</span></label>
      <input #alias id="idea-alias" type="text" maxlength="30" autocomplete="nickname" />
      <p id="idea-hint" class="hint">
        Es público, también para quien no tiene cuenta: no escribas datos personales ni de salud.
      </p>
      @if (!authenticated()) {
        <p class="hint">
          Sin cuenta, se publica cuando lo revisamos.
          <button class="link" type="button" (click)="login.emit()">Inicia sesión</button> para
          verlo al momento.
        </p>
      }
      @if (problem()) {
        <p class="problem" role="alert">{{ problem() }}</p>
      }
      <button class="send" type="submit" [disabled]="busy()">Enviar</button>
      <p class="sent" role="status">
        @switch (sent()) {
          @case ('published') {
            ¡Gracias! Ya está en Feedback.
          }
          @case ('pending') {
            ¡Gracias! Ha llegado. Se verá en Feedback cuando lo revisemos.
          }
        }
      </p>
    </form>
  `,
})
export class IdeaForm {
  readonly authenticated = input(false);
  readonly modules = input<readonly ModuleCatalogItem[]>([]);
  /** Módulo que sale elegido: el que se está usando. */
  readonly about = input<string | null>(null);
  /** Lo que ya se ha escrito, para enseñar lo que se le parece. */
  readonly known = input<readonly Idea[]>([]);
  readonly login = output<void>();
  readonly supported = output<Idea>();
  /** Se ha publicado. Lo que queda por revisar no se anuncia. */
  readonly published = output<Idea>();

  protected readonly general = GENERAL;
  protected readonly readable = readable;
  protected readonly draft = signal('');
  protected readonly similar = computed(() => similarIdeas(this.draft(), this.known()));
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly sent = signal<'published' | 'pending' | null>(null);

  private readonly api = inject(IdeasService);
  private readonly destroyRef = inject(DestroyRef);

  protected write(text: string): void {
    this.sent.set(null);
    this.draft.set(text);
  }

  protected propose(
    event: Event,
    text: HTMLTextAreaElement,
    alias: HTMLInputElement,
    module: HTMLSelectElement,
  ): void {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    if (!text.value.trim()) {
      text.focus();
      return;
    }
    this.sent.set(null);
    this.problem.set('');
    this.busy.set(true);
    this.api
      .propose(text.value, alias.value, module.value || null, this.authenticated())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (idea) => {
          this.busy.set(false);
          text.value = '';
          this.draft.set('');
          const pending = idea.status === 'PENDING';
          this.sent.set(pending ? 'pending' : 'published');
          if (!pending) {
            this.published.emit(idea);
          }
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.problem.set(explain(error));
        },
      });
  }
}
