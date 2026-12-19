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
}

/** Respuesta de GET /api/v1/me de la app de Administración (solo los campos que usa el portal). */
export interface AdminAccount {
  id: string;
  name: string | null;
  email: string | null;
  roles: string[];
}

export function toProfile(account: AdminAccount): AuthenticatedUserProfile {
  return {
    subject: account.id,
    email: account.email,
    name: account.name,
    roles: account.roles ?? [],
  };
}

@Injectable({ providedIn: 'root' })
export class AuthenticatedProfileService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  getCurrentProfile(): Observable<AuthenticatedUserProfile> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((accessToken) =>
        this.http.get<AdminAccount>(serverUrl(`${AUTH0_CONFIG.accountApiBaseUrl}/me`), {
          headers: new HttpHeaders({
            Authorization: `Bearer ${accessToken}`,
          }),
        }),
      ),
      map(toProfile),
    );
  }
}
