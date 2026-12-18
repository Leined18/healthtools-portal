import { AUTH0_DOMAIN } from './native-link';
import { Shell } from './shell';

type Fetch = typeof fetch;

/**
 * En las apps instaladas, las peticiones a Auth0 (canjear el código del login y renovar tokens) salen por la
 * capa nativa en vez de por el `fetch` de la ventana. Así no hay CORS ni cabecera `Origin`, igual que en una
 * app nativa: la aplicación *Native* de Auth0 no admite orígenes CORS y el navegador interno bloquearía la
 * respuesta. El resto de peticiones (la API de HealthTools) siguen por el `fetch` normal.
 */
export function routeAuth0ThroughNative(
  shell: Shell,
  target: { fetch: Fetch } = window,
  nativeFetch: Fetch = shell === 'tauri' ? tauriFetch : capacitorFetch,
): void {
  if (shell === 'web') {
    return;
  }
  const original = target.fetch.bind(target);
  const auth0 = `https://${AUTH0_DOMAIN}/`;
  target.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    return url.startsWith(auth0) ? nativeFetch(url, init) : original(input, init);
  };
}

/** Escritorio: plugin http de Tauri (petición desde Rust, limitada a Auth0 en capabilities/default.json). */
async function tauriFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { fetch } = await import('@tauri-apps/plugin-http');
  const headers = new Headers(init?.headers);
  headers.set('Origin', ''); // vacía = el plugin la quita: Auth0 ve una app nativa
  return fetch(input, { ...init, headers });
}

/** Móvil: CapacitorHttp (petición desde Android/iOS). */
async function capacitorFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { CapacitorHttp } = await import('@capacitor/core');
  const headers = Object.fromEntries(new Headers(init?.headers).entries());
  const response = await CapacitorHttp.request({
    url: String(input),
    method: init?.method ?? 'GET',
    headers,
    data: toNativeData(init?.body, headers['content-type']),
    responseType: 'text',
  });
  const body = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
  return new Response(body, { status: response.status, headers: response.headers });
}

/** CapacitorHttp espera un objeto para JSON y formularios, no el texto ya serializado. */
export function toNativeData(body: BodyInit | null | undefined, contentType = ''): unknown {
  if (body == null) {
    return undefined;
  }
  const text = body instanceof URLSearchParams ? body.toString() : String(body);
  if (contentType.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  if (contentType.includes('application/json')) {
    return JSON.parse(text);
  }
  return text;
}
