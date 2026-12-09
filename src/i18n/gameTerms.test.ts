import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  baseName, currencyJa, gameTermsFromFiles, installGameTerms, matchesSearch, modName, modNameWithValues, modTextJa,
  runePoolJa, searchKey, termLabel, tierName,
  type BasesTermFile, type CurrenciesTermFile, type ModsTermFile, type RuneTerms,
} from './gameTerms.ts';
import { runeLabel } from '../lib/runeWords.ts';
import { loadShippedPatch } from '../../packages/engine/src/loadPatch.ts';
import { loadFrozenPrices } from '../../packages/optimizer/src/frozenPrices.ts';
import { listMods, optimize } from '../lib/engine.ts';
import { mapMarkov, modLabel, modTextAtTier } from '../lib/engineMap.ts';

// The real tables, as the app fetches them (data/i18n/ja/). Read here rather than fetched, because the
// browser path is `loadEngine` and the test suite mocks it — which is also why every other test sees
// English: nothing installs the tables unless a test does, as these do.
const json = <T>(file: string): T => JSON.parse(readFileSync(`data/i18n/ja/${file}`, 'utf8')) as T;
const TABLES = gameTermsFromFiles(
  json<ModsTermFile>('mods.json'), json<BasesTermFile>('bases.json'), json<CurrenciesTermFile>('currencies.json'),
);

afterEach(() => installGameTerms(null));

const PHYS = 'Bows/LocalPhysicalDamage';
// In unmatched.json: a rune-pool modifier PoE2DB has no Japanese page for.
const RUNE_MOD = 'Body_Armours_dex/Rune_soul_ReducedAilmentDuration';
// Japanese "回避力 +#\n最大エナジーシールド +#": numbers on two lines.
const HYBRID = 'Body_Armours_dex_int/LocalBaseEvasionRatingAndEnergyShield';

describe('game-term lookups', () => {
  it('answer nothing until the tables are installed, so the English stays', () => {
    expect(modTextJa(PHYS)).toBeUndefined();
    expect(modName(PHYS, 'Adds # to # Physical Damage')).toBe('Adds # to # Physical Damage');
    expect(termLabel('Exalted Orb + Omen of Light')).toBe('Exalted Orb + Omen of Light');
  });

  it('show an id the table has in Japanese, and one it lacks in English', () => {
    installGameTerms(TABLES);
    expect(modName(PHYS, 'Adds # to # Physical Damage')).toBe('#から#の物理ダメージを追加する');
    expect(modTextJa(RUNE_MOD)).toBeUndefined();
    expect(modName(RUNE_MOD, '#% reduced Duration of Ailments on You')).toBe('#% reduced Duration of Ailments on You');
  });

  it('name tiers, bases, item classes and currencies from the tables', () => {
    installGameTerms(TABLES);
    expect(tierName(PHYS, 'Glinting')).toBe('閃く');
    expect(tierName(PHYS, 'Not A Tier')).toBe('Not A Tier');
    expect(baseName('Attuned Wand')).toBe('同調のワンド');
    expect(baseName('Body_Armours_dex')).toBe('鎧（器用さ）');
    expect(termLabel('Perfect Essence + Omen of Dextral Crystallisation')).toBe('パーフェクトエッセンス + 右側の結晶化のお告げ');
    expect(termLabel('Greater Exalted Orb')).toBe('高貴なオーブ (上級)');
  });
});

describe('a modifier with its rolled values', () => {
  it('fills the Japanese text when the numbers sit on one line', () => {
    installGameTerms(TABLES);
    expect(modNameWithValues(PHYS, 'Adds # to # Physical Damage', ['3–5', '6–9'])).toBe('3–5から6–9の物理ダメージを追加する');
  });

  // The tables' README: a multi-line modifier's Japanese lines follow the game's order, which is not
  // always the English one. Filling in English order could put a number on the wrong line.
  it('fills the English text when the Japanese has numbers on more than one line', () => {
    installGameTerms(TABLES);
    const en = '+# to Evasion Rating\n+# to maximum Energy Shield';
    expect(modNameWithValues(HYBRID, en, ['142–161', '43–48'])).toBe('+142–161 to Evasion Rating\n+43–48 to maximum Energy Shield');
    expect(modNameWithValues(HYBRID, en, [])).toBe('回避力 +#\n最大エナジーシールド +#');
  });
});

