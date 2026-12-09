// Japanese names for game terms: modifier text, tier names, bases, item classes and currencies.
//
// The names come from the term tables in `data/i18n/ja/` (PoE2DB's Japanese pages, CC BY-NC-SA 3.0;
// see that folder's README). They are never edited here: a wrong name is reported, not patched.
//
// DISPLAY ONLY. The engine, the planners, the price sheet and the trade links keep working on the English
// ids and text. A Japanese name replaces the English one only at the point it is shown.
//
// The tables are installed by `loadEngine` (main thread and worker alike) once they have loaded. Until
// then, or when a table failed to load, every lookup answers `undefined` and the English stays on
// screen. The test suite mocks `loadEngine`, so the existing tests see English; a test that wants
// Japanese calls `installGameTerms` itself.

export interface ModTerms {
  readonly text?: string;
  /** English tier name → Japanese tier name. */
  readonly tiers?: Readonly<Record<string, string>>;
}

/**
 * The supplementary rune table (`data/i18n/ja-extra/runes.json`): names the main tables lack, taken from
 * the same PoE2DB pages in English and Japanese. Rune-pool modifiers are keyed by their English text,
 * because the same modifier sits under a different id on every base.
 */
export interface RuneTerms {
  readonly names: Readonly<Record<string, string>>;
  /** By the pool's tag in the app (`destruction`). */
  readonly pools: Readonly<Record<string, string>>;
  readonly modText: Readonly<Record<string, string>>;
  readonly tiers: Readonly<Record<string, string>>;
}

export interface GameTermTables {
  /** By mod id (`mods[].id` in the patch data). */
  readonly mods: Readonly<Record<string, ModTerms>>;
  /** By English base name. */
  readonly bases: Readonly<Record<string, string>>;
  /** By English item class name ("Body Armours") or the app's base id ("Body_Armours_dex"). */
  readonly itemClasses: Readonly<Record<string, string>>;
  /** By the English item name ("Orb of Transmutation", "Omen of Whittling"). */
  readonly currencies: Readonly<Record<string, string>>;
  readonly runes?: RuneTerms;
}

/** The files as they sit in `data/i18n/ja/`. */
export interface ModsTermFile { readonly mods: Readonly<Record<string, ModTerms>> }
export interface BasesTermFile {
  readonly bases: Readonly<Record<string, string>>;
  readonly itemClasses: Readonly<Record<string, string>>;
}
export interface CurrenciesTermFile { readonly names: Readonly<Record<string, string>> }

let tables: GameTermTables | null = null;

/** Install (or, with `null`, remove) the tables. Replaces whatever was installed before. */
export function installGameTerms(next: GameTermTables | null): void {
  tables = next;
  missing.clear();
}

export function gameTermsFromFiles(
  mods: ModsTermFile, bases: BasesTermFile, currencies: CurrenciesTermFile, runes?: RuneTerms,
): GameTermTables {
  return {
    mods: mods.mods, bases: bases.bases, itemClasses: bases.itemClasses, currencies: currencies.names,
    ...(runes ? { runes } : {}),
  };
}

/** The app writes some names with a typographic apostrophe ("Astrid’s"); the tables use a plain one. */
const plain = (en: string): string => en.replace(/[’‘]/g, "'");

export const gameTermsInstalled = (): boolean => tables !== null;

// ── Missing names, counted for development ───────────────────────────────────

const missing = new Map<string, Set<string>>();
let reportScheduled = false;

/** Count a lookup the tables could not answer, and in development print one summary a little later. */
function miss(kind: string, key: string): undefined {
  if (tables === null || !import.meta.env.DEV) return undefined;
  const set = missing.get(kind) ?? new Set<string>();
  set.add(key);
  missing.set(kind, set);
  if (!reportScheduled) {
    reportScheduled = true;
    setTimeout(() => {
      const lines = [...missing].map(([k, s]) => `${k}: ${s.size} (e.g. ${[...s].slice(0, 5).join(' / ')})`);
      console.warn(`[i18n] game terms shown in English:\n${lines.join('\n')}`);
    }, 5000);
  }
  return undefined;
}

// ── Lookups: each answers undefined when the table has no name ───────────────

/** A modifier's Japanese text, by id; a rune-pool modifier, by its English text (`en`). */
export function modTextJa(id: string, en?: string): string | undefined {
  if (tables === null) return undefined;
  return tables.mods[id]?.text ?? (en === undefined ? undefined : tables.runes?.modText[en]) ?? miss('mod text', id);
}

export function tierNameJa(id: string, enName: string): string | undefined {
  if (tables === null) return undefined;
  return tables.mods[id]?.tiers?.[enName] ?? tables.runes?.tiers[enName] ?? miss('tier name', `${id} · ${enName}`);
}

/** A rune-pool's name ("destruction" → デストラクション). */
export function runePoolJa(tag: string): string | undefined {
  if (tables === null) return undefined;
  return tables.runes?.pools[tag] ?? miss('rune pool', tag);
}

export function baseJa(en: string): string | undefined {
  if (tables === null) return undefined;
  return tables.bases[en] ?? miss('base', en);
}

