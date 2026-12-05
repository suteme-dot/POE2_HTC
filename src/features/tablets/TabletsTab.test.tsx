import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { loadShippedPatch } from '../../../packages/engine/src/loadPatch.ts';
import { indexPrices } from '../../../packages/optimizer/src/cost.ts';
import type { EngineMarkovResult } from '../../lib/engineTypes';
import TabletsTab from './TabletsTab';
import { formatIn } from '../../lib/currency';

const data = loadShippedPatch('data/patches/0.5.0');
const prices = indexPrices(JSON.parse(readFileSync('data/patches/0.5.0/prices.json', 'utf8')));
// The trade search is pointed at the league the sheet priced, so it is spelled from the sheet: a
// literal league name here failed this file on every sheet from before the 2026-09-05 rollover, and would
// fail the price bot on the next one.
const LEAGUE_PATH = `/trade2/search/poe2/${encodeURIComponent(prices.meta!.league!)}`;

// The tab loads the engine over the network and solves in a Worker; jsdom has neither. The DATA is real
// — the picker's odds, families and names all come from the shipped files — and only the two edges are
// stubbed.
vi.mock('../../lib/engine', async () => ({
  ...(await vi.importActual<typeof import('../../lib/engine')>('../../lib/engine')),
  loadEngine: vi.fn(),
}));
vi.mock('../../lib/engineClient', async () => ({
  ...(await vi.importActual<typeof import('../../lib/engineClient')>('../../lib/engineClient')),
  prewarm: vi.fn(),
  solve: vi.fn(),
}));
vi.mock('../../lib/tablets', async () => ({
  ...(await vi.importActual<typeof import('../../lib/tablets')>('../../lib/tablets')),
  watchList: vi.fn(),
}));
const { loadEngine } = await import('../../lib/engine');
const { solve } = await import('../../lib/engineClient');
const { watchList } = await import('../../lib/tablets');

const markov = (over: Partial<EngineMarkovResult> = {}): EngineMarkovResult => ({
  applicable: true, feasible: true, expectedCost: 1587.3, converged: true, bound: 'exact',
  assumedOdds: false, nodes: [], edges: [], ...over,
});
const solved = (res: EngineMarkovResult = markov()) => {
  vi.mocked(solve).mockReturnValue({
    promise: Promise.resolve({ kind: 'lab' as const, result: { frontier: [], plansEvaluated: 0, assumedOdds: false }, alts: null, markov: res }),
    cancel: vi.fn(),
  });
};

