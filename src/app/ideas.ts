import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription } from 'rxjs';
import { Idea, IdeasService, IdeaStatus } from './ideas.service';

const STATUS_NAMES: Record<IdeaStatus, string> = {
  PENDING: 'Por revisar',
  NEW: 'Nueva',
  ACCEPTED: 'Aceptada',
  DONE: 'Hecha',
  DECLINED: 'Descartada',
};

/** Buzón de ideas, en su propia página: cualquiera lee y escribe, y decide la administración. */
@Component({
  selector: 'app-ideas',
  imports: [DatePipe],
  templateUrl: './ideas.html',
  styleUrl: './ideas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Ideas {
  readonly authenticated = input(false);
  readonly admin = input(false);
  readonly login = output<void>();

  protected readonly statusNames = STATUS_NAMES;
  protected readonly statuses = Object.keys(STATUS_NAMES) as IdeaStatus[];
  protected readonly ideas = signal<Idea[]>([]);
  protected readonly more = signal(false);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  /** Qué fue de la última idea enviada: publicada o a la espera de revisión. */
  protected readonly sent = signal<'published' | 'pending' | null>(null);
  /** Fallo al leer el buzón y fallo al hacer algo en él: cada uno se ve en su sitio. */
  protected readonly loadProblem = signal('');
  protected readonly problem = signal('');
  /** Idea que se va a borrar, a falta de confirmarlo. */
  protected readonly deleting = signal<string | null>(null);

  /** Idea que se está cambiando. */
  protected readonly editing = signal<string | null>(null);

  private readonly api = inject(IdeasService);
  private readonly destroyRef = inject(DestroyRef);
  private reading: Subscription | null = null;
  private page = 0;

  constructor() {
    // Al entrar o salir de la cuenta cambia cuáles son mías.
    effect(() => {
      this.authenticated();
      untracked(() => this.load(0));
    });
  }

  protected load(page: number): void {
    this.reading?.unsubscribe();
    this.loading.set(true);
    this.loadProblem.set('');
    this.reading = this.api
      .list(page, this.authenticated())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.page = page;
          this.loading.set(false);
          this.more.set(page + 1 < result.totalPages);
          const known = page ? this.ideas() : [];
          // Si alguien escribió mientras tanto, la página siguiente repite alguna.
          const fresh = result.items.filter((idea) => !known.some(({ id }) => id === idea.id));
          this.ideas.set([...known, ...fresh]);
        },
        error: () => {
          this.loading.set(false);
          this.loadProblem.set('No se pudieron leer las ideas.');
        },
      });
  }

  protected loadMore(): void {
    this.load(this.page + 1);
  }

  protected propose(event: Event, text: HTMLTextAreaElement, alias: HTMLInputElement): void {
    event.preventDefault();
    if (!text.value.trim()) {
      text.focus();
      return;
    }
    this.sent.set(null);
    this.run(this.api.propose(text.value, alias.value, this.authenticated()), (idea) => {
      text.value = '';
      if (idea.status === 'PENDING') {
        this.sent.set('pending');
        return;
      }
      this.sent.set('published');
      this.ideas.update((list) => [idea, ...list]);
    });
  }

  protected changeStatus(idea: Idea, select: HTMLSelectElement): void {
    const status = select.value as IdeaStatus;
    this.run(
      this.api.changeStatus(idea.id, status),
      (changed) =>
        // «Mía» y lo demás no cambian: solo se toca el estado.
        this.ideas.update((list) =>
          list.map((i) => (i.id === idea.id ? { ...i, status: changed.status } : i)),
        ),
      () => (select.value = idea.status),
    );
  }

  protected startEdit(idea: Idea): void {
    this.deleting.set(null);
    this.problem.set('');
    this.editing.set(idea.id);
  }

  protected edit(
    event: Event,
    idea: Idea,
    text: HTMLTextAreaElement,
    alias: HTMLInputElement,
  ): void {
    event.preventDefault();
    if (!text.value.trim()) {
      text.focus();
      return;
    }
    this.run(this.api.edit(idea.id, text.value, alias.value), (changed) => {
      this.editing.set(null);
      this.ideas.update((list) => list.map((i) => (i.id === idea.id ? changed : i)));
    });
  }

  /** Quien decide no pierde lo decidido al corregir lo suyo. */
  protected losesDecision(idea: Idea): boolean {
    return !this.admin() && idea.status !== 'NEW';
  }

  protected remove(idea: Idea): void {
    this.run(this.api.delete(idea.id), () => {
      this.deleting.set(null);
      this.ideas.update((list) => list.filter(({ id }) => id !== idea.id));
    });
  }

  private run<T>(request: Observable<T>, done: (result: T) => void, undo?: () => void): void {
    this.busy.set(true);
    this.problem.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.busy.set(false);
        done(result);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.problem.set(explain(error));
        undo?.();
      },
    });
  }
}

/** Los errores del servidor vienen en español (Problem Details); el resto, con un mensaje general. */
export function explain(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401) {
      return 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
    }
    const body = error.error as { detail?: string; errors?: Record<string, string> } | null;
    const message = Object.values(body?.errors ?? {})[0] ?? body?.detail;
    if (error.status >= 400 && error.status < 500 && message) {
      return message;
    }
  }
  return 'No se pudo completar. Inténtalo de nuevo.';
}
