import { auth0Options } from './auth.config';

describe('auth0Options', () => {
  it('en la web mantiene la sesión al recargar (refresh tokens en almacenamiento local)', () => {
    const options = auth0Options('web', 'http://localhost:8080');
    expect(options.useRefreshTokens).toBe(true);
    expect(options.cacheLocation).toBe('localstorage');
    expect(options.authorizationParams?.['redirect_uri']).toBe('http://localhost:8080/');
  });

  it('en escritorio usa la app Native con la misma sesión persistente', () => {
    const options = auth0Options('tauri');
    expect(options.clientId).not.toBe(auth0Options('web').clientId);
    expect(options.useRefreshTokens).toBe(true);
    expect(options.cacheLocation).toBe('localstorage');
  });
});
