import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ModuleFamily } from './module-families';
import { SearchGroup, SearchHit, SearchResponse } from './universal-search.service';

export type SearchState =
  | { kind: 'idle' }
  | { kind: 'loading'; query: string }
  | { kind: 'ready'; response: SearchResponse }
  | { kind: 'error'; message: string };

/**
 * Resultados del buscador universal, agrupados por módulo. Siempre que pueda haber contenido de salud
 * recuerda que es una ayuda complementaria para profesionales, no un diagnóstico.
 */
@Component({
  selector: 'app-search-results',
  templateUrl: './search-results.html',
  styleUrl: './search-results.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchResults {
  readonly state = input.required<SearchState>();
  /** Familia en la que se busca; null, en todas. */
  readonly family = input<ModuleFamily | null>(null);
  /** Señales de alarma de la búsqueda: se ven antes que nada, haya resultados o no. */
  protected readonly alarms = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? (state.response.alarms ?? []) : [];
  });
  readonly opened = output<{ group: SearchGroup; hit: SearchHit }>();
}
