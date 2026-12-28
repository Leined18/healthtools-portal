import { Idea, IdeaStatus } from './ideas.service';
import { ModuleCatalogItem } from './module-catalog.service';

/** Las ideas de un módulo: arriba lo que está en marcha y, plegado, lo que ya se cerró. */
export interface IdeaGroup {
  /** Id del módulo; vacío para las de VitaTools en general. */
  id: string;
  name: string;
  open: Idea[];
  closed: Idea[];
}

export const GENERAL = 'VitaTools en general';

/** Lo aceptado va delante porque es lo próximo; después, lo que más gente quiere. */
const ORDER: Record<IdeaStatus, number> = {
  PENDING: 0,
  ACCEPTED: 1,
  NEW: 2,
  DONE: 3,
  DECLINED: 4,
};

export function groupIdeas(
  ideas: readonly Idea[],
  modules: readonly Pick<ModuleCatalogItem, 'id' | 'name'>[],
): IdeaGroup[] {
  const groups = new Map<string, IdeaGroup>(
    [...modules, { id: '', name: GENERAL }].map(({ id, name }) => [
      id,
      { id, name, open: [], closed: [] },
    ]),
  );
  for (const idea of ideas) {
    // Un módulo que ya no está en el catálogo no esconde sus ideas.
    const group = groups.get(idea.module ?? '') ?? groups.get('')!;
    (isSettled(idea) ? group.closed : group.open).push(idea);
  }
  const sorted = (list: Idea[]) =>
    list.sort(
      (a, b) =>
        ORDER[a.status] - ORDER[b.status] ||
        b.supports - a.supports ||
        b.createdAt.localeCompare(a.createdAt),
    );
  return [...groups.values()]
    .filter(({ open, closed }) => open.length + closed.length)
    .map((group) => ({ ...group, open: sorted(group.open), closed: sorted(group.closed) }));
}

/** El título, si la idea empieza con una línea corta aparte. El «[Módulo]» del principio ya lo dice el grupo. */
export function readable(text: string): { title: string; body: string } {
  const clean = text.replace(/^\[[^\]\n]{1,30}\]\s*/, '') || text;
  const [first, ...rest] = clean.split(/\n\s*\n/);
  return rest.length && first.length <= 90 && !first.includes('\n')
    ? { title: first, body: rest.join('\n\n') }
    : { title: '', body: clean };
}

function isSettled(idea: Idea): boolean {
  return idea.status === 'DONE' || idea.status === 'DECLINED';
}
