import { ModuleCatalogItem } from './module-catalog.service';

/**
 * ¿Coincide el módulo con lo escrito en el buscador? Cada palabra debe aparecer en el nombre,
 * la descripción o la categoría, sin distinguir mayúsculas ni tildes.
 */
export function matchesQuery(
  module: Pick<ModuleCatalogItem, 'name' | 'description' | 'category'>,
  query: string,
): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const text = normalize(`${module.name} ${module.description} ${module.category}`);
  return words.every((word) => text.includes(word));
}

/** Minúsculas y sin tildes: «nutricion» encuentra «Nutrición». */
function normalize(text: string): string {
  return text
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}
