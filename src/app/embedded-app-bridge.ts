import { DestroyRef, inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { catchError, combineLatest, filter, map, of, switchMap, take } from 'rxjs';
import { serverOrigin } from './shell/shell';

/**
 * Entrega la sesión del portal a las apps abiertas en su iframe (contrato de app enchufable, ADR-004).
 *
 * La app pide { type: 'healthtools:token-request' } y el portal contesta
 * { type: 'healthtools:token', accessToken, name } solo a sus propios iframes y solo a orígenes de confianza.
 * Con { type: 'healthtools:login-request' } la app pide que el portal inicie sesión, y con
 * { type: 'healthtools:place', entry: '#ficha/1' } le cuenta por dónde va, para volver ahí al recargar o al compartir la
 * dirección. Va por mensaje porque en las apps instaladas el módulo es de otro origen y no se puede mirar.
 */
export const TOKEN_REQUEST = 'healthtools:token-request';
export const LOGIN_REQUEST = 'healthtools:login-request';
export const PLACE = 'healthtools:place';
export const TOKEN_RESPONSE = 'healthtools:token';

/** ¿Viene la petición de uno de nuestros iframes y de un origen de confianza? */
export function isTrustedAppRequest(
  event: MessageEvent,
  frames: readonly (Window | null)[],
  trustedOrigins: readonly string[],
): boolean {
  return (
    event.source !== null &&
    frames.includes(event.source as Window) &&
    trustedOrigins.includes(event.origin)
  );
}

export function messageType(event: MessageEvent): string | null {
  const data = event.data as Record<string, unknown> | null;
  return data && typeof data === 'object' && typeof data['type'] === 'string' ? data['type'] : null;
}

@Injectable({ providedIn: 'root' })
export class EmbeddedAppBridge {
  private readonly auth = inject(AuthService);

  /** Escucha a las apps embebidas: cuándo piden iniciar sesión y por dónde va la persona dentro de ellas. */
  start(
    onLogin: () => void,
    onPlace: (entry: string) => void,
    destroyRef = inject(DestroyRef),
  ): void {
    const listener = (event: MessageEvent) => this.handle(event, onLogin, onPlace);
    window.addEventListener('message', listener);
    destroyRef.onDestroy(() => window.removeEventListener('message', listener));
  }

  private handle(event: MessageEvent, onLogin: () => void, onPlace: (entry: string) => void): void {
    const frames = Array.from(document.querySelectorAll('iframe'), (f) => f.contentWindow);
    // Las apps viven detrás del gateway: en la web es el mismo origen; en las apps instaladas, el servidor.
    if (!isTrustedAppRequest(event, frames, [serverOrigin()])) {
      return;
    }
    const type = messageType(event);
    if (type === LOGIN_REQUEST) {
      onLogin();
    } else if (type === PLACE) {
      onPlace(String((event.data as { entry?: unknown }).entry ?? ''));
    } else if (type === TOKEN_REQUEST) {
      const target = event.source as Window;
      const origin = event.origin;
      this.session().subscribe((session) =>
        target.postMessage({ type: TOKEN_RESPONSE, ...session }, origin),
      );
    }
  }

  /** Espera a que Auth0 sepa si hay sesión; sin sesión, o si el token falla, contesta con null. */
  private session() {
    return this.auth.isLoading$.pipe(
      filter((loading) => !loading),
      take(1),
      switchMap(() => this.auth.isAuthenticated$.pipe(take(1))),
      switchMap((authenticated) =>
        authenticated
          ? combineLatest([this.auth.getAccessTokenSilently(), this.auth.user$.pipe(take(1))]).pipe(
              take(1),
              map(([accessToken, user]) => ({ accessToken, name: user?.name ?? null })),
            )
          : of({ accessToken: null, name: null }),
      ),
      catchError(() => of({ accessToken: null, name: null })),
    );
  }
}
