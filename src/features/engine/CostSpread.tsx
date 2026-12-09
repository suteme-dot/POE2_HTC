import React from 'react';
import { Button } from '../../components/ui/button';
import type { EngineMarkovResult } from '../../lib/engine';
import { formatIn, pickUnit, type Rates } from '../../lib/currency';
import { shareWithin } from '../../lib/profit';
import { RiskChart } from '../profit/RiskChart';
import { t } from '../../i18n/index.ts';
import { tx } from '../../i18n/tx.ts';

/** "Play it out" — solve the craft on screen again and play its plan out on real items. */
export interface PlayOut {
  readonly run: () => void;
  /** A solve is running: the button waits for it. */
  readonly busy: boolean;
}

/** What one craft costs at every percentile, the first base included, when the plan was played out. */
export const spreadOf = (markov: EngineMarkovResult): readonly number[] | undefined => {
  const first = markov.restartCost ?? 0;
  const pct = markov.replay?.costPercentiles;
  return pct && pct.length > 0 ? pct.map((c) => c + first) : undefined;
};

/**
 * What a craft can cost — not only on average. One craft is a draw with a long tail: half of them land
 * well under the average and one in ten several times it, and the average alone cannot say which the
 * player is about to start. The plan played out on real items (markovReplay.ts) can.
 *
 * On request, because playing out runs a clock of its own — up to four seconds on top of the solve
 * (`PLAYOUT_MILLIS`, solve.ts) — and only a settled plan is played out: a bound's policy is not one
 * anybody should follow, so a bound shows nothing here and its own warning says what to do.
 */
const CostSpread: React.FC<{
  markov: EngineMarkovResult;
  rates: Rates | undefined;
  /** Absent ⇒ no button. */
  playOut: PlayOut | undefined;
  /** The Plan tab's Budget, when one is typed: how often a craft finishes within it. */
  budget?: number | undefined;
  /** What the finished item sells for, when typed: marked on the curve. */
  sale?: number | undefined;
}> = ({ markov, rates, playOut, budget, sale }) => {
  if (markov.bound !== 'exact') return null;
  const replay = markov.replay;
  const spread = spreadOf(markov);
  if (!replay && !markov.replayReason && !playOut) return null;

  // The first base is bought before the first roll, so it is part of what a craft costs; the footnote
  // says so, since the headline above leaves it out.
  const first = markov.restartCost ?? 0;
  const mean = first + markov.expectedCost;
  const unit = pickUnit(Math.max(mean, spread?.[90] ?? 0), rates);
  const fmt = (ex: number): string => formatIn(unit, ex);

  return (
    <section aria-label={t('What a craft can cost')} className="space-y-2 rounded-md border border-border/60 bg-muted/30 p-3 text-sm">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('What a craft can cost')}</h4>
      {replay && spread ? (
        <>
          <p>
            {tx("Half the crafts cost less than <0>{v}</0>. The luckiest 1 in 10 costs under <1>{v2}</1>; the unluckiest 1 in 10 more than <2>{v3}</2>.", [<strong key="0" className="tabular-nums">{null}</strong>, <span key="1" className="tabular-nums">{null}</span>, <strong key="2" className="tabular-nums">{null}</strong>], { v: fmt(spread[50]!), v2: fmt(spread[10]!), v3: fmt(spread[90]!) })}</p>
          {budget !== undefined && budget > 0 && (
            <p>
              {tx("Your budget of <0>{v}</0> covers <1>{v2}%</1> of crafts.", [<span key="0" className="tabular-nums">{null}</span>, <strong key="1" className="tabular-nums">{null}</strong>], { v: fmt(budget), v2: Math.round(shareWithin(spread, budget) * 100) })}</p>
          )}
          <RiskChart percentiles={spread} mean={mean} salePrice={sale} fmt={fmt} />
          <p className="text-[11px] text-muted-foreground">
            {replay.runs.toLocaleString('en')} {t('crafts played out, following the plan below')}{replay.runs < 500 ? t(' — a long craft, so a rough read') : ''}
            {first > 0 ? t('; each counts the {v0} base it starts from', { v0: fmt(first) }) : ''}.
          </p>
        </>
      ) : markov.replayReason ? (
        <p className="text-xs text-muted-foreground">
          {tx("Not played out: {v}. The average above stands on its own.", [], { v: markov.replayReason })}</p>
      ) : playOut && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button size="sm" variant="outline" onClick={playOut.run} disabled={playOut.busy}>{t('Play it out')}</Button>
          <span className="text-xs text-muted-foreground">
            {t('The average hides how far one craft can run past it. Play this plan out on real items — a few seconds more — and see the spread.')}</span>
        </div>
      )}
    </section>
  );
};

export default CostSpread;
