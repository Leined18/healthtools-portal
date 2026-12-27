import { moduleCard } from './module-icons';

describe('moduleCard', () => {
  const module = { id: 'almacen', name: 'Almacén', description: '', category: 'Hogar' };
  const base = { ...module, basePath: '/apps/almacen/', uiPath: '/apps/almacen/' };

  it('traduce el icono del manifiesto a un trazo y no pinta los que no conoce', () => {
    expect(moduleCard({ ...base, icon: 'box' }).icon).toMatch(/^M/);
    expect(moduleCard({ ...base, icon: 'food' }).icon).toMatch(/^M/);
    expect(moduleCard({ ...base, icon: 'otro' }).icon).toBeUndefined();
    expect(moduleCard(base).icon).toBeUndefined();
  });
});
