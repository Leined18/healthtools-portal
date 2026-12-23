import { ModuleCatalogItem } from './module-catalog.service';
import { matchesQuery } from './module-search';

/** Una sección de la portada: una familia de apps y sus módulos. */
export interface ModuleFamily {
  id: string;
  name: string;
  tagline: string;
  /** Aviso fijo de la familia (ADR-006: el de salud se muestra siempre junto a sus módulos). */
  notice?: string;
  modules: ModuleCatalogItem[];
}

type FamilyInfo = Omit<ModuleFamily, 'modules'>;

/** Familias de VitaTools, en el orden de la portada (ADR-007 del paraguas). */
const FAMILIES: readonly FamilyInfo[] = [
  {
    id: 'health',
    name: 'HealthTools',
    tagline: 'Salud y bienestar',
    notice:
      'HealthTools es una herramienta de consulta para profesionales de terapias complementarias. ' +
      'Su información es una ayuda complementaria, no un diagnóstico, y no sustituye la consulta ' +
      'médica. Ante un problema de salud grave, acude siempre al médico.',
  },
  { id: 'home', name: 'HomeTools', tagline: 'Casa y pequeña empresa' },
  { id: 'platform', name: 'Plataforma', tagline: 'Tu cuenta y la administración' },
];

/** Apps que no dicen su familia o dicen una que el portal no conoce: se ven igual, al final. */
const OTHER: FamilyInfo = { id: 'other', name: 'Más módulos', tagline: 'Otras herramientas' };

/**
 * Reparte los módulos por familia y deja los que coinciden con la búsqueda. Buscar el nombre de una
 * familia muestra todos sus módulos. Las familias sin módulos no salen.
 */
export function groupByFamily(modules: readonly ModuleCatalogItem[], query = ''): ModuleFamily[] {
  const known = new Set(FAMILIES.map((family) => family.id));
  return [...FAMILIES, OTHER]
    .map((family) => ({
      ...family,
      modules: modules.filter(
        (module) =>
          (module.family && known.has(module.family) ? module.family : OTHER.id) === family.id &&
          matchesQuery({ ...module, category: `${module.category} ${family.name}` }, query),
      ),
    }))
    .filter((family) => family.modules.length > 0);
}
