/**
 * Dónde se ejecuta el portal: en el navegador (web y PWA), dentro de la app de escritorio (Tauri) o dentro de
 * la app móvil (Capacitor). En las apps instaladas el portal va empaquetado y habla con el servidor por su URL
 * (ADR-004).
 */
export type Shell = 'web' | 'tauri' | 'capacitor';

/** URL del servidor para las apps instaladas. Se fija al compilar: `--define HEALTHTOOLS_SERVER_URL="'https://…'"`. */
declare const HEALTHTOOLS_SERVER_URL: string;

interface ShellWindow {
  __TAURI_INTERNALS__?: unknown;
  Capacitor?: { isNativePlatform?: () => boolean };
}

export function detectShell(win: ShellWindow = window as ShellWindow): Shell {
  if (win.__TAURI_INTERNALS__) {
    return 'tauri';
  }
  if (win.Capacitor?.isNativePlatform?.()) {
    return 'capacitor';
  }
  return 'web';
}

export function isNativeShell(shell: Shell = detectShell()): boolean {
  return shell !== 'web';
}

/** Origen del servidor (gateway): el propio en la web; el configurado al compilar en las apps instaladas. */
export function serverOrigin(
  shell: Shell = detectShell(),
  configured: string = typeof HEALTHTOOLS_SERVER_URL === 'string' ? HEALTHTOOLS_SERVER_URL : '',
  location: Pick<Location, 'origin'> = window.location,
): string {
  if (shell === 'web') {
    return location.origin;
  }
  if (!configured) {
    throw new Error('Falta HEALTHTOOLS_SERVER_URL en la build de la app instalada');
  }
  return new URL(configured).origin;
}

/** URL de una ruta del servidor: relativa en la web, absoluta en las apps instaladas. */
export function serverUrl(path: string, shell: Shell = detectShell(), origin?: string): string {
  return shell === 'web' ? path : new URL(path, origin ?? serverOrigin(shell)).href;
}

/** F5 o Ctrl/Cmd+R, los atajos de recarga del navegador. */
export function isReloadShortcut(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>,
): boolean {
  if (event.altKey) {
    return false;
  }
  return (
    event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r')
  );
}
