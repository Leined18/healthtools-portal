import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { Observable, switchMap } from 'rxjs';
import { AUTH0_CONFIG } from './auth.config';
import { serverUrl } from './shell/shell';

/** PENDING: sin revisar, solo la ve la administración. Así llegan las de quien no tiene cuenta. */
export type IdeaStatus = 'PENDING' | 'NEW' | 'ACCEPTED' | 'DONE' | 'DECLINED';

/** Una idea del buzón, tal como la publica la app de Administración. */
export interface Idea {
  id: string;
  text: string;
  /** Cómo firma; null si no quiso firmar. */
  alias: string | null;
  /** La escribió la administración. */
  staff: boolean;
  /** La escribió alguien sin cuenta. */
  guest: boolean;
  status: IdeaStatus;
  createdAt: string;
  /** Cuándo la cambió quien la escribió; null si sigue como se envió. */
  editedAt: string | null;
  /** La escribió quien mira. */
  mine: boolean;
  /** Id del módulo del que habla; null si es de VitaTools en general. */
  module: string | null;
  /** Cuántas personas más han dicho «yo también», y si una es quien mira. */
  supports: number;
  supported: boolean;
  /** Cuándo se retira del buzón, si ya está hecha o descartada. */
  leavesAt: string | null;
}

export interface IdeaPage {
  items: Idea[];
  totalItems: number;
  totalPages: number;
}

/** Buzón público de ideas: se lee y se escribe con o sin cuenta. */
@Injectable({ providedIn: 'root' })
export class IdeasService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly url = serverUrl(`${AUTH0_CONFIG.accountApiBaseUrl}/ideas`);

  /** Con sesión, la respuesta dice además cuáles son de quien mira. */
  list(page: number, authenticated: boolean, size = 50): Observable<IdeaPage> {
    const get = (headers?: HttpHeaders) =>
      this.http.get<IdeaPage>(this.url, { params: { page, size }, headers });
    return authenticated ? this.withSession(get) : get();
  }

  propose(
    text: string,
    alias: string,
    module: string | null,
    authenticated: boolean,
  ): Observable<Idea> {
    const post = (headers?: HttpHeaders) =>
      this.http.post<Idea>(this.url, { text, alias, module }, { headers });
    return authenticated ? this.withSession(post) : post();
  }

  /** Solo quien la escribió. Si ya estaba decidida, puede volver a «Nueva». */
  edit(id: string, text: string, alias: string, module: string | null): Observable<Idea> {
    return this.withSession((headers) =>
      this.http.put<Idea>(`${this.url}/${id}`, { text, alias, module }, { headers }),
    );
  }

  changeStatus(id: string, status: IdeaStatus): Observable<Idea> {
    return this.withSession((headers) =>
      this.http.put<Idea>(`${this.url}/${id}/status`, { status }, { headers }),
    );
  }

  /** Solo la administración: ordena la idea en su módulo. */
  changeModule(id: string, module: string | null): Observable<Idea> {
    return this.withSession((headers) =>
      this.http.put<Idea>(`${this.url}/${id}/module`, { module }, { headers }),
    );
  }

  /** Dice «yo también», o lo retira. */
  support(id: string, wanted: boolean): Observable<Idea> {
    const url = `${this.url}/${id}/support`;
    return this.withSession((headers) =>
      wanted
        ? this.http.put<Idea>(url, null, { headers })
        : this.http.delete<Idea>(url, { headers }),
    );
  }

  delete(id: string): Observable<void> {
    return this.withSession((headers) => this.http.delete<void>(`${this.url}/${id}`, { headers }));
  }

  private withSession<T>(request: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    return this.auth
      .getAccessTokenSilently()
      .pipe(switchMap((token) => request(new HttpHeaders({ Authorization: `Bearer ${token}` }))));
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
