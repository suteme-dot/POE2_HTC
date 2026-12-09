// Plain words for a state of a craft, and for what one move did to it — what a player following the
// plan reads beside the game. Both are read off the plan's own states, so they can only say what the
// plan knows: which wanted mods are on the item, which are stuck below their tier, and how many mods
// nobody asked for sit on each side.

import type { EnginePolicyEdge, EnginePolicyNode } from './engineTypes';
import { changesBetween } from './policyPath';
import { t } from '../i18n/index.ts';

const WORDS = [t('no'), t('one'), t('two'), t('three')];
/** "one prefix", "two suffixes". `prefix`/`suffix` + "es" is the English plural both words take. */
function countPhrase(n: number, side: 'prefix' | 'suffix'): string {
  const word = WORDS[n] ?? String(n);
  if (side === 'prefix') return n > 1 ? t('{n} prefixes', { n: word }) : t('{n} prefix', { n: word });
  return n > 1 ? t('{n} suffixes', { n: word }) : t('{n} suffix', { n: word });
}
/** "a prefix" for one, otherwise the counted form. */
function somePhrase(n: number, side: 'prefix' | 'suffix'): string {
  if (n === 1) return side === 'prefix' ? t('a prefix') : t('a suffix');
  return countPhrase(n, side);
}
function joinWith(parts: readonly string[], glue: 'and' | 'plus' | 'dot' | 'semi'): string {
  const head = parts[0];
  if (head === undefined) return '';
  return parts.slice(1).reduce((list, next) => {
    if (glue === 'and') return t('{list} and {next}', { list, next });
    if (glue === 'plus') return t('{list} + {next}', { list, next });
    if (glue === 'dot') return t('{list} · {next}', { list, next });
    return t('{list}; {more}', { list, more: next });
  }, head);
}

/** The label of the move that bins the item for a fresh base (engineMap's `actionLabel`). */
export const START_OVER = t('Start over with a new base');

/**
 * The item a state stands for: "Rare · Spell Damage + Cast Speed, and one prefix you did not ask for".
 *
 * `plain` names the start when it is a bare base ("A plain tablet"). `blockers` adds what has to come
 * off before the craft can go on — a wanted mod rolled below its tier, a mod of a wanted one's family,
 * a mod a Desecration placed. The Tablets tab leaves them out: its list has always read without them.
 */
export function describeItem(n: EnginePolicyNode, plain: string, blockers = true): string {
  if (n.isStart && n.rarity === 'normal') return plain;
  const kind = n.rarity === 'magic' ? t('Magic') : n.rarity === 'rare' ? t('Rare') : t('Normal');
  const junk = n.junkPrefixes + n.junkSuffixes === 0 ? ''
    : joinWith([n.junkPrefixes ? countPhrase(n.junkPrefixes, 'prefix') : '', n.junkSuffixes ? countPhrase(n.junkSuffixes, 'suffix') : ''].filter(Boolean), 'plus');
  const held = joinWith(n.present.map((m) => m.text), 'plus');
  const item = !held && !junk ? t('{kind} · nothing on it', { kind })
    : held && junk ? t('{kind} · {mods}, and {junk} you did not ask for', { kind, mods: held, junk })
    : junk ? t('{kind} · {junk}, none of them wanted', { kind, junk })
    : t('{kind} · {mods}', { kind, mods: held });
  if (!blockers) return item;
  const stuck = [
    ...n.blocked.map((m) => t('{mod} is below the tier you asked', { mod: m.text })),
    ...(n.obstacles ?? []).map((m) => t('{mod} blocks a mod you want', { mod: m.text })),
  ];
  const carved = n.desecratedTarget ? t('{mod} came from a Desecration', { mod: n.desecratedTarget })
    : n.desecratedJunk === 'prefix' ? t('the unwanted prefix came from a Desecration')
    : n.desecratedJunk === 'suffix' ? t('the unwanted suffix came from a Desecration') : '';
  return joinWith([item, ...stuck, carved].filter(Boolean), 'semi');
}

/** A button reads as a sentence, and "a prefix you did not ask for lands" starts one. */
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * What one outcome of a move DID to the item, as the player sees it: "Spell Damage lands", "a prefix you
 * did not ask for lands", "Cast Speed is removed". `next` undefined, or the state itself, is an outcome
 * that leaves the item where it was as far as the plan is concerned — a Chaos swapping one unwanted
 * mod for another on the same side.
 */
export function outcomeWords(node: EnginePolicyNode, next: EnginePolicyNode | undefined, edge: EnginePolicyEdge): string {
  if (!next || next.key === node.key) return t('Nothing that helps — the item counts the same as before');
  const c = changesBetween(node, next, edge);
  const parts: string[] = [];
  if (c.gained.length > 0) {
    const mods = joinWith(c.gained, 'and');
    parts.push(c.gained.length === 1 ? t('{mods} lands', { mods }) : t('{mods} land', { mods }));
  }
  if (c.blocked.length > 0) {
    const mods = joinWith(c.blocked, 'and');
    parts.push(c.blocked.length === 1
      ? t('{mods} lands below the tier you asked', { mods })
      : t('{mods} land below the tier you asked', { mods }));
  }
  if (c.lost.length > 0) {
    const mods = joinWith(c.lost, 'and');
    parts.push(c.lost.length === 1 ? t('{mods} is removed', { mods }) : t('{mods} are removed', { mods }));
  }
  // Into the goal the junk counts say nothing (the goal is drawn clean), and a finished item is finished
  // whatever else sits on it, so only the way there is worth a word.
  if (!next.isGoal) {
    for (const side of ['prefix', 'suffix'] as const) {
      const d = side === 'prefix' ? c.junk.prefixes : c.junk.suffixes;
      if (d > 0) {
        const thing = somePhrase(d, side);
        parts.push(d === 1 ? t('{thing} you did not ask for lands', { thing }) : t('{thing} you did not ask for land', { thing }));
      }
      if (d < 0) {
        const thing = somePhrase(-d, side);
        parts.push(-d === 1 ? t('{thing} you did not want is removed', { thing }) : t('{thing} you did not want are removed', { thing }));
      }
    }
  }
  if (parts.length === 0) return next.isGoal ? t('Finished') : t('Nothing that helps — the item counts the same as before');
  const body = cap(joinWith(parts, 'dot'));
  return next.isGoal ? t('{what} — finished', { what: body }) : body;
}
