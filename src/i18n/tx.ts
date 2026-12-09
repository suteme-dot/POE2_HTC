import { cloneElement, createElement, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import { t } from './index.ts';

type Vars = Record<string, ReactNode>;

/**
 * Translate a sentence that has markup inside it, as ONE string.
 *
 * Japanese word order differs from English, so a sentence split into pieces around a `<strong>` or a
 * link cannot be translated piece by piece: each piece comes back in English order. `tx` takes the
 * whole sentence with numbered tags and puts the elements back where the translation puts them.
 *
 *   tx('Raise <0>Search effort</0> and compute again.', [<strong />])
 *   ja: '<0>探索の強度</0>を上げて、もう一度計算してください。'
 *
 * - `<n>…</n>` wraps the text in `elements[n]` (its props are kept, its children replaced).
 * - `<n/>` places `elements[n]` as it is (an icon, a line break).
 * - `{name}` is replaced by `vars[name]`, which may be text or an element.
 * A missing dictionary entry renders the English sentence, as `t` does.
 */
export function tx(en: string, elements: readonly ReactElement[] = [], vars?: Vars): ReactNode {
  const s = t(en);
  let key = 0;
  const parse = (text: string): ReactNode[] => {
    const out: ReactNode[] = [];
    const re = /<(\d+)\/>|<(\d+)>([\s\S]*?)<\/\2>|\{([A-Za-z0-9_]+)\}/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      if (m[1] !== undefined) {
        const el = elements[Number(m[1])];
        if (el) out.push(cloneElement(el, { key: `tx${key++}` }));
      } else if (m[2] !== undefined) {
        const el = elements[Number(m[2])];
        const inner = parse(m[3] ?? '');
        if (el) out.push(cloneElement(el, { key: `tx${key++}` }, ...inner));
        else out.push(...inner);
      } else if (m[4] !== undefined) {
        const v = vars?.[m[4]];
        if (v !== undefined && v !== null && v !== false) {
          out.push(isValidElement(v) ? cloneElement(v, { key: `tx${key++}` }) : (v as ReactNode));
        }
      }
      last = re.lastIndex;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  };
  return createElement(Fragment, null, ...parse(s));
}
