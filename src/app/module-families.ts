import { ModuleCatalogItem } from './module-catalog.service';
import { matchesQuery } from './module-search';

/** Una familia de VitaTools: su acceso en la portada y su página con los módulos que tiene. */
export interface ModuleFamily {
  id: string;
  /** Lo que se ve en la dirección: `#healthtools`. */
  slug: string;
  name: string;
  description: string;
  /** Trazo SVG de 24×24 para su tarjeta. */
  icon?: string;
  /** Aviso fijo de la familia (ADR-006: el de salud se muestra siempre en su página). */
  notice?: string;
  /** Su página tiene paisaje (family-scene) y colores propios (styles.scss). */
  landscape?: boolean;
  modules: ModuleCatalogItem[];
}

type FamilyInfo = Omit<ModuleFamily, 'modules'>;

/** Accesos de la portada, en orden (ADR-007 del paraguas). Se ven aunque aún no tengan módulos. */
const FAMILIES: readonly FamilyInfo[] = [
  {
    id: 'health',
    slug: 'healthtools',
    name: 'HealthTools',
    description: 'Herramientas de salud y bienestar para profesionales.',
    icon: 'M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.6l-1-1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.6a5.5 5.5 0 0 0 0-7.8z',
    landscape: true,
    notice:
      'HealthTools es una herramienta de consulta para profesionales de terapias complementarias. ' +
      'Su información es una ayuda complementaria, no un diagnóstico, y no sustituye la consulta ' +
      'médica. Ante un problema de salud grave, acude siempre al médico.',
  },
  {
    id: 'home',
    slug: 'hometools',
    name: 'HomeTools',
    description: 'Herramientas para organizar tu casa o tu pequeña empresa.',
    icon: 'M3 11 12 3l9 8M5 9.5V21h14V9.5M10 21v-6h4v6',
    landscape: true,
  },
];

/** Apps que no dicen su familia o dicen una que el portal no conoce: que no desaparezcan. */
const OTHER: FamilyInfo = {
  id: 'other',
  slug: 'otros-modulos',
  name: 'Más módulos',
  description: 'Otras herramientas de la plataforma.',
};

/** Sirven a todas las familias (Administración): van en el menú de la cuenta, no en la portada. */
const PLATFORM = 'platform';

function familyIdOf(module: ModuleCatalogItem): string {
  const known = module.family === PLATFORM || FAMILIES.some(({ id }) => id === module.family);
  return known && module.family ? module.family : OTHER.id;
}

/** HealthTools y HomeTools siempre; «Más módulos», solo si hay alguno sin familia. */
export function groupByFamily(modules: readonly ModuleCatalogItem[]): ModuleFamily[] {
  return [...FAMILIES, OTHER]
    .map((family) => ({
      ...family,
      modules: modules.filter((module) => familyIdOf(module) === family.id),
    }))
    .filter((family) => family.id !== OTHER.id || family.modules.length > 0);
}

export function platformModules(modules: readonly ModuleCatalogItem[]): ModuleCatalogItem[] {
  return modules.filter((module) => familyIdOf(module) === PLATFORM);
}

/** Módulos de esas familias que coinciden con lo escrito; el nombre de la familia también cuenta. */
export function searchModules(
  families: readonly ModuleFamily[],
  query: string,
): ModuleCatalogItem[] {
  return families.flatMap((family) =>
    family.modules.filter((module) =>
      matchesQuery({ ...module, category: `${module.category} ${family.name}` }, query),
    ),
  );
}
