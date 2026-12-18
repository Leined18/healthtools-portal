import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { Observable, switchMap } from 'rxjs';
import { AUTH0_CONFIG } from './auth.config';
import { serverUrl } from './shell/shell';

export interface AuthenticatedUserProfile {
  subject: string;
  email: string | null;
  name: string | null;
  roles: string[];
}

@Injectable({ providedIn: 'root' })
export class AuthenticatedProfileService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  getCurrentProfile(): Observable<AuthenticatedUserProfile> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((accessToken) =>
        this.http.get<AuthenticatedUserProfile>(
          serverUrl(`${AUTH0_CONFIG.userApiBaseUrl}/users/me`),
          {
            headers: new HttpHeaders({
              Authorization: `Bearer ${accessToken}`,
            }),
          },
        ),
      ),
    );
  }
}
