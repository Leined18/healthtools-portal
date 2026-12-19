import { AuthConfig } from '@auth0/auth0-angular';
import { CALLBACK_URLS } from './shell/native-link';
import { Shell } from './shell/shell';

/** Configuración pública de Auth0 (los Client ID no son secretos). */
export const AUTH0_CONFIG = {
  domain: 'leined-dev.eu.auth0.com',
  /** Aplicación "Single Page Application": web y PWA. */
  clientId: 'hCrgTMA2DzGMovJc3pBiTbPDci6GkSKQ',
  /** Aplicación "Native": apps instaladas de escritorio y móvil (navegador del sistema + PKCE). */
  nativeClientId: 'VXmBDem3LVnCOmV3tn5VGpixPOot3CW7',
  audience: 'https://health-tools-api',
  /** API de la cuenta del usuario (app de Administración), a través del gateway. */
  accountApiBaseUrl: '/apps/admin/api/v1',
} as const;

/**
 * Opciones de Auth0 según dónde corre el portal. En las apps instaladas no hay cookies de terceros ni
 * iframe silencioso: la sesión se mantiene con refresh tokens rotatorios guardados en el almacenamiento
 * local de la app, y el login vuelve por el esquema propio de la app.
 */
export function auth0Options(shell: Shell, origin: string = window.location.origin): AuthConfig {
  if (shell === 'web') {
    return {
      domain: AUTH0_CONFIG.domain,
      clientId: AUTH0_CONFIG.clientId,
      authorizationParams: { audience: AUTH0_CONFIG.audience, redirect_uri: `${origin}/` },
    };
  }
  return {
    domain: AUTH0_CONFIG.domain,
    clientId: AUTH0_CONFIG.nativeClientId,
    useRefreshTokens: true,
    useRefreshTokensFallback: false,
    cacheLocation: 'localstorage',
    authorizationParams: {
      audience: AUTH0_CONFIG.audience,
      redirect_uri: CALLBACK_URLS[shell],
    },
  };
}
