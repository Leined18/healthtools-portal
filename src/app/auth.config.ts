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
 * Sesión que sobrevive a recargas: refresh tokens rotatorios guardados en el almacenamiento local.
 * Los navegadores bloquean las cookies de terceros, así que el iframe silencioso de Auth0 no sirve para
 * recuperar la sesión al recargar (salvo con un dominio propio en Auth0). Las apps de la plataforma usan la
 * misma configuración y el mismo origen, así que comparten esta sesión también al abrirlas solas.
 * Riesgo asumido: un XSS podría leer el token; lo limitan la CSP estricta, la rotación y la caducidad.
 */
const PERSISTENT_SESSION = {
  useRefreshTokens: true,
  useRefreshTokensFallback: false,
  cacheLocation: 'localstorage',
} as const;

/**
 * Opciones de Auth0 según dónde corre el portal. En la web, el login vuelve al propio portal; en las apps
 * instaladas, por el esquema propio de la app (navegador del sistema + PKCE).
 */
export function auth0Options(shell: Shell, origin: string = window.location.origin): AuthConfig {
  if (shell === 'web') {
    return {
      domain: AUTH0_CONFIG.domain,
      clientId: AUTH0_CONFIG.clientId,
      ...PERSISTENT_SESSION,
      authorizationParams: { audience: AUTH0_CONFIG.audience, redirect_uri: `${origin}/` },
    };
  }
  return {
    domain: AUTH0_CONFIG.domain,
    clientId: AUTH0_CONFIG.nativeClientId,
    ...PERSISTENT_SESSION,
    authorizationParams: {
      audience: AUTH0_CONFIG.audience,
      redirect_uri: CALLBACK_URLS[shell],
    },
  };
}