beforeEach(() => {
  localStorage.clear();
  // These cases read their figures in exalts, the solver's own unit; the chaos default has its own below.
  localStorage.setItem('poe2htc.tablets.unit', 'exalt');
  vi.mocked(loadEngine).mockResolvedValue({ data, prices });
  vi.mocked(watchList).mockReturnValue([]);
  solved();
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

/** Render the tab and wait for the shipped data to arrive. */
async function open() {
  const user = userEvent.setup();
  render(<TabletsTab />);
  await screen.findByRole('button', { name: 'Ritual Tablet' });
  return user;
}

describe('the Tablets tab — picking what you want', () => {
  it('offers the three tablets, and lists what the chosen one rolls, with the odds', async () => {
    await open();
    for (const name of ['Ritual Tablet', 'Overseer Tablet', 'Temple Tablet']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    // Bountiful is weight 1000 of a 7,150 prefix pool — about one roll in seven.
    const gold = screen.getByText(/increased Gold found in Map/);
    expect(gold.parentElement?.textContent).toMatch(/7 回に1回 こちら側でロールされる/);
  });

  it('warns that a modifier read from few sightings is a rough estimate', async () => {
    await open();
    // 54 sightings across the three sheets — the one weight the data moved off Morce Faster's ladder.
    const undertaking = screen.getByText(/additional random Modifiers/);
    expect(undertaking.parentElement?.textContent).toMatch(/確認済み 54 回/);
  });

  it('rules out the same family on the other side, and says why', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /Map contains an additional Essence を追加/ }));
    const essenceChance = screen.getByRole('button', { name: /increased chance to contain Essences を追加/ });
    expect(essenceChance).toBeDisabled();
    expect(essenceChance.textContent).toMatch(/one of these at a time/); // on the row itself
  });

  it('stops at two a side', async () => {
    const user = await open();
    const prefixes = ['increased Gold found in Map', 'increased Experience gain in Map'];
    for (const text of prefixes) await user.click(screen.getByRole('button', { name: new RegExp(`${text} を追加`) }));
    const third = screen.getByRole('button', { name: /increased Pack Size in Map を追加/ });
    expect(third).toBeDisabled();
    expect(third.textContent).toMatch(/this side is full/);
    // The two picked stay clickable, so one can come off.
    expect(screen.getByRole('button', { name: /Tablet から .*Gold found in Map を削除/ })).toBeEnabled();
    // …and a suffix is still free.
    expect(screen.getByRole('button', { name: /Waystones/ })).toBeEnabled();
  });

  it('highlights what you picked where it is, and a second click takes it off', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    // Still in the list, in the same place — now pressed, and naming what the next click does.
    const row = screen.getByRole('button', { name: /Tablet から .*increased Gold found in Map を削除/ });
    expect(row).toHaveAttribute('aria-pressed', 'true');
    expect(row).toBeEnabled();
    // …and summed up at the top.
    expect(screen.getByRole('button', { name: /^#% increased Gold found in Map を削除$/ })).toBeInTheDocument();
    await user.click(row);
    expect(screen.getByRole('button', { name: /increased Gold found in Map を追加/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /いくらかかりますか/ })).toBeDisabled();
  });

  it('takes a pick off from the summary too', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /^#% increased Gold found in Map を削除$/ }));
    expect(screen.getByRole('button', { name: /increased Gold found in Map を追加/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/下の Mod をクリックして追加/)).toBeInTheDocument();
  });

  it('narrows both lists to what you type', async () => {
    const user = await open();
    await user.type(screen.getByRole('textbox', { name: /Tablet の Mod を検索/ }), 'waystones');
    const adds = screen.getAllByRole('button', { name: /を追加/ }).map((b) => b.getAttribute('aria-label'));
    expect(adds).toEqual([expect.stringMatching(/Quantity of Waystones found in Map/)]);
    expect(screen.getByText('一致なし')).toBeInTheDocument(); // the prefix side has none
  });
});

describe('the Tablets tab — what it costs and what it sells for', () => {
  const pick = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /いくらかかりますか/ }));
  };

  it('solves the chosen tablet from a plain one, at the price you say a plain one costs', async () => {
    const user = await open();
    await pick(user);
    await waitFor(() => expect(solve).toHaveBeenCalled());
    expect(vi.mocked(solve).mock.calls[0]![0]).toMatchObject({
      kind: 'lab',
      from: { baseId: 'Tablets_ritual', level: 100 },
      targets: [{ modId: 'Tablets/MapDroppedGoldIncrease' }],
      baseCost: 1,
      // Always run with four modifiers: the three slots not picked take anything, and are filled at the end.
      spare: { prefixes: 1, suffixes: 2 },
      fillOnFinish: true,
      // Solved the sure way, which a tablet's small lattice affords.
      smallLattice: true,
      // The app's Search effort: at the default the rarest pairs solve exactly instead of stopping at a bound.
      effort: { solver: 'policy' },
      watch: [],
      // Never an Annul on a tablet — whatever else the player has ruled out.
      excluded: ['annul'],
    });
    // The plain tablet you start from (1 ex) plus rolling it (1,587.3) — the number once, with its unit
    // once (it once read "1,587 ex ex").
    expect((await screen.findByText(/クラフトのコストは/)).textContent).toMatch(/1,588 ex 平均で/);
  });

  it('takes a plain tablet’s price in the orb it is listed in', async () => {
    const user = await open();
    const box = screen.getByRole('textbox', { name: 'A plain tablet costs' });
    await user.clear(box);
    await user.type(box, '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'A plain tablet costs：単位' }), 'div');
    await pick(user);
    await waitFor(() => expect(solve).toHaveBeenCalled());
    // Two Divine Orbs, in the exalts every cost is solved in.
    expect(vi.mocked(solve).mock.calls[0]![0]).toMatchObject({ baseCost: 2 * prices.currency['divine']! });
  });

  it('takes a tablet’s price in Chaos or Divine Orbs, keeps it in exalts, and reads it back as typed', async () => {
    const user = await open();
    await pick(user);
    const field = await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ });
    await user.type(field, '3');
    await user.selectOptions(screen.getByRole('combobox', { name: /Price of a Ritual Tablet.*：単位/ }), 'chaos');
    const stored = Object.values(JSON.parse(localStorage.getItem('poe2htc.tabletPrices')!) as Record<string, { ex: number; unit?: string }>);
    expect(stored).toEqual([expect.objectContaining({ ex: 3 * prices.currency['chaos']!, unit: 'chaos' })]);
    // Solved again later: the box opens on 3 chaos, not on its exalt figure.
    cleanup();
    const again = await open();
    await pick(again);
    expect(await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ })).toHaveValue('3');
    expect(screen.getByRole('combobox', { name: /Price of a Ritual Tablet.*：単位/ })).toHaveValue('chaos');
  });

  it('shows its numbers in chaos unless you pick another unit, and remembers the pick', async () => {
    localStorage.removeItem('poe2htc.tablets.unit');
    const user = await open();
    await pick(user);
    // 1 chaos for the plain tablet plus 1,587.3 ex of rolling, in chaos — written by the app's own
    // formatter, which drops a trailing zero: `toFixed(1)` here expected "25.0 chaos" on the 2026-11-10
    // sheet, where the app rightly shows "25 chaos".
    const chaos = prices.currency['chaos']!;
    const inChaos = formatIn({ key: 'chaos', label: 'chaos', perExalt: chaos }, 1 * chaos + 1587.3);
    expect((await screen.findByText(/クラフトのコストは/)).textContent).toContain(inChaos);
    expect(vi.mocked(solve).mock.calls[0]![0]).toMatchObject({ baseCost: chaos }); // the box starts in chaos too
    await user.click(screen.getByRole('button', { name: 'div' }));
    expect(screen.getByText(/クラフトのコストは/).textContent).toMatch(/[\d.]+ div 平均で/);
    expect(localStorage.getItem('poe2htc.tablets.unit')).toBe('divine');
  });

  it('plans from a Magic tablet holding one prefix, at its own price, bought again on every start over', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Magic · prefix1つ' }));
    const box = screen.getByRole('textbox', { name: 'A Magic tablet with one prefix costs' });
    await user.clear(box);
    await user.type(box, '3');
    // Its trade search: Magic, holding only a prefix — at most one empty suffix, as the site answers it.
    const q = (JSON.parse(new URL(screen.getByRole('link', { name: 'trade で探す' }).getAttribute('href')!).searchParams.get('q')!) as {
      query: { filters: unknown; stats: { filters: { id: string; value: unknown }[] }[] };
    }).query;
    expect(q.filters).toEqual({ type_filters: { filters: { rarity: { option: 'magic' } } } });
    expect(q.stats[0]!.filters[1]).toEqual({ id: 'pseudo.pseudo_number_of_empty_suffix_mods', value: { max: 1 }, disabled: false });
    await pick(user);
    await waitFor(() => expect(solve).toHaveBeenCalled());
    const req = vi.mocked(solve).mock.calls[0]![0] as unknown as { from: { item: { rarity: string; prefixes: { modId: string }[]; suffixes: unknown[] } }; baseCost: number; rebuyable: boolean };
    expect(req.from.item.rarity).toBe('magic');
    expect(req.from.item.prefixes).toHaveLength(1);
    expect(req.from.item.prefixes[0]!.modId).not.toBe('Tablets/MapDroppedGoldIncrease'); // never the modifier asked for
    expect(req.from.item.suffixes).toEqual([]);
    expect(req.baseCost).toBe(3);
    expect(req.rebuyable).toBe(true);
    expect((await screen.findByText(/クラフトのコストは/)).textContent).toMatch(/Magic tablet with one prefix/);
    // Switching back keeps the plain tablet's own price.
    await user.click(screen.getByRole('button', { name: 'Plain tablet' }));
    expect(screen.getByRole('textbox', { name: 'A plain tablet costs' })).toHaveValue('1');
  });

  it('searches the trade site for a plain tablet of the kind picked, to price the box beside it', async () => {
    const user = await open();
    const plainOf = (): Record<string, unknown> => {
      const url = new URL(screen.getByRole('link', { name: 'trade で無加工のものを探す' }).getAttribute('href')!);
      expect(url.pathname).toBe(LEAGUE_PATH);
      return (JSON.parse(url.searchParams.get('q')!) as { query: Record<string, unknown> }).query;
    };
    expect(plainOf()).toMatchObject({
      type: 'Ritual Tablet', status: { option: 'securable' },
      filters: { type_filters: { filters: { rarity: { option: 'normal' } } } },
    });
    await user.click(screen.getByRole('button', { name: 'Temple Tablet' }));
    expect(plainOf()['type']).toBe('Temple Tablet');
  });

  it('opens the trade site for the tablet it just costed, in the league the prices are from', async () => {
    const user = await open();
    await pick(user);
    const link = await screen.findByRole('link', { name: /トレードで検索/ });
    const url = new URL(link.getAttribute('href')!);
    expect(url.origin + url.pathname).toBe(`https://www.pathofexile.com${LEAGUE_PATH}`);
    expect(decodeURIComponent(url.search)).toContain('"type":"Ritual Tablet"');
  });

  it('compares the price you type against the craft, and remembers it', async () => {
    const user = await open();
    await pick(user);
    const field = await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ });
    await user.type(field, '2000');
    await user.tab();
    expect(await screen.findByText(/tablet あたりの利益: 平均約 412 ex/)).toBeInTheDocument();
    expect(localStorage.getItem('poe2htc.tabletPrices')).toContain('2000');
  });

  it('says how risky a craft is, not only what it costs on average', async () => {
    // The p-th percentile of rolling it is 10p ex; the 1-ex plain tablet is added to every craft.
    const costPercentiles = Array.from({ length: 101 }, (_, p) => p * 10);
    solved(markov({ replay: { runs: 1_000, seen: [], meanCost: 500, stdErr: 5, costPercentiles, spendByMove: [], movesPerCraft: {} } }));
    const user = await open();
    await pick(user);
    expect(await screen.findByText(/クラフトの半数のコストは次を下回ります/)).toHaveTextContent(
      'クラフトの半数のコストは次を下回ります 501 ex; 10回に1回は次を超えるコストがかかります: 901 ex (1,000 回のクラフトをシミュレーション).');
    await user.type(await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ }), '501');
    await user.tab();
    // 501 ex covers the crafts up to the 50th percentile.
    expect(await screen.findByText(/売却額までなら使って構いません/)).toHaveTextContent('そうすれば完了します 50% の確率です。');
    expect(screen.getByText(/tablet あたりの損失/)).toHaveTextContent('購入したほうが安く済みます');
  });

  it('plans a run once the tablet has a price: how many to craft, what it makes, what to have on hand', async () => {
    // Each craft costs 1–1,001 ex (the plain tablet included), 501 on average, and sells for 800: one
    // craft is ahead ~80% of the time, so the run it recommends is longer than one.
    const costPercentiles = Array.from({ length: 101 }, (_, p) => p * 10);
    solved(markov({ replay: { runs: 1_000, seen: [], meanCost: 500, stdErr: 5, costPercentiles, spendByMove: [], movesPerCraft: {} } }));
    const user = await open();
    await pick(user);
    await user.type(await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ }), '800');
    await user.tab();
    const headline = await screen.findByText(/収支はプラスになります/);
    const n = Number(/([\d,]+) tablets/.exec(headline.textContent)![1]!.replace(/,/g, ''));
    expect(n).toBeGreaterThan(1);
    expect(headline.textContent).toContain(`${Math.round(n * 299).toLocaleString('en')} ex`);
    expect(headline.textContent).toContain('この一連の試行全体で');
    // 1, 10 and 100 beside it, the best row marked.
    const rows = screen.getAllByRole('row').slice(1).map((r) => r.textContent);
    expect(rows.some((t) => t.startsWith(`${n}最良`))).toBe(true);
    expect(rows.some((t) => t.startsWith('100'))).toBe(true);
  });

  it('opens to the arithmetic behind the verdict: every orb and tablet, what it sells, the difference', async () => {
    const costPercentiles = Array.from({ length: 101 }, (_, p) => p * 10);
    // 5 plain tablets and 20 Transmutations and Regals a craft, for 500 ex of rolling on average.
    solved(markov({ replay: { runs: 1_000, seen: [], meanCost: 500, stdErr: 5, costPercentiles, spendByMove: [], movesPerCraft: { restart: 4, transmute: 20, regal: 20 } } }));
    const user = await open();
    await pick(user);
    await user.type(await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ }), '800');
    await user.tab();
    await user.click(await screen.findByText('これはどのように計算されますか？'));
    const panel = screen.getByText('これはどのように計算されますか？').closest('details')!;
    expect(panel.open).toBe(true);
    const text = panel.textContent;
    expect(text).toMatch(/plain tablets5/);          // the first one and four more
    expect(text).toMatch(/Transmutations20/);
    expect(text).toMatch(/1800 ex/);
    // Nothing sold on the way, so the verdict uses the solver's exact 1 + 1,587.3 = 1,588 ex.
    expect(text).toContain('800 ex − 1,588 ex = −788 ex');
    expect(text).toMatch(/1,000 回のクラフトで平均支出の誤差を次の範囲に絞り込めます：±9\.8 ex/);
  });

  it('says the dearest plain tablet it still pays at, and the cheapest it can sell for', async () => {
    const costPercentiles = Array.from({ length: 101 }, (_, p) => p * 10);
    // 5 plain tablets a craft at 1 ex, and 496 ex of orbs: against 800 back, (800 − 496) / 5 = 60.8.
    solved(markov({ replay: { runs: 1_000, seen: [], meanCost: 500, stdErr: 5, costPercentiles, spendByMove: [], movesPerCraft: { restart: 4, transmute: 20, regal: 20 } } }));
    const user = await open();
    await pick(user);
    await user.type(await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ }), '800');
    await user.tab();
    expect(await screen.findByText(/採算が取れます/)).toHaveTextContent('plain tablet コスト 60.8 ex 以下 — 入力内容： 1 ex');
    // Nothing sold on the way: it needs to sell for the solver's 1,588 ex.
    expect(screen.getByText(/または、売値が次の間は/)).toHaveTextContent('1,588 ex 以上 — 入力内容： 800 ex');
  });

  it('tips the two Magic tablets to buy instead of a plain one, each with its worth and its search', async () => {
    // From a plain tablet at 1 ex the craft costs 1,587.3; from a Magic one holding a prefix 1,587.0 —
    // worth 1.3 ex — and from one holding a suffix 1,588 — worth 0.3 ex, shown too: buy it under that.
    const routes = { keys: ['0:0:1:0:0:1', '0:0:0:1:0:1'], value: Float64Array.from([1587.0, 1588]) };
    solved(markov({ routes: routes as never }));
    const user = await open();
    await pick(user);
    const tip = (await screen.findByText(/代わりに Magic のものを購入/)).parentElement!;
    expect(tip.textContent).toMatch(/one prefix, no suffix/);
    expect(tip.textContent).toMatch(/通常のものより高コスト/);
    expect(tip.textContent).toMatch(/one suffix, no prefix/);
    expect(tip.textContent).toMatch(/通常のものより低コスト/);
    const link = within(tip).getByRole('link', { name: 'Magic · one prefix, no suffix をトレードで検索' });
    const q = (JSON.parse(new URL(link.getAttribute('href')!).searchParams.get('q')!) as {
      query: { type: string; filters: unknown; stats: { filters: { id: string; value?: unknown }[] }[] };
    }).query;
    expect(q.type).toBe('Ritual Tablet');
    expect(q.filters).toEqual({ type_filters: { filters: { rarity: { option: 'magic' } } } });
    expect(q.stats[0]!.filters.map((f) => [f.id, f.value])).toEqual([
      ['pseudo.pseudo_number_of_uses_remaining', { min: 10 }],
      ['pseudo.pseudo_number_of_empty_suffix_mods', { max: 1 }],
    ]);
  });

  it('says what to do with every tablet a roll can leave you holding — the ones that went wrong too', async () => {
    // Real run, 2026-09-23: 10 plain tablets, half Magic with a prefix, half with a suffix; Regal'd, one came
    // out Rare with two junk suffixes, four with a prefix and a suffix. The plan has a move for each.
    const node = (key: string, rarity: 'normal' | 'magic' | 'rare', jp: number, js: number, action: string, expectedCost: number, isStart = false) =>
      ({ key, present: [], blocked: [], junkPrefixes: jp, junkSuffixes: js, rarity, isStart, isGoal: false, depth: 1, expectedCost, visitRate: 1, action });
    solved(markov({
      nodes: [
        node('w', 'normal', 0, 0, 'Transmute', 1587, true),
        node('mp', 'magic', 1, 0, 'Regal', 1586), node('ms', 'magic', 0, 1, 'Regal', 1600),
        node('r11', 'rare', 1, 1, 'Exalt', 1600), node('r02', 'rare', 0, 2, 'Start over with a new base', 1610),
      ],
    }));
    const user = await open();
    await pick(user);
    const table = (await screen.findByText('各 Tablet の扱い')).closest('details')!;
    const rows = within(table).getAllByRole('row').slice(1).map((r) => r.textContent);
    expect(rows).toEqual([
      'A plain tabletTransmute1,587 ex',
      'Magic · one サフィックス（いずれも不要）Regal1,600 ex',
      'Magic · one プレフィックス（いずれも不要）Regal1,586 ex',
      'Rare · one プレフィックス + one サフィックス（いずれも不要）Exalt1,600 ex',
      'Rare · two サフィックス（いずれも不要）停止 — 実行するか売却して、新しい plain tablet を始めます—',
    ]);
  });

  it('lets you hide a set from the list, add one of your own, and recounts the craft each time', async () => {
    const real = await vi.importActual<typeof import('../../lib/tablets')>('../../lib/tablets');
    vi.mocked(watchList).mockImplementation(real.watchList);
    const user = await open();
    await pick(user);
    const watched = (call: number) => (vi.mocked(solve).mock.calls[call]![0] as unknown as { watch: { id: string }[][] }).watch;
    await waitFor(() => expect(solve).toHaveBeenCalledTimes(1));
    expect(watched(0).some((set) => set[0]!.id === 'Tablets/RitualOmenChance')).toBe(true);

    await user.click(await screen.findByRole('button', { name: /^非表示 Ritual Favours in Map have #% increased chance to be Omens$/ }));
    await waitFor(() => expect(solve).toHaveBeenCalledTimes(2));
    expect(watched(1).some((set) => set[0]!.id === 'Tablets/RitualOmenChance')).toBe(false);
    expect(await screen.findByRole('button', { name: /1 非表示中 — 表示する それ 再度/ })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'A modifier to watch for' }), 'Tablets/MapPackSizeIncrease');
    await user.click(screen.getByRole('button', { name: 'リストに追加' }));
    await waitFor(() => expect(solve).toHaveBeenCalledTimes(3));
    expect(watched(2)[0]).toEqual([{ id: 'Tablets/MapPackSizeIncrease' }]);
    expect(await screen.findByText('Yours')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /削除 #% increased Pack Size in Map/ })).toBeInTheDocument();
    // Kept for next time.
    expect(JSON.parse(localStorage.getItem('poe2htc.tablets.watch')!)).toMatchObject({
      mine: { Tablets_ritual: [[{ id: 'Tablets/MapPackSizeIncrease' }]] },
      hidden: ['Tablets_ritual|Tablets/RitualOmenChance'],
    });
  });

  it('says no run makes a loss pay', async () => {
    const costPercentiles = Array.from({ length: 101 }, (_, p) => p * 10);
    solved(markov({ replay: { runs: 1_000, seen: [], meanCost: 500, stdErr: 5, costPercentiles, spendByMove: [], movesPerCraft: {} } }));
    const user = await open();
    await pick(user);
    await user.type(await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ }), '300');
    await user.tab();
    expect(await screen.findByText(/何回クラフトしても利益にはなりません/)).toHaveTextContent('1回あたり約 201 ex 平均で');
  });

  it('recounts the craft when you price what can land, selling it whenever that pays', async () => {
    vi.mocked(watchList).mockReturnValue([{ mods: [{ id: 'Tablets/MapAdditionalModifier' }], tier: 'veryGood' }]);
    const replay = { runs: 1_000, seen: [0.4], meanCost: 1600, stdErr: 20, costPercentiles: [], spendByMove: [], movesPerCraft: {} };
    const answer = (m: EngineMarkovResult) => ({
      promise: Promise.resolve({ kind: 'lab' as const, result: { frontier: [], plansEvaluated: 0, assumedOdds: false }, alts: null, markov: m }),
      cancel: vi.fn(),
    });
    vi.mocked(solve)
      .mockReturnValueOnce(answer(markov({ replay })))
      // Recounted with the price: half a craft's worth of those tablets sold at 1,000.
      .mockReturnValueOnce(answer(markov({ replay: { ...replay, sales: { revenue: 500, perEntry: [0.5] } } })));
    const user = await open();
    await pick(user);
    expect(vi.mocked(solve).mock.calls[0]![0]).toMatchObject({ sell: [0] });
    expect((await screen.findAllByText(/売値を入力すると/)).length).toBeGreaterThan(0);

    const row = (await screen.findByText(/additional random Modifiers/, { selector: 'li > span' })).closest('li')!;
    await user.type(within(row).getByRole('textbox'), '1000');
    await user.tab();
    // The same craft, solved again with that price sent along.
    await waitFor(() => expect(solve).toHaveBeenCalledTimes(2));
    expect(vi.mocked(solve).mock.calls[1]![0]).toMatchObject({
      targets: [{ modId: 'Tablets/MapDroppedGoldIncrease' }], sell: [1000], baseCost: 1,
    });
    const box = (await screen.findByText('途中で得られたアイテムを売却')).parentElement!;
    // 1 (plain tablet) + 1,600 spent − 500 sold.
    expect(box.textContent).toMatch(/概要 500 ex クラフト。.*約 1,101 ex/);
    expect(screen.getByText(/クラフトの50%で1つ売れます/)).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /Price of a Ritual Tablet with .*Gold/ }), '2000');
    await user.tab();
    expect(await screen.findByText(/tablet あたりの利益: 平均約 899 ex/)).toHaveTextContent('途中で売却するものも含めて');
    expect(solve).toHaveBeenCalledTimes(2); // the tablet's own price recounts nothing
  });

  it('says why the plan goes the way it does, from what it actually plays', async () => {
    solved(markov({ replay: { runs: 1_000, seen: [], meanCost: 500, stdErr: 5, costPercentiles: [],
      spendByMove: [], movesPerCraft: { restart: 71, transmute: 72, augment: 3.2, regal: 1, exalt: 2 } } }));
    const user = await open();
    await pick(user);
    const box = (await screen.findByText('このプランの理由')).parentElement!.parentElement!;
    expect(box.textContent).toMatch(/未使用の Tablet/); // the strategy, as a badge
    // Restarts and no Chaos: a fresh tablet each miss, set against the Chaos Orb it beat.
    expect(box.textContent).toMatch(/starts a fresh tablet whenever a roll misses.*Chaos Orbs: each costs \d.*a new plain tablet costs 1 ex/);
    // One chip per currency, most used first.
    expect([...box.querySelectorAll('strong')].map((c) => c.parentElement!.textContent)).toEqual(
      ['72 plain tablets', '72 Transmutations', '3.2 Augmentations', '2 Exalted Orbs', '1 Regal Orb']);
    expect(box.textContent).toMatch(/Annulment Orb がありません/);
  });

  it('never carries a price typed for one tablet into the next one’s box', async () => {
    const user = await open();
    await pick(user);
    await user.type(await screen.findByRole('textbox', { name: /Price of a Ritual Tablet/ }), '2000');
    await user.tab();

    await user.click(screen.getByRole('button', { name: /increased Experience gain in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /いくらかかりますか/ }));
    const next = await screen.findByRole('textbox', { name: /Gold found in Map, .*Experience gain in Map/ });
    // Left holding "2000", leaving the box would have saved it as this tablet's price too.
    expect(next).toHaveValue('');
    await user.click(next);
    await user.tab();
    expect(Object.keys(JSON.parse(localStorage.getItem('poe2htc.tabletPrices')!))).toHaveLength(1);
  });

  it('stops a solve still running when you switch tablet', async () => {
    const cancel = vi.fn();
    vi.mocked(solve).mockReturnValue({ promise: new Promise<never>(() => {}), cancel });
    const user = await open();
    await pick(user);
    await user.click(screen.getByRole('button', { name: 'Overseer Tablet' }));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('says a craft it cannot reach, rather than a number', async () => {
    solved(markov({ feasible: false, expectedCost: Infinity, reason: 'no policy reaches the target' }));
    const user = await open();
    await pick(user);
    expect(await screen.findByText(/no policy reaches the target/)).toBeInTheDocument();
  });
});

