import { ModuleCatalogItem } from './module-catalog.service';
import { groupByFamily, platformModules, searchModules } from './module-families';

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

const ids = (modules: ModuleCatalogItem[]) => modules.map((module) => module.id);
const summary = (modules: ModuleCatalogItem[]) =>
  groupByFamily(modules).map((family) => [family.slug, ids(family.modules)]);

describe('familias de VitaTools', () => {
  it('la portada da acceso a HealthTools y HomeTools, sin Administración', () => {
    expect(summary(catalog)).toEqual([
      ['healthtools', ['biomagnetismo', 'nutricion']],
      ['hometools', ['almacen']],
    ]);
  });

  it('los dos accesos se ven aunque no tengan módulos', () => {
    expect(summary([])).toEqual([
      ['healthtools', []],
      ['hometools', []],
    ]);
  });

  it('una app sin familia o con una desconocida no desaparece', () => {
    const modules = [app('vieja'), app('nula', null), app('rara', 'x'), ...catalog];
    expect(summary(modules).at(-1)).toEqual(['otros-modulos', ['vieja', 'nula', 'rara']]);
  });

  it('Administración sale solo en el menú de la cuenta', () => {
    expect(ids(platformModules(catalog))).toEqual(['admin']);
  });

  it('busca por módulo y por nombre de familia', () => {
    const families = groupByFamily(catalog);
    expect(ids(searchModules(families, 'nutri'))).toEqual(['nutricion']);
    expect(ids(searchModules(families, 'hometools'))).toEqual(['almacen']);
    expect(searchModules(families, 'zzz')).toEqual([]);
    expect(searchModules(families.slice(1), 'nutri')).toEqual([]);
  });

  it('solo HealthTools lleva el aviso médico', () => {
    const withNotice = groupByFamily(catalog).filter((family) => family.notice);
    expect(withNotice.map((family) => family.id)).toEqual(['health']);
    expect(withNotice[0].notice).toContain('acude siempre al médico');
  });
});