describe('searching', () => {
  it('folds width, case and katakana/hiragana', () => {
    expect(searchKey('ｶｵｽ')).toBe(searchKey('かおす'));
    expect(searchKey('カオス')).toBe('かおす');
    expect(searchKey('ＡＢＣ')).toBe('abc');
    expect(matchesSearch('ぶつりダメージ', 'Adds # to # Physical Damage', '#から#のブツリダメージを追加する')).toBe(true);
  });

  it('finds the same modifier by its Japanese and by its English text', () => {
    installGameTerms(TABLES);
    const data = loadShippedPatch('data/patches/0.5.0');
    const all = [...listMods(data, 'Bows').prefixes, ...listMods(data, 'Bows').suffixes];
    const hits = (q: string) => all.filter((m) => matchesSearch(q, m.text, m.textJa)).map((m) => m.id);
    expect(hits('物理ダメージを追加')).toContain(PHYS);
    expect(hits('adds # to # physical')).toContain(PHYS);
    expect(hits('ＰＨＹＳＩＣＡＬ')).toContain(PHYS);
  });
});

describe('the app shows the Japanese names', () => {
  const data = loadShippedPatch('data/patches/0.5.0');
  const eng = { data, prices: loadFrozenPrices() };
  const phys = () => listMods(data, 'Bows').prefixes.find((m) => m.id === PHYS)!;

  it('lists a modifier with its Japanese text and Japanese tier names, keeping the English', () => {
    installGameTerms(TABLES);
    const m = phys();
    expect(m.text).toBe('Adds # to # Physical Damage');
    expect(modLabel(m)).toBe('#から#の物理ダメージを追加する');
    expect(m.tiers.some((t) => t.label.includes('閃く'))).toBe(true);
    expect(modTextAtTier(m, 1)).toMatch(/の物理ダメージを追加する$/);
  });

  it('names a route step by the Japanese orb, and in English without the tables', () => {
    const run = () => optimize(eng, 'Bows', 82, [{ modId: PHYS, tierDisplay: 1 }]);
    const english = run();
    installGameTerms(TABLES);
    const japanese = run();
    const labels = japanese.frontier.flatMap((p) => p.steps.map((s) => s.label));
    expect(labels.some((l) => l.includes('変成のオーブ'))).toBe(true);
    expect(english.frontier.flatMap((p) => p.steps.map((s) => s.label)).some((l) => l.includes('Transmutation'))).toBe(true);
    // Names only: every number the planner produced is the same with the tables in.
    const numbers = (r: typeof english) => r.frontier.map((p) => [p.probability, p.perAttempt, p.expected, p.steps.map((s) => s.prob)]);
    expect(numbers(japanese)).toEqual(numbers(english));
  });
});

