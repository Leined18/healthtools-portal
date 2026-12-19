import { detectShell, isReloadShortcut, serverOrigin, serverUrl } from './shell';
import { CALLBACK_URLS, isAuthCallback } from './native-link';

describe('detectShell', () => {
  it('recognises Tauri, Capacitor and the browser', () => {
    expect(detectShell({ __TAURI_INTERNALS__: {} })).toBe('tauri');
    expect(detectShell({ Capacitor: { isNativePlatform: () => true } })).toBe('capacitor');
    expect(detectShell({ Capacitor: { isNativePlatform: () => false } })).toBe('web');
    expect(detectShell({})).toBe('web');
  });
});

describe('serverOrigin and serverUrl', () => {
  const location = { origin: 'https://salud.example' };

  it('uses the page origin and relative paths on the web', () => {
    expect(serverOrigin('web', '', location)).toBe('https://salud.example');
    expect(serverUrl('/api/modules', 'web')).toBe('/api/modules');
  });

  it('uses the configured server in installed apps', () => {
    expect(serverOrigin('tauri', 'https://api.salud.example/ruta', location)).toBe(
      'https://api.salud.example',
    );
    expect(serverUrl('/api/modules', 'tauri', 'https://api.salud.example')).toBe(
      'https://api.salud.example/api/modules',
    );
  });

  it('refuses to start an installed app without a server', () => {
    expect(() => serverOrigin('capacitor', '', location)).toThrow('HEALTHTOOLS_SERVER_URL');
  });
});

describe('isAuthCallback', () => {
  const cb = CALLBACK_URLS.tauri;

  it('accepts the Auth0 return with code or error and state', () => {
    expect(isAuthCallback(`${cb}?code=abc&state=xyz`, cb)).toBe(true);
    expect(isAuthCallback(`${cb}?error=access_denied&state=xyz`, cb)).toBe(true);
  });

  it('ignores other links, the logout return and incomplete answers', () => {
    expect(isAuthCallback('https://malo.example/?code=a&state=b', cb)).toBe(false);
    expect(isAuthCallback(cb, cb)).toBe(false);
    expect(isAuthCallback(`${cb}?code=abc`, cb)).toBe(false);
  });
});

describe('isReloadShortcut', () => {
  const key = (
    key: string,
    mods: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey'>> = {},
  ) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...mods,
  });

  it('accepts F5 and Ctrl/Cmd+R', () => {
    expect(isReloadShortcut(key('F5'))).toBe(true);
    expect(isReloadShortcut(key('r', { ctrlKey: true }))).toBe(true);
    expect(isReloadShortcut(key('R', { ctrlKey: true }))).toBe(true);
    expect(isReloadShortcut(key('r', { metaKey: true }))).toBe(true);
  });

  it('ignores typing and other shortcuts', () => {
    expect(isReloadShortcut(key('r'))).toBe(false);
    expect(isReloadShortcut(key('r', { ctrlKey: true, altKey: true }))).toBe(false);
    expect(isReloadShortcut(key('F4'))).toBe(false);
  });
});
