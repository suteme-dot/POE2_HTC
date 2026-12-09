// The words the screen uses for a rune: its name (Japanese where the term tables have it), the element it
// converts to, and the caveat about what it converts. Built here from the rune table in `runes.ts`, so a
// sentence the engine package writes in English never reaches the screen.

import { RUNE_BY_ID, aldurEats } from '../../packages/engine/src/runes.ts';
import { currencyJa } from '../i18n/gameTerms.ts';
import { t } from '../i18n/index.ts';

/** A rune by its id (`passion-of-aldur`), as the player knows it: the Japanese name, else the English. */
export function runeLabel(id: string): string {
  const name = RUNE_BY_ID.get(id)?.name ?? id;
  return currencyJa(name) ?? name;
}

/** An element (`fire`) as a word on screen. */
export const elementWord = (element: string): string =>
  t(element.charAt(0).toUpperCase() + element.slice(1));

/**
 * What socketing an Aldur rune costs beyond the plan's arithmetic: the socket, and every other element's
 * "gain as extra" modifier on the item, which it converts too (`aldurEats`).
 */
export function runeCaveat(id: string, element: string): string {
  const eats = aldurEats(id).map(elementWord);
  return t('Socketing {rune} spends a rune socket and converts EVERY {list} “gain as extra” modifier on the item to {element} — including any you meant to keep.', {
    rune: runeLabel(id), list: eats.length > 0 ? eats.join(t(', ')) : t('other'), element: elementWord(element),
  });
}
