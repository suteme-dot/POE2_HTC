import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import UserGuide, { QUOTED_UI } from './UserGuide';
import { getWorkspace, setWorkspace } from '../../lib/workspace';

const onTab = (mode: 'plan' | 'item') => { setWorkspace({ ...getWorkspace(), mode }); };

/** Open the panel and hand back everything it says, as one string. */
async function openPanel(): Promise<string> {
  const user = userEvent.setup();
  const { container } = render(<UserGuide />);
  await user.click(screen.getByRole('button', { name: /初めての方へ/ }));
  return container.textContent ?? '';
}

const SRC = resolve(__dirname, '../..');

describe('the guide disclosure', () => {
  it('is collapsed on arrival, so it costs a first-time visitor one line', () => {
    render(<UserGuide />);
    const toggle = screen.getByRole('button', { name: /初めての方へ/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // None of the body copy is on the page until asked for.
    expect(screen.queryByText(/最初から最後まで/)).not.toBeInTheDocument();
  });

  it('opens on click and closes again', async () => {
    const user = userEvent.setup();
    render(<UserGuide />);
    const toggle = screen.getByRole('button', { name: /初めての方へ/ });

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/最初から最後まで/)).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/最初から最後まで/)).not.toBeInTheDocument();
  });

  it('offers a way through to the full guide', async () => {
    const user = userEvent.setup();
    render(<UserGuide />);
    await user.click(screen.getByRole('button', { name: /初めての方へ/ }));
    expect(screen.getByRole('button', { name: /ガイド全文を読む/ })).toBeInTheDocument();
  });
});

/**
 * The panel QUOTES the app: it names tabs and figures by their on-screen labels so a reader can match
 * what it says to what they see. That makes it the one piece of copy here that a rename can falsify —
 * change a tab's label and this panel starts describing a screen that no longer exists, silently.
 *
 * `docs/copy-audit.md` exists because a plausible-but-wrong explanation is worse than none. This is
 * that idea enforced by a test rather than by an inventory someone has to remember to re-read.
 */
describe('every string the panel quotes is still on screen somewhere', () => {
  // Where each quoted label is actually rendered. A rename moves the string out of this file and the
  // assertion fails, naming the label that drifted.
  // `find` overrides what to search for, and exists because a bare word is a weak guard: `Quick`
  // appears four times in searchEffort.ts and only ONE of them is the label a player reads. Renaming
  // that label would leave the comments matching and the test green, which is the failure this map
  // is supposed to catch.
  const RENDERED_IN: Record<(typeof QUOTED_UI)[number], { file: string; find?: string }> = {
    'Plan from scratch': { file: 'features/engine/EngineLab.tsx' },
    'I have an item': { file: 'features/engine/EngineLab.tsx' },
    'Variant': { file: 'features/engine/BaseSelect.tsx' },
    'Item level': { file: 'features/engine/LabSetup.tsx' },
    'Rarity': { file: 'features/engine/YourItemCard.tsx' },
    'Find plans': { file: 'features/engine/LabSetup.tsx' },
    'Compute plan': { file: 'features/engine/ItemFullPlan.tsx' },
    'Quick currency check': { file: 'features/engine/ItemActions.tsx' },
    'Full plan to a target': { file: 'features/engine/ItemActions.tsx' },
    'chance per attempt': { file: 'features/engine/FrontierView.tsx' },
    'what one run costs': { file: 'features/engine/FrontierView.tsx' },
    'True expected cost': { file: 'features/engine/TrueCostCard.tsx' },
    'Search effort': { file: 'features/engine/SearchEffort.tsx' },
    'Quick': { file: 'lib/searchEffort.ts', find: "t('Quick')" },
    'Standard': { file: 'lib/searchEffort.ts', find: "t('Standard')" },
    'Exhaustive': { file: 'lib/searchEffort.ts', find: "t('Exhaustive')" },
  };

  it.each(QUOTED_UI)('"%s" still appears in the component that renders it', (label) => {
    const { file, find } = RENDERED_IN[label];
    expect(readFileSync(join(SRC, file), 'utf8')).toContain(find ?? label);
  });

  // ACROSS BOTH TABS, because the walkthrough follows the tab: `Find plans` is only ever on the lab
  // side and `Compute plan` only on the item side. Asserting against one tab would quietly stop
  // covering half the list.
  it('quotes each of those labels somewhere in its own copy', async () => {
    onTab('plan');
    const fromScratch = await openPanel();
    cleanup();
    onTab('item');
    const fromItem = await openPanel();
    onTab('plan');

    // Read the text as one string: the copy splits labels across <strong> elements, so a
    // per-element query would miss them.
    const both = fromScratch + fromItem;
    const shown: Record<string, string> = {
      'Plan from scratch': '最初からプラン',
      'I have an item': 'アイテムを持っている',
      'Variant': 'バリアント',
      'Item level': 'アイテムレベル（ilvl）',
      'Rarity': 'Rarity',
      'Find plans': 'プランを探す',
      'Compute plan': 'プランを計算',
      'Quick currency check': '軽快な通貨チェック',
      'Full plan to a target': '目標までの完全なプラン',
      'chance per attempt': '試行ごとの成功率',
      'what one run costs': '1回の実行にかかるコスト',
      'True expected cost': '真の期待コスト',
      'Search effort': '探索の強度',
      'Quick': '軽快な',
      'Standard': 'Standard',
      'Exhaustive': '網羅的',
    };
    for (const label of QUOTED_UI) expect(both).toContain(shown[label] ?? label);
  });
});

