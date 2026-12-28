/** Sitio del portal, tal como lo dice la dirección: `#biodecodificacion/ficha/…` es una ficha dentro de un módulo. */
export interface Place {
  /** Módulo, familia o página; null en la portada. */
  id: string | null;
  /** Sitio dentro del módulo, listo para su dirección (`#ficha/…`); vacío si es su portada. */
  entry: string;
}

/** Enlace a un sitio de un módulo: solo un ancla sencilla, nunca otra dirección. */
export function isSafeLink(link: string): boolean {
  return /^#[\w\-/]*$/.test(link);
}

export function placeFromHash(hash: string): Place {
  const [, id, entry = ''] = /^#?([^/]*)(?:\/(.*))?$/.exec(hash) ?? [];
  const link = `#${entry}`;
  try {
    return {
      id: decodeURIComponent(id ?? '') || null,
      entry: entry && isSafeLink(link) ? link : '',
    };
  } catch {
    return { id: null, entry: '' };
  }
}

export function hashOf(id: string, entry = ''): string {
  const inside = isSafeLink(entry) ? entry.slice(1) : '';
  return `#${encodeURIComponent(id)}${inside ? `/${inside}` : ''}`;
}

/**
 * A dónde volver tras iniciar sesión. Viaja en la sesión de Auth0, no en la dirección, y aun así solo se admite un
 * sitio del propio portal: nadie puede preparar un enlace que acabe fuera de VitaTools.
 */
export function returnPlace(target: unknown): string | null {
  return typeof target === 'string' && /^\/#[\w%-]+(\/[\w\-/]*)?$/.test(target) ? target : null;
}
