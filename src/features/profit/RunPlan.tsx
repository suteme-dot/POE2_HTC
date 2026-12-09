import React from 'react';
import { cn } from '../../lib/utils';
import type { RunPlan } from '../../lib/profit';
import { t } from '../../i18n/index.ts';
import { tx } from '../../i18n/tx.ts';

const pct = (x: number): string => (x >= 0.995 ? '100%' : x < 0.005 ? 'under 1%' : `${Math.round(x * 100)}%`);

/**
 * "How many should I craft, and what do I need to start?" — a run of crafts, read off the replay
 * (profit.ts). The shortest run that finishes ahead 9 times in 10 leads, with what it should make and
 * what to have on hand; 1, 10 and 100 sit beside it for scale — "you do not need 100, do what is best".
 */
export const RunPlanView: React.FC<{
  plan: RunPlan;
  /** What one craft makes on average — its sign decides the headline. */
  perCraft: number;
  fmt: (ex: number) => string;
  /** What is crafted, one and many: a tablet on the Tablets tab, an item on the gear tabs. */
  noun?: readonly [string, string];
}> = ({ plan, perCraft, fmt, noun: [one, many] = [t('tablet'), t('tablets')] }) => {
  if (plan.rows.length === 0) return null;
  const best = plan.rows.find((r) => r.crafts === plan.best);
  const tablets = (n: number): string => t('{n} {noun}', { n: n.toLocaleString('en'), noun: n === 1 ? one : many });
  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-background/40 p-3">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('Plan a run')}</h4>
      <p className="text-sm">
        {best ? (
          <>
            {tx("Craft <0>{v}</0> and you come out ahead <1>{v2}</1> of the time — about <2>{v3}</2> over the run. Have about <3>{v4}</3> on hand: the deepest a run that long goes before its sales pay you back, 9 times in 10.", [<strong key="0" className="text-emerald-400">{null}</strong>, <strong key="1">{null}</strong>, <strong key="2" className="tabular-nums text-emerald-400">{null}</strong>, <strong key="3" className="tabular-nums">{null}</strong>], { v: tablets(best.crafts), v2: pct(best.ahead), v3: fmt(best.profit), v4: fmt(best.bankroll) })}</>
        ) : perCraft > 0 ? (
          <>{tx("It pays on average, but no run up to 500 {v} comes out ahead 9 times in 10 — at any size you would craft, it stays a gamble.", [], { v: many })}</>
        ) : (
          <>{tx("No number of crafts turns this into a profit: each loses about <0>{v}</0> on average, and more crafts only add the losses up.", [<strong key="0" className="tabular-nums text-amber-400">{null}</strong>], { v: fmt(-perCraft) })}</>
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="pb-1 font-normal">{t('{noun} crafted', { noun: many.charAt(0).toUpperCase() + many.slice(1) })}</th>
              <th className="pb-1 text-right font-normal">{t('Ahead at the end')}</th>
              <th className="pb-1 text-right font-normal">{t('Profit on average')}</th>
              <th className="pb-1 text-right font-normal" title={t('What to have on hand so 9 runs in 10 never run dry before a sale pays back')}>{t('Have on hand')}</th>
            </tr>
          </thead>
          <tbody>
            {plan.rows.map((r) => (
              <tr key={r.crafts} className={cn('border-t border-border/60', r.crafts === plan.best && 'bg-emerald-500/10 font-semibold')}>
                <td className="py-1">{r.crafts.toLocaleString('en')}{r.crafts === plan.best && <span className="ml-1 text-[10px] font-semibold text-emerald-400">{t('best')}</span>}</td>
                <td className="py-1 text-right">{pct(r.ahead)}</td>
                <td className={cn('py-1 text-right', r.profit >= 0 ? 'text-emerald-400' : 'text-amber-400')}>
                  {r.profit >= 0 ? '+' : '−'}{fmt(Math.abs(r.profit))}
                </td>
                <td className="py-1 text-right">{fmt(r.bankroll)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {tx("Each run crafts one {v} after another, selling each as it is done — played out thousands of times from the crafts above. More{v2} make the average more certain, never bigger per {v3}.", [], { v: one, v2: many, v3: one })}</p>
    </div>
  );
};