/**
 * The two tabs are different jobs with different controls. Showing both walkthroughs at once made a
 * beginner filter the half that did not apply before they could start, so the steps follow the tab —
 * from the same store the tab bar writes to.
 */
describe('the steps follow the tab underneath', () => {
  beforeEach(() => { onTab('plan'); });
  afterEach(() => { cleanup(); onTab('plan'); });

  it('walks through a white base on the Plan from scratch tab', async () => {
    const text = await openPanel();
    expect(text).toContain('最初からプラン — 最初から最後まで');
    expect(text).toContain('プランを探す');
    // The other tab's controls are not on screen competing for attention.
    expect(text).not.toContain('プランを計算');
    expect(text).not.toContain('軽快な通貨チェック');
  });

  it('walks through a held item on the I have an item tab', async () => {
    onTab('item');
    const text = await openPanel();
    expect(text).toContain('アイテムを持っている — 最初から最後まで');
    expect(text).toContain('軽快な通貨チェック');
    expect(text).toContain('プランを計算');
    expect(text).not.toContain('プランを探す');
  });

  it('names the other tab either way, so the panel cannot teach that it does not exist', async () => {
    expect(await openPanel()).toContain('アイテムを持っている');
    cleanup();
    onTab('item');
    expect(await openPanel()).toContain('最初からプラン');
  });
});

/**
 * The in-place explainers for these are rendered only once the flag is already set — `fractured.size
 * > 0`, `desecratedIds.size > 0`. So the app describes each control exclusively to people who have
 * already found it, and this panel is where someone who has not can read about it.
 */
describe('the mod flags are explained before you have used them', () => {
  beforeEach(() => { onTab('plan'); });
  afterEach(() => { cleanup(); onTab('plan'); });

  it('covers fractured, alternatives and pinning on the lab tab', async () => {
    const text = await openPanel();
    expect(text).toContain('🔒');
    expect(text).toContain('fractured');
    expect(text).toContain('⊕ または…');
    expect(text).toContain('📌');
  });

  it('covers fractured and desecrated on the item tab', async () => {
    onTab('item');
    const text = await openPanel();
    expect(text).toContain('🔒');
    expect(text).toContain('💀');
    expect(text).toContain('Desecration');
  });
});

describe('the Search effort block', () => {
  beforeEach(() => { onTab('plan'); });
  afterEach(() => { cleanup(); onTab('plan'); });

  // The misconception worth heading off: people read a longer search as a more accurate one and a
  // short one as a rough estimate. Every probability is exact at every setting; what moves is whether
  // the search finishes at all.
  it('says effort changes whether the search finishes, not how accurate it is', async () => {
    const text = await openPanel();
    expect(text).toMatch(/どの設定でも確率は正確/);
  });

  it('names the signal that means "raise it"', async () => {
    const text = await openPanel();
    expect(text).toContain('≥');
    expect(text).toContain('No route to show yet');
  });

  it('is on both tabs, because the control is', async () => {
    expect(await openPanel()).toContain('探索の強度');
    cleanup();
    onTab('item');
    expect(await openPanel()).toContain('探索の強度');
  });
});
