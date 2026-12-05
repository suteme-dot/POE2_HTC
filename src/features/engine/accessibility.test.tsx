import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EngineMod, EngineResult } from '../../lib/engine';
import { SearchEffort } from './SearchEffort';

// Testing Library resolves `getByRole(role, { name })` through the real accessibility tree, so
// querying a control BY ITS ACCESSIBLE NAME is the accessibility assertion — no axe dependency
// needed to prove the tree is right. (What a screen reader then *says* is a separate question; this
// pins the semantics it reads from.)
//
// The controls under test carry the app's crafting semantics — fracture, pin, remove, add — and every
// one of them used to announce as an emoji, because emoji text content outranks `title` when a name
// is computed.

const tier = (display: number) => ({ display, name: `t${display}`, ilvl: 1, label: `T${display}`, range: '10–20', values: ['10–20'] });
const mod = (
  id: string, text: string, type: 'prefix' | 'suffix', source: EngineMod['source'], family: string, tiers = 3,
): EngineMod => ({ id, text, type, family, source, tiers: Array.from({ length: tiers }, (_, i) => tier(i + 1)) });

const NP = mod('np', 'Normal Prefix', 'prefix', 'normal', 'FamA');
const NP2 = mod('np2', 'Sibling Prefix', 'prefix', 'normal', 'FamA'); // same family as NP
const NS = mod('ns', 'Normal Suffix', 'suffix', 'normal', 'FamS');

const okFrontier: EngineResult = {
  frontier: [{ probability: 0.5, expected: 2, perAttempt: 1, expectedAttempts: 2, steps: [] }],
  plansEvaluated: 1, assumedOdds: false,
};

const mocks = vi.hoisted(() => ({ optimize: vi.fn(), optimizeItem: vi.fn() }));

vi.mock('../../lib/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/engine')>();
  return {
    ...actual,
    loadEngine: () => Promise.resolve({ data: { mods: new Map() } as never, prices: { currency: {}, omens: {} } as never }),
    listBases: () => [{ id: 'Wands', name: 'Wands', category: 'weapon' }],
    listMods: () => ({ prefixes: [NP, NP2], suffixes: [NS] }),
    listDesecrated: () => [],
    listPerfectEssences: () => [],
    currencyActions: () => [],
    optimize: mocks.optimize,
    optimizeItem: mocks.optimizeItem,
  };
});

import EngineLab from './EngineLab';

async function lab() {
  render(<EngineLab />);
  await screen.findByPlaceholderText(/ターゲットとして追加する Mod を検索/);
}
const addTarget = async (user: ReturnType<typeof userEvent.setup>, text: string) =>
  user.click(screen.getByRole('button', { name: new RegExp(`${text} を追加`, 'i') }));

describe('controls are named by what they do, not by their icon', () => {
  it('the target-row buttons have real names', async () => {
    const user = userEvent.setup();
    await lab();
    await addTarget(user, 'Normal Prefix');

    expect(screen.getByRole('button', { name: /ベースの Fractured: Normal Prefix/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /必須として固定: Normal Prefix/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ターゲットから Normal Prefix を削除/ })).toBeInTheDocument();
    // The emoji must not be the name — that is exactly what it used to announce as.
    expect(screen.queryByRole('button', { name: '🔓' })).toBeNull();
    expect(screen.queryByRole('button', { name: '📌' })).toBeNull();
    expect(screen.queryByRole('button', { name: '✕' })).toBeNull();
  });

  it('the tier select is named after its mod, since "T1" alone means nothing', async () => {
    const user = userEvent.setup();
    await lab();
    await addTarget(user, 'Normal Prefix');
    expect(screen.getByRole('combobox', { name: /Normal Prefixにつき Target tier/ })).toBeInTheDocument();
  });

  it('the search box has a name that survives typing, unlike a placeholder', async () => {
    await lab();
    expect(screen.getByRole('textbox', { name: /ターゲットとして追加する Mod を検索/ })).toBeInTheDocument();
  });
});

