import { Injectable, inject } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { from, Observable, switchMap } from 'rxjs';
import { HandledLinks, isAuthCallback, NativeLink, nativeLink } from './native-link';
import { detectShell } from './shell';

/**
 * Login y logout iguales en todos los clientes. En la web, redirección de Auth0 en la misma pestaña. En las
 * apps instaladas, el navegador del sistema y vuelta por enlace profundo (RFC 8252): la contraseña nunca se
 * escribe dentro de la app.
 */
@Injectable({ providedIn: 'root' })
export class NativeAuth {
  private readonly auth = inject(AuthService);
  private readonly shell = detectShell();
  private link: Promise<NativeLink> | null = null;
  /**
   * El mismo enlace puede llegar dos veces (arranque y evento) y, en escritorio, vuelve a llegar tras cada
   * recarga: el sistema guarda el enlace con el que se abrió la app. Un código solo se canjea una vez.
   */
  private readonly handled = new HandledLinks(sessionStorage);

  /** En las apps instaladas, escucha la vuelta del login. Llamar una vez al arrancar. */
  start(onError: () => void): void {
    if (this.shell === 'web') {
      return;
    }
    const link = nativeLink(this.shell);
    this.link = link;
    link
      .then((l) =>
        l.onDeepLink((url) => {
          if (!this.handled.claim(url)) {
            return;
          }
          if (isAuthCallback(url, l.callbackUrl)) {
            this.auth.handleRedirectCallback(url).subscribe({
              next: () => void l.closeExternal(),
              error: onError,
            });
          } else if (url.startsWith(l.callbackUrl)) {
            void l.closeExternal(); // vuelta del logout
          }
        }),
      )
      .catch(onError);
  }

  /** @param target sitio del portal al que volver; lo recibe `AuthService.appState$` */
  login(target = '/'): Observable<void> {
    const appState = { target };
    if (!this.link) {
      return this.auth.loginWithRedirect({ appState });
    }
    return from(this.link).pipe(
      switchMap((l) =>
        this.auth.loginWithRedirect({ appState, openUrl: (url) => l.openExternal(url) }),
      ),
    );
  }

  /** Abre una página del servidor en el navegador: el del sistema, desde las apps instaladas. */
  openInBrowser(url: string): void {
    if (this.link) {
      void this.link.then((l) => l.openExternal(url));
    } else {
      window.open(url, '_blank', 'noopener');
    }
  }

  logout(): Observable<void> {
    if (!this.link) {
      return this.auth.logout({ logoutParams: { returnTo: `${window.location.origin}/` } });
    }
    return from(this.link).pipe(
      switchMap((l) =>
        this.auth.logout({
          logoutParams: { returnTo: l.callbackUrl },
          openUrl: (url) => l.openExternal(url),
        }),
      ),
    );
  }
}