describe('the Tablets tab — what else you might roll', () => {
  it('lists a valuable modifier, how often it turns up, and its own trade search', async () => {
    vi.mocked(watchList).mockReturnValue([{ mods: [{ id: 'Tablets/MapAdditionalModifier' }], tier: 'jackpot', note: 'sells on its own' }]);
    solved(markov({ replay: { runs: 4_000, seen: [0.23], meanCost: 1600, stdErr: 20, costPercentiles: [], spendByMove: [], movesPerCraft: {} } }));
    const user = await open();
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /いくらかかりますか/ }));

    const row = (await screen.findByText(/additional random Modifiers/, { selector: 'li > span' })).closest('li')!;
    expect(row.textContent).toMatch(/クラフトの23%で出ます/);
    // Weight 41 of the Ritual suffix pool's 7,491.
    expect(row.textContent).toMatch(/183 回に1回 そちら側でロールされる/);
    expect(within(row).getByRole('link', { name: /トレードで検索/ })).toBeInTheDocument();
    expect(screen.getByText(/4,000/)).toBeInTheDocument();
    // The tier is the claim; a remembered price would be stale within days, so none is shown.
    // (Outside the price box's unit menu, whose options are the units a price can be typed in.)
    expect(row.textContent.replace(within(row).getByRole('combobox').textContent, '')).not.toMatch(/div|chaos|checked/);
    // It asked the solver for exactly the modifiers it lists.
    expect(vi.mocked(solve).mock.calls[0]![0]).toMatchObject({ watch: [[{ id: 'Tablets/MapAdditionalModifier' }]] });
  });

  it('names the value a row was priced at, searches for exactly that roll, and gives no per-roll odds', async () => {
    vi.mocked(watchList).mockReturnValue([{ mods: [{ id: 'Tablets/RitualAdditionalReroll', min: 3, max: 3 }], tier: 'superJackpot' }]);
    solved(markov({ replay: { runs: 100, seen: [0.02], meanCost: 1600, stdErr: 20, costPercentiles: [], spendByMove: [], movesPerCraft: {} } }));
    const user = await open();
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /いくらかかりますか/ }));
    const row = (await screen.findByText(/rerolling Favours 3 additional times/, { selector: 'li > span' })).closest('li')!;
    // "1 in 150 rolls" is the odds of the modifier, not of rolling a 3 on it.
    expect(row.textContent).not.toMatch(/そちら側でロールされる/);
    const q = decodeURIComponent(new URL(within(row).getByRole('link').getAttribute('href')!).search);
    expect(q).toContain('"value":{"min":3,"max":3}');
    expect(vi.mocked(solve).mock.calls[0]![0]).toMatchObject({ watch: [[{ id: 'Tablets/RitualAdditionalReroll', min: 3, max: 3 }]] });
  });

  it('shows each tier apart, each row with its own odds and its own search', async () => {
    // Interleaved on purpose: the replay's odds follow the list the solver was given, not the tiers.
    vi.mocked(watchList).mockReturnValue([
      { mods: [{ id: 'Tablets/MapAdditionalModifier' }], tier: 'jackpot' },
      { mods: [{ id: 'Tablets/MapDroppedItemRarityIncrease' }], tier: 'good' },
      { mods: [{ id: 'Tablets/MapAdditionalUniqueMonsterModifier' }], tier: 'jackpot' },
    ]);
    solved(markov({ replay: { runs: 1_000, seen: [0.04, 0.61, 0.07], meanCost: 1600, stdErr: 20, costPercentiles: [], spendByMove: [], movesPerCraft: {} } }));
    const user = await open();
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /いくらかかりますか/ }));

    const tier = (title: string): string[] =>
      within(screen.getByText(title).closest('section')!).getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(await screen.findByText('Jackpot')).toBeInTheDocument();
    expect(tier('Jackpot')).toEqual([
      expect.stringMatching(/additional random Modifiers.*クラフトの4%で出ます/),
      expect.stringMatching(/Unique Monsters.*クラフトの7%で出ます/),
    ]);
    expect(tier('Good')).toEqual([
      expect.stringMatching(/Rarity of Items found in Map.*クラフトの61%で出ます/),
    ]);
    // Every entry is a specific set, so every row gets a search and a box for today's price.
    const good = within(screen.getByText('Good').closest('section')!).getByRole('listitem');
    expect(within(good).getByRole('link', { name: /トレードで検索/ })).toBeInTheDocument();
    expect(within(good).getByRole('textbox')).toBeInTheDocument();
    // Tiers with nothing in them show no heading.
    expect(screen.queryByText('Super jackpot')).toBeNull();
  });

  it('says when a price beats the tablet the player asked for', async () => {
    vi.mocked(watchList).mockReturnValue([{ mods: [{ id: 'Tablets/MapAdditionalModifier' }], tier: 'jackpot' }]);
    solved(markov({ replay: { runs: 100, seen: [0.1], meanCost: 1600, stdErr: 20, costPercentiles: [], spendByMove: [], movesPerCraft: {} } }));
    const user = await open();
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /いくらかかりますか/ }));
    const row = (await screen.findByText(/additional random Modifiers/, { selector: 'li > span' })).closest('li')!;
    await user.type(within(row).getByRole('textbox'), '5000');
    await user.tab();
    expect(await screen.findByText(/指定した Tablet より価値が高い/)).toBeInTheDocument();
  });

  it('says why there are no odds when the replay declined the route', async () => {
    vi.mocked(watchList).mockReturnValue([{ mods: [{ id: 'Tablets/MapAdditionalModifier' }], tier: 'jackpot' }]);
    solved(markov({ replayReason: 'the route plays a desecrate move the replay does not model' }));
    const user = await open();
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /いくらかかりますか/ }));
    // Said once, under the cost; the row itself says only that it was not played out.
    expect(await screen.findByText(/未シミュレーション:/)).toBeInTheDocument();
    expect(screen.getByText(/成功率は未シミュレーションです/)).toBeInTheDocument();
  });

  it('says why there are no odds when the cost is only a bound', async () => {
    // Asking for two jackpots at once is the craft that stops short: "≤ 49,282 ex", and no settled plan.
    vi.mocked(watchList).mockReturnValue([{ mods: [{ id: 'Tablets/MapAdditionalModifier' }], tier: 'jackpot' }]);
    solved(markov({ bound: 'upper', converged: false }));
    const user = await open();
    await user.click(screen.getByRole('button', { name: /increased Gold found in Map を追加/ }));
    await user.click(screen.getByRole('button', { name: /いくらかかりますか/ }));
    expect(await screen.findByText(/限界値でしかない間は、成功率は出せません/)).toBeInTheDocument();
    expect(screen.getByText(/クラフトのコストは/).textContent).toMatch(/≤ 1,588 ex/);
  });

  it('credits the rolling data the odds come from', async () => {
    await open();
    expect(screen.getByText(/Morce Faster/)).toBeInTheDocument();
  });
});