export function itemClassJa(en: string): string | undefined {
  if (tables === null) return undefined;
  return tables.itemClasses[en] ?? miss('item class', en);
}

/** An item by its English name: orbs, omens, essences, bones — and runes, from either table. */
export function currencyJa(en: string): string | undefined {
  if (tables === null) return undefined;
  const key = plain(en);
  return tables.currencies[en] ?? tables.currencies[key] ?? tables.runes?.names[key] ?? miss('currency', en);
}

// ── Display helpers: Japanese where the table has it, the English otherwise ──

/** A modifier's text for display. */
export const modName = (id: string, en: string): string => modTextJa(id, en) ?? en;

/** A tier's name for display. */
export const tierName = (id: string, en: string): string => tierNameJa(id, en) ?? en;

/** Fill each `#` in order with the next value; a `#` with no value left stays `#`. */
export function fillHashes(text: string, values: readonly string[]): string {
  let i = 0;
  return text.replace(/#/g, () => values[i++] ?? '#');
}

/**
 * A modifier's text with the values one tier rolls, for display.
 *
 * The Japanese lines of a multi-line modifier are in the game's order, which is not always the English
 * order (the tables' README). Filling values in English order would then put a number on the wrong line,
 * so when more than one Japanese line holds a `#`, the English text is filled instead. A single line, or
 * one line with numbers, fills the Japanese.
 */
export function modNameWithValues(id: string, en: string, values: readonly string[]): string {
  const ja = modTextJa(id, en);
  if (values.length === 0) return ja ?? en;
  if (ja === undefined) return fillHashes(en, values);
  const linesWithValues = ja.split('\n').filter((l) => l.includes('#')).length;
  return linesWithValues > 1 ? fillHashes(en, values) : fillHashes(ja, values);
}

/** A base or base-row name for display: the base table, then the item-class table. */
export const baseName = (en: string): string => baseJa(en) ?? itemClassJa(en) ?? en;

/**
 * The full English names of the orbs the price sheet lists, by sheet key. These are the names the game
 * and the term table use ("Greater Exalted Orb"); the plan labels abbreviate them ("Exalted (Greater)").
 */
export const ORB_NAME: Readonly<Record<string, string>> = {
  transmute: 'Orb of Transmutation', transmute_greater: 'Greater Orb of Transmutation', transmute_perfect: 'Perfect Orb of Transmutation',
  augment: 'Orb of Augmentation', augment_greater: 'Greater Orb of Augmentation', augment_perfect: 'Perfect Orb of Augmentation',
  regal: 'Regal Orb', regal_greater: 'Greater Regal Orb', regal_perfect: 'Perfect Regal Orb',
  exalt: 'Exalted Orb', exalt_greater: 'Greater Exalted Orb', exalt_perfect: 'Perfect Exalted Orb',
  chaos: 'Chaos Orb', chaos_greater: 'Greater Chaos Orb', chaos_perfect: 'Perfect Chaos Orb',
  alchemy: 'Orb of Alchemy', annul: 'Orb of Annulment', divine: 'Divine Orb', vaal: 'Vaal Orb',
};

/** An omen named from its sheet id: `OmenofSinistralExaltation` → "Omen of Sinistral Exaltation". */
export const omenName = (id: string): string =>
  id.replace(/^Omenof/, 'Omen of ').replace(/([a-z])([A-Z])/g, '$1 $2');

/**
 * Words the planners use for a KIND of currency rather than one item, which therefore have no row in
 * the term table. They are the words the rest of the app's Japanese already uses for these.
 */
const KIND_JA: Readonly<Record<string, string>> = {
  'Desecration': '冒涜',
  // The grade the table's bone names share: 古代の顎骨 / 古代の肋骨 / 古代の鎖骨 (Ancient Jawbone, Rib, Collarbone).
  'Ancient bone': '古代の骨',
  'Essence': 'エッセンス',
  'Perfect Essence': 'パーフェクトエッセンス',
};

/** One currency name or kind word in Japanese, or undefined when neither table has it. */
export function termJa(en: string): string | undefined {
  if (tables === null) return undefined;
  return KIND_JA[en] ?? currencyJa(en);
}

/**
 * A label made of names joined by " + " ("Perfect Essence + Omen of Dextral Crystallisation"), each
 * part in Japanese where the tables have it. Unchanged while no tables are installed.
 */
export function termLabel(label: string): string {
  if (tables === null) return label;
  return label.split(' + ').map((part) => termJa(part) ?? part).join(' + ');
}

// ── Search ───────────────────────────────────────────────────────────────────

/**
 * A string folded for searching: full- and half-width the same (NFKC), case ignored, and katakana
 * read as hiragana, so "ｶｵｽ", "カオス" and "かおす" find the same thing.
 */
export function searchKey(s: string): string {
  return s.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** Whether a search query matches any of the names given (English and Japanese alike). */
export function matchesSearch(query: string, ...names: readonly (string | undefined)[]): boolean {
  const q = searchKey(query.trim());
  if (q === '') return true;
  return names.some((n) => n !== undefined && searchKey(n).includes(q));
}
