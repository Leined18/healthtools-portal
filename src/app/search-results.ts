import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { SearchGroup, SearchHit, SearchResponse } from './universal-search.service';

export type SearchState =
  | { kind: 'idle' }
  | { kind: 'loading'; query: string }
  | { kind: 'ready'; response: SearchResponse }
  | { kind: 'error'; message: string };

/**
 * Resultados del buscador universal, agrupados por módulo. Siempre recuerda que es una ayuda
 * complementaria para profesionales, no un diagnóstico.
 */
@Component({
  selector: 'app-search-results',
  templateUrl: './search-results.html',
  styleUrl: './search-results.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchResults {
  readonly state = input.required<SearchState>();
  readonly opened = output<{ group: SearchGroup; hit: SearchHit }>();
}
