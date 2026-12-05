import { ja } from './ja.ts';

/**
 * Translate an English source string. A missing dictionary entry stays English,
 * so an untranslated string still renders.
 *
 * Placeholders are `{name}` and are filled from `vars` on the string that is
 * shown, so a translation can put `{n}` wherever Japanese word order needs it.
 * Each value is inserted literally: `$` in a value is not a replacement pattern.
 *
 * In development, each missing key is warned once. A render calls `t` on every
 * pass; warning on every call would bury the list of strings that still need a
 * translation.
 */
const warned = new Set<string>();

export function t(en: string, vars?: Record<string, string | number | undefined | null>): string {
  const translated = ja[en];
  if (translated === undefined && import.meta.env.DEV && !warned.has(en)) {
    warned.add(en);
    console.warn(`[i18n] untranslated: ${en}`);
  }
  let s = translated ?? en;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      // `String.replaceAll` is the same literal replacement. This project
      // typechecks against ES2020, whose lib does not include it, and a string
      // replacement would also treat `$&` in the value as the matched text.
      s = s.split(`{${k}}`).join(String(v));
    }
  }
  return s;
}
