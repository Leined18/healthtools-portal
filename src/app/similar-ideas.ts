import { Idea } from './ideas.service';

/** Palabras que salen en cualquier idea: compartirlas no las hace parecidas. */
const COMMON = new Set(
  (
    'algo algun alguna ahora anadir antes aplicacion aqui cada como con cosas cuando desde donde ella ellos ' +
    'esta este esto estos forma gustaria hacer haya idea ideas les los mas mejor misma mismo modulo modulos mucho ' +
    'muy nuevo nueva otra otras otro otros para pero podria podrian poner poder porque puede pueda puedan pueden que ' +
    'quiero sea sean ser seria sin sobre solo tambien tener tenga tiene toda todas todo todos una unas unos usar ' +
    'vitatools'
  ).split(' '),
);
const SHOWN = 3;
/** «Receta» y «recetas», «caduca» y «caducidad»: basta con que empiecen igual. */
const ROOT_LENGTH = 5;

export function keywords(text: string): Set<string> {
  const plain = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[a-z0-9]{3,}/g);
  return new Set(
    (plain ?? []).filter((word) => !COMMON.has(word)).map((word) => word.slice(0, ROOT_LENGTH)),
  );
}

/** Las ideas abiertas de otras personas que más se parecen a lo que se está escribiendo. */
export function similarIdeas(draft: string, ideas: readonly Idea[]): Idea[] {
  const wanted = keywords(draft);
  if (!wanted.size) {
    return [];
  }
  // Con una o dos palabras escritas basta una en común; con más, una sola sería casualidad.
  const needed = wanted.size > 2 ? 2 : 1;
  return ideas
    .filter((idea) => isOpen(idea) && !idea.mine)
    .map((idea) => {
      const words = keywords(idea.text);
      return { idea, shared: [...wanted].filter((word) => words.has(word)).length };
    })
    .filter(({ shared }) => shared >= needed)
    .sort((a, b) => b.shared - a.shared || b.idea.supports - a.idea.supports)
    .slice(0, SHOWN)
    .map(({ idea }) => idea);
}

/** Queda algo por decidir o por hacer. */
export function isOpen(idea: Idea): boolean {
  return idea.status === 'NEW' || idea.status === 'ACCEPTED';
}
