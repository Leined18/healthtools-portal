import { hashOf, placeFromHash, returnPlace } from './place';

describe('place', () => {
  it('reads the module and the place inside it', () => {
    expect(placeFromHash('')).toEqual({ id: null, entry: '' });
    expect(placeFromHash('#healthtools')).toEqual({ id: 'healthtools', entry: '' });
    expect(placeFromHash('#biologia/ficha/a-1')).toEqual({ id: 'biologia', entry: '#ficha/a-1' });
    expect(placeFromHash('#biologia/ficha?x=<b>')).toEqual({ id: 'biologia', entry: '' });
    expect(placeFromHash('#%E0%A4%A')).toEqual({ id: null, entry: '' });
  });

  it('writes what it reads', () => {
    expect(hashOf('cocina')).toBe('#cocina');
    expect(hashOf('cocina', '#')).toBe('#cocina');
    expect(hashOf('cocina', '#receta/1')).toBe('#cocina/receta/1');
    expect(hashOf('cocina', 'https://otro.sitio')).toBe('#cocina');
  });

  it('only goes back to places of the portal', () => {
    expect(returnPlace('/#cocina/receta/1')).toBe('/#cocina/receta/1');
    for (const target of ['https://otro.sitio', '//otro.sitio', '/#a:b', '/otra', null, {}]) {
      expect(returnPlace(target)).toBeNull();
    }
  });
});
