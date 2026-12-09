import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Engine, EngineMarkovResult } from '../../lib/engine';
import CostSpread from './CostSpread';
import CraftToSell, { spendLines } from './CraftToSell';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

/** A settled craft of 499 ex on average; played out, the p-th percentile of rolling it costs 10p ex. */
const settled = {
  applicable: true, feasible: true, expectedCost: 499, converged: true, bound: 'exact', assumedOdds: false,
  nodes: [], edges: [],
} as unknown as EngineMarkovResult;
const replay = {
  runs: 300, seen: [], meanCost: 500, stdErr: 5, movesPerCraft: {},
  costPercentiles: Array.from({ length: 101 }, (_, p) => p * 10),
  spendByMove: [
    { label: 'Exalt', count: 40, spent: 400 },
    { label: 'Start over with a new base', count: 20, spent: 20 },
    { label: 'Exalt (Perfect)', count: 0.004, spent: 80 },
  ],
};
const engine: Engine = { data: {} as never, prices: { currency: {}, omens: {} } };

describe('what a craft can cost', () => {
  it('offers to play the plan out, and waits while a solve runs', async () => {
    const run = vi.fn();
    const { rerender } = render(<CostSpread markov={settled} rates={undefined} playOut={{ run, busy: false }} />);
    await userEvent.click(screen.getByRole('button', { name: '試行してみる' }));
    expect(run).toHaveBeenCalledTimes(1);
    rerender(<CostSpread markov={settled} rates={undefined} playOut={{ run, busy: true }} />);
    expect(screen.getByRole('button', { name: '試行してみる' })).toBeDisabled();
  });

  it('says why a plan was not played out, rather than offering it again', () => {
    const declined = { ...settled, replayReason: 'too long a craft to play out — about 270,000 orbs and restarts a craft' };
    render(<CostSpread markov={declined} rates={undefined} playOut={{ run: vi.fn(), busy: false }} />);
    expect(screen.getByText(/シミュレーションしていません/)).toHaveTextContent(
      'シミュレーションしていません: too long a craft to play out — about 270,000 orbs and restarts a craft。上の平均だけで判断してください。');
    expect(screen.queryByRole('button', { name: '試行してみる' })).toBeNull();
  });

  it('shows nothing for a cost that is only a bound — its plan is not one to follow', () => {
    const { container } = render(
      <CostSpread markov={{ ...settled, converged: false, bound: 'upper' }} rates={undefined} playOut={{ run: vi.fn(), busy: false }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('calls a spread from a few hundred crafts a rough read, and names the base each one counts', () => {
    render(<CostSpread markov={{ ...settled, restartCost: 1, replay }} rates={undefined} playOut={undefined} />);
    expect(screen.getByText(/シミュレーション/)).toHaveTextContent(
      '300 回のクラフトを下のプランに沿ってシミュレーションしました — 長いクラフトのため、おおよその目安です；それぞれ、開始時の1 exベースを含めて計算します.');
    expect(screen.getByRole('figure')).toBeInTheDocument();
  });
});

describe('crafting to sell', () => {
  const sell = (markov: EngineMarkovResult) => render(
    <CraftToSell
      engine={engine} markov={markov} solvedFor={{ baseId: 'Wands', targets: [{ modId: 'np', tierDisplay: 1 }] }}
      rates={undefined} sale={{ ex: 800, on: '2026-09-24' }} saleKey="Wands|np@1" onSale={vi.fn()}
    />,
  );

  it('asks for the plan played out before it says how often a craft pays', () => {
    sell({ ...settled, restartCost: 1 });
    expect(screen.getByText(/アイテム1個あたりの利益/)).toHaveTextContent('アイテム1個あたりの利益: 平均約 300 ex');
    expect(screen.getByText(/上で試行してみると/)).toBeInTheDocument();
    expect(screen.queryByText(/^クラフト1回で元が取れます/)).toBeNull();
  });

  it('counts no white base on a carved craft, and says the carved one is left out', () => {
    sell({ ...settled, replay });
    // 800 − 499: the rolling alone.
    expect(screen.getByText(/アイテム1個あたりの利益/)).toHaveTextContent('アイテム1個あたりの利益: 平均約 301 ex');
    expect(screen.getByText(/carved ベースの費用は含まれていません/)).toBeInTheDocument();
    expect(spendLines({ ...settled, replay })!.map((l) => l.name)).not.toContain('出発点となる white ベース');
  });

  it('gives no verdict against a cost that is only a bound', () => {
    sell({ ...settled, restartCost: 1, converged: false, bound: 'upper' });
    expect(screen.getByText(/境界値/)).toHaveTextContent(
      '上記のコストは目安の境界値にすぎないため、クラフトが採算に合うかはまだ判断できません。探索の強度を上げて確かめてください。');
    expect(screen.queryByText(/あたりの利益|あたりの損失/)).toBeNull();
  });

  it('bills every move a craft played, a rare one too, adding up to what the crafts spent', () => {
    const lines = spendLines({ ...settled, restartCost: 1, replay })!;
    expect(lines.map((l) => [l.name, l.count, l.each])).toEqual([
      ['Exalt', 40, 10],
      ['Exalt (Perfect)', 0.004, 20_000],
      ['Start over with a new base', 20, 1],
      ['出発点となる白ベース', 1, 1],
    ]);
    expect(lines.reduce((a, l) => a + l.total, 0)).toBe(1 + replay.meanCost);
    sell({ ...settled, restartCost: 1, replay });
    const bill = screen.getByText('これはどのように計算されますか？').closest('details')!.textContent;
    // Played less than once in 200 crafts, and still a real share of the bill.
    expect(bill).toMatch(/Exalt \(Perfect\)< 0\.012万 ex80 ex/);
  });
});
