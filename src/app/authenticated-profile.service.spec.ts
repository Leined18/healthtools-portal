import { toProfile } from './authenticated-profile.service';

describe('toProfile', () => {
  it('convierte la cuenta de Administración en el perfil que muestra el portal', () => {
    expect(
      toProfile({ id: 'auth0|1', name: 'Ana', email: 'ana@example.org', roles: ['ADMIN'] }),
    ).toEqual({
      subject: 'auth0|1',
      name: 'Ana',
      email: 'ana@example.org',
      roles: ['ADMIN'],
      needsName: false,
    });
  });

  it('acepta una cuenta sin roles', () => {
    expect(
      toProfile({ id: 'auth0|2', name: null, email: null, roles: undefined as never }).roles,
    ).toEqual([]);
  });
});
