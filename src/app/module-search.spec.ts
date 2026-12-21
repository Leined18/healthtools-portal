import { matchesQuery } from './module-search';

const module = {
  name: 'Nutrición',
  description: 'Planes de alimentación',
  category: 'Bienestar',
};

describe('matchesQuery', () => {
  it('muestra todos los módulos con el buscador vacío', () => {
    expect(matchesQuery(module, '')).toBe(true);
    expect(matchesQuery(module, '   ')).toBe(true);
  });

  it('no distingue mayúsculas ni tildes', () => {
    expect(matchesQuery(module, 'NUTRICION')).toBe(true);
    expect(matchesQuery(module, 'alimentación')).toBe(true);
  });

  it('busca también en la descripción y la categoría', () => {
    expect(matchesQuery(module, 'planes')).toBe(true);
    expect(matchesQuery(module, 'bienestar')).toBe(true);
  });

  it('exige que coincidan todas las palabras', () => {
    expect(matchesQuery(module, 'nutri planes')).toBe(true);
    expect(matchesQuery(module, 'nutri música')).toBe(false);
  });
});