describe('the planners never read the Japanese names', () => {
  // The tables are display only. The engine and the optimizer stay on the English ids and text, so a
  // probability or a cost cannot move because a name was translated.
  it('no file under packages/ imports the i18n code or the term tables', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) { if (f !== 'node_modules') walk(p); }
        else if (/\.tsx?$/.test(f)) files.push(p);
      }
    };
    walk('packages');
    const offenders = files.filter((f) => /i18n\//.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

describe('the true cost’s moves are named in Japanese', () => {
  // Each move named from the full names of what it spends — the bone, then every omen in the order the
  // price charges them (`stepOmenIds`) — rather than the English abbreviations.
  const node = (action: object) => ({
    key: 's', present: [], blocked: [], junkPrefixes: 0, junkSuffixes: 0, isStart: true, isGoal: false,
    expectedCost: 1, rarity: 'rare', visitRate: 1, depth: 1, action,
  });
  const name = (action: object): string | undefined => {
    const res = {
      expectedCost: 1, feasible: true, converged: true, bound: 'exact', edges: [], policy: new Map(), nodes: [node(action)],
    } as unknown as Parameters<typeof mapMarkov>[1];
    return mapMarkov({ mods: new Map() } as unknown as Parameters<typeof mapMarkov>[0], res).nodes[0]!.action;
  };

  it('names a Desecration’s bone grade and each omen', () => {
    installGameTerms(TABLES);
    expect(name({ currency: 'desecrate', ancient: true, boss: 'liege', side: 'suffix', echoes: true }))
      .toBe('冒涜 (古代の骨) + 君主のお告げ + 右手のネクロマンシーのお告げ + アビスの反響のお告げ');
  });

  it('names an orb by its strength and side omen', () => {
    installGameTerms(TABLES);
    expect(name({ currency: 'exalt', strength: 'greater', side: 'prefix' })).toBe('高貴なオーブ (上級) + 左側の高貴なお告げ');
    expect(name({ currency: 'annul', light: true })).toBe('消去のオーブ + 光のお告げ');
    expect(name({ currency: 'transmute', strength: 'perfect' })).toBe('変成のオーブ (完全)');
  });

  it('keeps the English names without the tables', () => {
    expect(name({ currency: 'exalt', strength: 'greater', side: 'prefix' })).toBe('Exalt (Sinistral, Greater)');
  });
});

describe('runes and their modifiers, from the supplementary PoE2DB table', () => {
  // data/i18n/ja-extra/runes.json: the rune names and rune-pool modifiers the main tables lack.
  const RUNES = JSON.parse(readFileSync('data/i18n/ja-extra/runes.json', 'utf8')) as RuneTerms;
  const WITH_RUNES = gameTermsFromFiles(
    json<ModsTermFile>('mods.json'), json<BasesTermFile>('bases.json'), json<CurrenciesTermFile>('currencies.json'), RUNES,
  );

  it('names a rune whether the app spells it with a typographic or a plain apostrophe', () => {
    installGameTerms(WITH_RUNES);
    expect(currencyJa('Astrid’s Creativity')).toBe('アストリッドの創造性');
    expect(currencyJa("Thrud's Might")).toBe('スルードの力');
    expect(runeLabel('serles-triumph')).toBe('セールの凱旋');
    expect(runePoolJa('destruction')).toBe('デストラクション');
  });

  it('shows a rune-pool modifier in Japanese, found by its English text since its id differs per base', () => {
    installGameTerms(WITH_RUNES);
    expect(modTextJa(RUNE_MOD, '#% reduced Duration of Ailments on You')).toBe('プレイヤーに対する状態異常の持続時間が#%減少する');
    const data = loadShippedPatch('data/patches/0.5.0');
    const listed = listMods(data, 'Body_Armours_dex', ['medveds-tending']);
    const m = [...listed.prefixes, ...listed.suffixes].find((x) => x.id === RUNE_MOD)!;
    expect(modLabel(m)).toBe('プレイヤーに対する状態異常の持続時間が#%減少する');
  });

  it('covers every rune-pool modifier the app can list', () => {
    const data = loadShippedPatch('data/patches/0.5.0');
    const texts = new Set([...data.mods.values()].filter((m) => m.id.includes('/Rune_')).map((m) => m.text ?? m.id));
    expect([...texts].filter((x) => RUNES.modText[x] === undefined)).toEqual([]);
  });

  it('keeps the rune English without the supplement', () => {
    installGameTerms(TABLES);
    expect(runeLabel('serles-triumph')).toBe('Serle’s Triumph');
  });
});