describe('toggles report their state', () => {
  // The card's chips — Starter first, then the build types — and the Starter panel's level box, named by
  // the words beside it.
  it('the crafts-to-try chips say which is shown, and the level box is named', async () => {
    const user = userEvent.setup();
    await lab();
    const chips = within(screen.getByRole('group', { name: '試すクラフト' }));
    expect(chips.getByRole('button', { name: 'Starter' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('spinbutton', { name: 'ベースのアイテムレベル（ilvl）' })).toBeInTheDocument();
    await user.click(chips.getByRole('button', { name: 'Caster' }));
    expect(chips.getByRole('button', { name: 'Starter' })).toHaveAttribute('aria-pressed', 'false');
    expect(chips.getByRole('button', { name: 'Caster' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('spinbutton', { name: 'ベースのアイテムレベル（ilvl）' })).toBeNull();
  });

  it('the tab switcher says which tab is current', async () => {
    const user = userEvent.setup();
    await lab();
    const plan = screen.getByRole('button', { name: /最初からプラン/ });
    const item = screen.getByRole('button', { name: /アイテムを持っている/ });
    expect(plan).toHaveAttribute('aria-pressed', 'true');
    expect(item).toHaveAttribute('aria-pressed', 'false');

    await user.click(item);
    expect(screen.getByRole('button', { name: /アイテムを持っている/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('the fracture toggle flips aria-pressed, not just its colour', async () => {
    const user = userEvent.setup();
    await lab();
    await addTarget(user, 'Normal Prefix');
    const lock = () => screen.getByRole('button', { name: /ベースの Fractured: Normal Prefix/i });
    expect(lock()).toHaveAttribute('aria-pressed', 'false');
    await user.click(lock());
    expect(lock()).toHaveAttribute('aria-pressed', 'true');
  });

  /**
   * The pin used to be rendered only while the budget box held text, on the reasoning that it means
   * nothing to the frontier. That made it unreachable in the order people actually build a craft —
   * pick the mods, decide what is non-negotiable, THEN price it — and worse, it stranded pins already
   * set: clearing the budget kept them in state while removing every way to see or undo them.
   *
   * No budget is typed anywhere in this test. That is the point of it.
   */
  it('the pin is a plain toggle, reachable before any budget exists', async () => {
    const user = userEvent.setup();
    await lab();
    await addTarget(user, 'Normal Prefix');
    const pin = () => screen.getByRole('button', { name: /必須として固定: Normal Prefix/ });
    expect(pin()).toHaveAttribute('aria-pressed', 'false');
    await user.click(pin());
    expect(pin()).toHaveAttribute('aria-pressed', 'true');
    // Dormant, not absent — the title has to admit a pin does nothing until a budget is set.
    expect(pin().getAttribute('title')).toMatch(/when you set a budget/i);
    // …and the trade-off is stated in visible text, not only in a tooltip touch users never see.
    expect(screen.getByText(/すべて固定すると/))
      .toBeInTheDocument();
    await user.click(pin());
    expect(pin()).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('a disabled control explains itself where it can be reached', () => {
  // A disabled button is not focusable, so a `title` is unreachable by keyboard, screen reader AND
  // touch. The reason has to exist as text the control points at.
  it('says WHY a same-family mod cannot be added', async () => {
    const user = userEvent.setup();
    await lab();
    await addTarget(user, 'Normal Prefix');

    const sibling = screen.getByRole('button', { name: /Sibling Prefix を追加/ });
    expect(sibling).toBeDisabled();
    const describedBy = sibling.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)?.textContent)
      .toMatch(/すでにアイテムに付いています/);
  });
});

describe('a finished solve is announced', () => {
  it('states the outcome in a live region rather than landing silently', async () => {
    const user = userEvent.setup();
    mocks.optimize.mockReturnValue(okFrontier);
    await lab();
    await addTarget(user, 'Normal Prefix');
    await user.click(screen.getByRole('button', { name: /プランを探す/ }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toMatch(/件のプランが見つかりました/);
    expect(status).toHaveAttribute('aria-live', 'polite');
  });

  it('announces an empty frontier as a failure, not as silence', async () => {
    const user = userEvent.setup();
    mocks.optimize.mockReturnValue({ ...okFrontier, frontier: [] });
    await lab();
    await addTarget(user, 'Normal Prefix');
    await user.click(screen.getByRole('button', { name: /プランを探す/ }));

    expect((await screen.findByRole('status')).textContent).toMatch(/達成可能なプランはありません/);
  });
});

// The header's actions are how a user reaches Discord or reports a bug. Resolving each BY ITS
// ACCESSIBLE NAME is the assertion: if a name ever collapses to the bare emoji (which is what happens
// when the text is hidden and no aria-label is set), these queries stop finding anything.
describe('header actions are reachable by name', () => {
  it('every action has a real name, not an emoji', async () => {
    const App = (await import('../../App')).default;
    render(<App />);
    for (const name of [/アプリを評価/, /次は何をしますか/, /問題を報告/, /Discord コミュニティに参加/, /プロジェクトを支援する/]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    // Nothing is named by an emoji alone.
    for (const btn of screen.getAllByRole('button')) {
      expect((btn.getAttribute('aria-label') ?? btn.textContent ?? '').replace(/[\p{Emoji}\s]/gu, '')).not.toBe('');
    }
  });

  it('the report trigger is a disclosure, and says which panel it controls', async () => {
    const App = (await import('../../App')).default;
    render(<App />);
    const trigger = screen.getByRole('button', { name: /問題を報告/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('aria-controls');
  });

  it('the rating trigger is a disclosure too, and opens the panel it names', async () => {
    const App = (await import('../../App')).default;
    const user = userEvent.setup();
    render(<App />);
    const trigger = screen.getByRole('button', { name: /アプリを評価/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(trigger.getAttribute('aria-controls')!)).toHaveTextContent(/あなたの評価は大きな助けになります/);

    const next = screen.getByRole('button', { name: /次は何をしますか/ });
    await user.click(next);
    expect(next).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(next.getAttribute('aria-controls')!)).toHaveTextContent(/ご自身の言葉で/);
  });
});

/**
 * A control's accessible name must CONTAIN the words next to it.
 *
 * `aria-label` replaces the visible label rather than adding to it, so "Search effort" had an
 * accessible name of "How hard the solver should look before giving up" — no overlap with what is on
 * screen. That is WCAG 2.5.3 (Label in Name), and it breaks voice control concretely: a user saying
 * "Search effort" matches nothing. Caught while driving the app, by a selector that should have worked.
 */
describe('visible labels are part of the accessible name', () => {
  it('Search effort', () => {
    render(<SearchEffort />);
    const select = screen.getByRole('combobox', { name: /探索の強度/ });
    expect(select).toBeInTheDocument();
    // The explanation survives too — the point is both, not a swap.
    expect(select.getAttribute('aria-label')).toMatch(/諦めるまでにソルバーがどこまで探索するか/);
  });
});
