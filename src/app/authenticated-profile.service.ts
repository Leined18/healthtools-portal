import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { map, Observable, switchMap } from 'rxjs';
import { AUTH0_CONFIG } from './auth.config';
import { serverUrl } from './shell/shell';

export interface AuthenticatedUserProfile {
  subject: string;
  email: string | null;
  name: string | null;
  roles: string[];
  /** No ha dicho cómo se llama: hay que pedírselo. */
  needsName: boolean;
}

/** Respuesta de GET /api/v1/me de la app de Administración (solo los campos que usa el portal). */
export interface AdminAccount {
  id: string;
  name: string | null;
  email: string | null;
  roles: string[];
  /** Falta si Administración es de una versión anterior. */
  needsName?: boolean;
}

export function toProfile(account: AdminAccount): AuthenticatedUserProfile {
  return {
    subject: account.id,
    email: account.email,
    name: account.name,
    roles: account.roles ?? [],
    needsName: account.needsName ?? false,
  };
}

@Injectable({ providedIn: 'root' })
export class AuthenticatedProfileService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly url = serverUrl(`${AUTH0_CONFIG.accountApiBaseUrl}/me`);

  getCurrentProfile(): Observable<AuthenticatedUserProfile> {
    return this.withSession((headers) => this.http.get<AdminAccount>(this.url, { headers }));
  }

  /** Cambia el nombre que ven los demás. */
  rename(displayName: string): Observable<AuthenticatedUserProfile> {
    return this.withSession((headers) =>
      this.http.put<AdminAccount>(`${this.url}/name`, { displayName }, { headers }),
    );
  }

  private withSession(
    request: (headers: HttpHeaders) => Observable<AdminAccount>,
  ): Observable<AuthenticatedUserProfile> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => request(new HttpHeaders({ Authorization: `Bearer ${token}` }))),
      map(toProfile),
    );
  }
}
