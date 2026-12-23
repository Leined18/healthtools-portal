import { LaunchCard } from './launch-cards';
import { ModuleCatalogItem } from './module-catalog.service';

/** Iconos que una app puede pedir en el `icon` de su `/manifest`: trazos SVG de 24×24. */
const MODULE_ICONS: ReadonlyMap<string, string> = new Map([
  ['box', 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'],
  ['magnet', 'M5 3h5v8a2 2 0 0 0 4 0V3h5v8a7 7 0 0 1-14 0zM5 7.5h5M14 7.5h5'],
]);

/** La tarjeta de un módulo. Con un icono que el portal no conoce se ve la inicial. */
export function moduleCard({ id, name, description, icon }: ModuleCatalogItem): LaunchCard {
  return { id, name, description, icon: MODULE_ICONS.get(icon ?? '') };
}
