import { Shell } from './shell';

/**
 * Lo mínimo que el login necesita de la app instalada: abrir el navegador del sistema y recibir el enlace
 * profundo de vuelta (RFC 8252). Los plugins se cargan bajo demanda: la web no los descarga nunca.
 */
export interface NativeLink {
  /** Esquema propio de la app; Auth0 vuelve a él tras el login. */
  readonly callbackUrl: string;
  openExternal(url: string): Promise<void>;
  onDeepLink(handler: (url: string) => void): Promise<void>;
  /** Cierra el navegador del sistema si la plataforma lo permite (Android/iOS). */
  closeExternal(): Promise<void>;
}

export const APP_ID = 'io.github.leined18.healthtools';
export const AUTH0_DOMAIN = 'leined-dev.eu.auth0.com';

/** Callbacks registrados en la aplicación Native de Auth0 (ver README, "Apps instaladas"). */
export const CALLBACK_URLS = {
  tauri: `${APP_ID}://callback`,
  capacitor: `${APP_ID}://${AUTH0_DOMAIN}/capacitor/${APP_ID}/callback`,
} as const;

/** ¿Es la vuelta del login de Auth0 (lleva state y code o error)? */
export function isAuthCallback(url: string, callbackUrl: string): boolean {
  if (!url.startsWith(callbackUrl)) {
    return false;
  }
  const params = new URL(url).searchParams;
  return params.has('state') && (params.has('code') || params.has('error'));
}

/**
 * Enlaces de vuelta ya atendidos en esta ventana. Se guardan en sessionStorage para que sobrevivan a una
 * recarga: sin eso, el escritorio vuelve a canjear el enlace de arranque y muestra un error de login falso.
 * Solo se guarda el `state` (aleatorio y de un solo uso), nunca el código.
 */
export class HandledLinks {
  private static readonly KEY = 'healthtools.handled-links';
  private static readonly MAX = 20;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {}

  /** true la primera vez que llega este enlace; false si ya se atendió. Sin `state`, siempre true. */
  claim(url: string): boolean {
    const key = stateOf(url);
    if (!key) {
      return true; // p. ej. la vuelta del logout: no canjea nada y puede repetirse
    }
    const seen = this.read();
    if (seen.includes(key)) {
      return false;
    }
    this.write([...seen, key].slice(-HandledLinks.MAX));
    return true;
  }

  private read(): string[] {
    try {
      const value: unknown = JSON.parse(this.storage.getItem(HandledLinks.KEY) ?? '[]');
      return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
    } catch {
      return [];
    }
  }

  private write(keys: string[]): void {
    try {
      this.storage.setItem(HandledLinks.KEY, JSON.stringify(keys));
    } catch {
      // Sin almacenamiento (modo privado): solo se pierde la protección tras recargar.
    }
  }
}

function stateOf(url: string): string | null {
  try {
    return new URL(url).searchParams.get('state');
  } catch {
    return null;
  }
}

export async function nativeLink(shell: Exclude<Shell, 'web'>): Promise<NativeLink> {
  return shell === 'tauri' ? tauriLink() : capacitorLink();
}

/** Escritorio: navegador por defecto del sistema y esquema registrado por el instalador. */
async function tauriLink(): Promise<NativeLink> {
  const [{ openUrl }, deepLink] = await Promise.all([
    import('@tauri-apps/plugin-opener'),
    import('@tauri-apps/plugin-deep-link'),
  ]);
  return {
    callbackUrl: CALLBACK_URLS.tauri,
    openExternal: (url) => openUrl(url),
    onDeepLink: async (handler) => {
      // Arranque en frío: la app se abrió con el enlace; en caliente llega por el evento.
      const initial = await deepLink.getCurrent();
      initial?.forEach(handler);
      await deepLink.onOpenUrl((urls) => urls.forEach(handler));
    },
    closeExternal: async () => undefined,
  };
}

/** Móvil: Custom Tabs (Android) o Safari View (iOS), que comparten sesión con el navegador del sistema. */
async function capacitorLink(): Promise<NativeLink> {
  const [{ Browser }, { App }] = await Promise.all([
    import('@capacitor/browser'),
    import('@capacitor/app'),
  ]);
  return {
    callbackUrl: CALLBACK_URLS.capacitor,
    openExternal: (url) => Browser.open({ url, windowName: '_self' }),
    onDeepLink: async (handler) => {
      await App.addListener('appUrlOpen', ({ url }) => handler(url));
    },
    closeExternal: () => Browser.close().catch(() => undefined),
  };
}
