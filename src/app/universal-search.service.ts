import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { catchError, delay, EMPTY, expand, Observable, of, switchMap } from 'rxjs';
import { serverUrl } from './shell/shell';

/** Un resultado del buscador universal, con el formato común a todos los módulos (ADR-006). */
export interface SearchHit {
  module: string;
  kind: string | null;
  title: string;
  summary: string | null;
  matched: string[];
  score: number;
  /** Enlace a la ficha, relativo a la ruta del módulo: siempre empieza por «#». */
  link: string;
  source: string | null;
}

export interface SearchGroup {
  module: string;
  name: string;
  route: string;
  results: SearchHit[];
}

/** Señales de alarma reconocidas en la búsqueda y qué hacer ante ellas. */
export interface SearchAlarm {
  advice: string;
  signs: string[];
}

export interface SearchResponse {
  query: string;
  /** Va antes que los resultados. Un gateway anterior no lo envía. */
  alarms?: SearchAlarm[];
  groups: SearchGroup[];
  /** Módulos que no respondieron a tiempo. */
  unavailable: string[];
  /** Módulos dormidos que se están encendiendo: sus resultados llegan al repetir. Un gateway anterior no lo envía. */
  waking?: string[];
}

/** Cada cuánto se repite la búsqueda mientras quedan módulos encendiéndose, y cuántas veces. */
const WAKE_RETRY_MS = 4000;
const WAKE_RETRIES = 12;

/** Lo mínimo para buscar en los módulos: menos sería buscar palabras sueltas como «de». */
export const MIN_QUERY_LENGTH = 3;

/** Busca en todos los módulos a través del gateway, con la sesión de la persona. La consulta no se guarda. */
@Injectable({ providedIn: 'root' })
export class UniversalSearchService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  /**
   * Con `family`, la consulta solo llega a los módulos de esa familia. Da los resultados que haya y, si quedan módulos
   * encendiéndose, los vuelve a dar completos cuando respondan. Si falla una repetición, valen los que ya había.
   */
  search(query: string, family?: string): Observable<SearchResponse> {
    return this.ask(query, family).pipe(
      expand((response, repeated) =>
        response.waking?.length && repeated < WAKE_RETRIES
          ? of(null).pipe(
              delay(WAKE_RETRY_MS),
              switchMap(() => this.ask(query, family)),
              catchError(() => EMPTY),
            )
          : EMPTY,
      ),
    );
  }

  private ask(query: string, family?: string): Observable<SearchResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) =>
        this.http.get<SearchResponse>(serverUrl('/api/search'), {
          params: { q: query.trim(), ...(family ? { family } : {}) },
          headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
        }),
      ),
    );
  }
}
