import { describe, expect, it, vi } from 'vitest';
import { routeAuth0ThroughNative, toNativeData } from './auth0-fetch';

const ok = () => Promise.resolve(new Response('ok'));

describe('routeAuth0ThroughNative', () => {
  it('envía a la capa nativa solo las peticiones a Auth0', async () => {
    const original = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => ok());
    const native = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => ok());
    const target = { fetch: original as typeof fetch };
    routeAuth0ThroughNative('tauri', target, native as typeof fetch);

    await target.fetch('https://leined-dev.eu.auth0.com/oauth/token', { method: 'POST' });
    await target.fetch(new URL('https://leined-dev.eu.auth0.com/oauth/revoke'));
    await target.fetch('http://localhost:8080/api/modules');
    await target.fetch('https://leined-dev.eu.auth0.com.evil.example/oauth/token');

    expect(native.mock.calls.map(([url]) => url)).toEqual([
      'https://leined-dev.eu.auth0.com/oauth/token',
      'https://leined-dev.eu.auth0.com/oauth/revoke',
    ]);
    expect(original).toHaveBeenCalledTimes(2);
  });

  it('no toca fetch en la web', () => {
    const original = vi.fn(ok) as unknown as typeof fetch;
    const target = { fetch: original };
    routeAuth0ThroughNative('web', target);
    expect(target.fetch).toBe(original);
  });
});

describe('toNativeData', () => {
  it('convierte formularios y JSON en objetos', () => {
    expect(
      toNativeData('grant_type=authorization_code&code=abc', 'application/x-www-form-urlencoded'),
    ).toEqual({
      grant_type: 'authorization_code',
      code: 'abc',
    });
    expect(toNativeData('{"a":1}', 'application/json')).toEqual({ a: 1 });
    expect(toNativeData(undefined, 'application/json')).toBeUndefined();
  });
});
