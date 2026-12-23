import { ModuleCatalogItem } from './module-catalog.service';
import { groupByFamily } from './module-families';

const app = (id: string, family?: string | null): ModuleCatalogItem => ({
  id,
  name: id,
  description: '',
  category: '',
  basePath: `/apps/${id}/`,
  uiPath: `/apps/${id}/`,
  family,
});

const catalog = [
  app('admin', 'platform'),
  app('almacen', 'home'),
  app('biomagnetismo', 'health'),
  app('nutricion', 'health'),
];

const summary = (families: ReturnType<typeof groupByFamily>) =>
  families.map((family) => [family.id, family.modules.map((module) => module.id)]);

describe('groupByFamily', () => {
  it('ordena las familias: salud, hogar y plataforma', () => {
    expect(summary(groupByFamily(catalog))).toEqual([
      ['health', ['biomagnetismo', 'nutricion']],
      ['home', ['almacen']],
      ['platform', ['admin']],
    ]);
  });

  it('no muestra familias vacías', () => {
    expect(summary(groupByFamily([app('admin', 'platform')]))).toEqual([['platform', ['admin']]]);
    expect(groupByFamily([])).toEqual([]);
  });

  it('una app sin familia o con una desconocida se sigue viendo, al final', () => {
    const families = groupByFamily([app('vieja'), app('nula', null), app('rara', 'x'), ...catalog]);
    expect(summary(families).at(-1)).toEqual(['other', ['vieja', 'nula', 'rara']]);
  });

  it('filtra por módulo y por nombre de familia', () => {
    expect(summary(groupByFamily(catalog, 'nutri'))).toEqual([['health', ['nutricion']]]);
    expect(summary(groupByFamily(catalog, 'hometools'))).toEqual([['home', ['almacen']]]);
    expect(groupByFamily(catalog, 'zzz')).toEqual([]);
  });

  it('el aviso médico va solo con la familia de salud', () => {
    const withNotice = groupByFamily(catalog).filter((family) => family.notice);
    expect(withNotice.map((family) => family.id)).toEqual(['health']);
    expect(withNotice[0].notice).toContain('acude siempre al médico');
  });
});
