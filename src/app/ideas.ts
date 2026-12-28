import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
import { GENERAL, groupIdeas, readable } from './idea-board';
import { Idea, IdeasService, IdeaStatus } from './ideas.service';
import { ModuleCatalogItem } from './module-catalog.service';
import { isOpen, similarIdeas } from './similar-ideas';

const STATUS_NAMES: Record<IdeaStatus, string> = {
  PENDING: 'Por revisar',
  NEW: 'Nueva',
  ACCEPTED: 'Aceptada',
  DONE: 'Hecha',
  DECLINED: 'Descartada',
};

/** Páginas que se leen de una vez, para agrupar por módulos. El resto, con «Ver más ideas». */
const PAGES_AT_ONCE = 4;

/** Buzón de ideas, en su propia página: cualquiera lee y escribe, y decide la administración. */
@Component({
  selector: 'app-ideas',
  imports: [DatePipe, NgTemplateOutlet],
  templateUrl: './ideas.html',
  styleUrl: './ideas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Ideas {
  readonly authenticated = input(false);
  readonly admin = input(false);
  readonly modules = input<readonly ModuleCatalogItem[]>([]);
  readonly login = output<void>();

  protected readonly general = GENERAL;
  protected readonly readable = readable;
  protected readonly isOpen = isOpen;
  protected readonly statusNames = STATUS_NAMES;
  protected readonly statuses = Object.keys(STATUS_NAMES) as IdeaStatus[];
  protected readonly ideas = signal<Idea[]>([]);
  protected readonly groups = computed(() => groupIdeas(this.ideas(), this.modules()));
  /** Módulo que se está viendo; null son todos. */
  private readonly chosen = signal<string | null>(null);
  /** Si se borra la última idea del módulo elegido, vuelven a verse todas. */
  protected readonly only = computed(() => {
    const id = this.chosen();
    return this.groups().some((group) => group.id === id) ? id : null;
  });
  protected readonly shown = computed(() => {
    const only = this.only();
    return this.groups().filter((group) => only === null || group.id === only);
  });
  /** Lo que se está escribiendo, para enseñar las ideas que se le parecen. */
  protected readonly draft = signal('');
  protected readonly similar = computed(() => similarIdeas(this.draft(), this.ideas()));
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
          const more = page + 1 < result.totalPages;
          this.more.set(more);
          const known = page ? this.ideas() : [];
          // Si alguien escribió mientras tanto, la página siguiente repite alguna.
          const fresh = result.items.filter((idea) => !known.some(({ id }) => id === idea.id));
          this.ideas.set([...known, ...fresh]);
          if (more && (page + 1) % PAGES_AT_ONCE) {
            this.load(page + 1);
          } else {
            this.loading.set(false);
          }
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

  protected statusOf(idea: Idea): string {
    return STATUS_NAMES[idea.status];
  }

  protected choose(id: string | null): void {
    this.chosen.set(id);
  }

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
    if (!text.value.trim()) {
      text.focus();
      return;
    }
    this.sent.set(null);
    this.run(
      this.api.propose(text.value, alias.value, module.value || null, this.authenticated()),
      (idea) => {
        text.value = '';
        this.draft.set('');
        if (idea.status === 'PENDING') {
          this.sent.set('pending');
          return;
        }
        this.sent.set('published');
        this.ideas.update((list) => [idea, ...list]);
      },
    );
  }

  protected changeStatus(idea: Idea, select: HTMLSelectElement): void {
    const status = select.value as IdeaStatus;
    this.run(
      this.api.changeStatus(idea.id, status),
      (changed) => this.replace(changed),
      () => (select.value = idea.status),
    );
  }

  protected changeModule(idea: Idea, select: HTMLSelectElement): void {
    this.run(
      this.api.changeModule(idea.id, select.value || null),
      (changed) => this.replace(changed),
      () => (select.value = idea.module ?? ''),
    );
  }

  /** «Yo también», o deja de decirlo. Va con una cuenta: así cada persona cuenta una vez. */
  protected support(idea: Idea): void {
    if (!this.authenticated()) {
      this.login.emit();
      return;
    }
    this.run(this.api.support(idea.id, !idea.supported), (changed) => this.replace(changed));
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
    this.run(this.api.edit(idea.id, text.value, alias.value, idea.module), (changed) => {
      this.editing.set(null);
      this.replace(changed);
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

  private replace(changed: Idea): void {
    this.ideas.update((list) => list.map((idea) => (idea.id === changed.id ? changed : idea)));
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
