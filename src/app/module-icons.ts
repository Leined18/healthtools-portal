import { LaunchCard } from './launch-cards';
import { ModuleCatalogItem } from './module-catalog.service';

/** Iconos que una app puede pedir en el `icon` de su `/manifest`: trazos SVG de 24×24. Los mismos que en la plantilla. */
const MODULE_ICONS: ReadonlyMap<string, string> = new Map([
  ['bolt', 'M13 3 5 14h6l-1 7 8-11h-6l1-7Z'],
  ['book', 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5ZM12 6.5v13'],
  ['box', 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'],
  ['calendar', 'M4 6h16v14H4V6ZM4 10.5h16M8 3.5V8M16 3.5V8M8 14h3M8 17h6'],
  ['clock', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3 2'],
  [
    'drop',
    'M12 3.5s6 6.3 6 10.5a6 6 0 0 1-12 0c0-4.2 6-10.5 6-10.5ZM9.5 14.5a2.5 2.5 0 0 0 2.5 2.5',
  ],
  ['food', 'M7 3v7M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M7 10v11M17 21v-7M17 14h-3V8c0-3 1.5-5 3-5v11Z'],
  [
    'heart',
    'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z',
  ],
  ['home', 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6'],
  ['leaf', 'M5 19C4 11 9 5 20 4c0 11-6 16-13 14M5 20c2-5 5-8.5 9.5-11'],
  ['list', 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01'],
  ['magnet', 'M5 3h5v8a2 2 0 0 0 4 0V3h5v8a7 7 0 0 1-14 0zM5 7.5h5M14 7.5h5'],
  [
    'people',
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6M18 14a6.5 6.5 0 0 1 3.5 6',
  ],
  ['receipt', 'M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9.5 8h5M9.5 12h5'],
  ['tool', 'M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-3-3 2.5-2.5Z'],
  ['wallet', 'M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5V18a2 2 0 0 0 2 2h14V8H6.5M16.5 14h.01'],
]);

/** La tarjeta de un módulo. Con un icono que el portal no conoce se ve la inicial. */
export function moduleCard({ id, name, description, icon }: ModuleCatalogItem): LaunchCard {
  return { id, name, description, icon: MODULE_ICONS.get(icon ?? '') };
}
