import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ProfitVerdict } from './ProfitVerdict';
import { RiskChart } from './RiskChart';

afterEach(cleanup);
const fmt = (ex: number): string => `${Math.round(ex)} ex`;

describe('the profit verdict', () => {
  it('sets what you spend against what you get, on one scale, and says the difference', () => {
    render(<ProfitVerdict spend={100} salePrice={150} salesOnWay={20} fmt={fmt} />);
    const verdict = screen.getByRole('img');
    expect(verdict).toHaveAttribute('aria-label', '約100 exを使い、約170 exを得ます。tabletあたり70 exのprofitです。');
    expect(verdict.textContent).toMatch(/tablet あたりの利益: 平均約 70 ex.*途中で売却するものも含めて/);
    // The larger of the two fills the track; the other is drawn to the same scale.
    const fills = [...verdict.querySelectorAll<HTMLElement>('[style]')].map((e) => e.style.width);
    expect(fills).toEqual([`${(100 * 100) / 170}%`, `${(100 * 150) / 170}%`, `${(100 * 20) / 170}%`]);
  });

  it('says a loss as a loss, and asks for a price before it has one', () => {
    render(<ProfitVerdict spend={1000} salePrice={200} salesOnWay={0} fmt={fmt} />);
    expect(screen.getByText(/tablet あたりの損失: 平均約 800 ex/)).toHaveTextContent('購入したほうが安く済みます');
    cleanup();
    render(<ProfitVerdict spend={1000} salePrice={undefined} salesOnWay={0} fmt={fmt} />);
    expect(screen.getByText(/売値を入力すると、採算が合うか確認できます/)).toBeInTheDocument();
  });
});

describe('the risk chart', () => {
  const pct = Array.from({ length: 101 }, (_, p) => 10 * p); // the p-th percentile craft costs 10p

  it('marks how often a craft finishes within what it sells for', () => {
    render(<RiskChart percentiles={pct} mean={400} salePrice={505} fmt={fmt} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'クラフトの 50% は、売却価格 505 ex 以内で完了します。');
    expect(screen.getByText('50% が次の範囲内で完了: 505 ex')).toBeInTheDocument();
    expect(screen.getByText('平均 400 ex')).toBeInTheDocument();
  });

  it('reads the spread before a price is typed, and draws nothing without one', () => {
    render(<RiskChart percentiles={pct} mean={400} salePrice={undefined} fmt={fmt} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'クラフトの半数は 500 ex 以内に完了し、9割は 900 ex 以内に完了します。');
    cleanup();
    const { container } = render(<RiskChart percentiles={[]} mean={400} salePrice={undefined} fmt={fmt} />);
    expect(container.innerHTML).toBe('');
  });
});
