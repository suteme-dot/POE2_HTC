import React from 'react';
import { cn } from '../../lib/utils';
import { standInFilters, type StandIn } from '../../lib/tablets';
import { t } from '../../i18n/index.ts';
import { tx } from '../../i18n/tx.ts';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** "Magic · one prefix, no suffix" — what the listing holds, all of it junk to this craft. */
export const standInName = (s: StandIn): string =>
  s.side === 'prefix' ? t('Magic · one prefix, no suffix') : t('Magic · one suffix, no prefix');

/**
 * Buy a Magic tablet someone already rolled instead of a plain one (2026-09-23): one with a single
 * prefix, one with a single suffix, each with the most it is worth and the search for it. Both are always
 * shown — "worth less than a plain one" is as useful as "worth more": it is the price to buy it under.
 */
export const StandInTip: React.FC<{
  standIns: readonly StandIn[];
  plainCost: number;
  fmt: (ex: number) => string;
  /** The trade search for Magic tablets of this shape, or '' without a league. */
  urlFor: (filters: ReturnType<typeof standInFilters>) => string;
}> = ({ standIns, plainCost, fmt, urlFor }) => {
  if (!(plainCost > 0) || standIns.length === 0) return null;
  return (
    <div className="space-y-2 rounded-md border border-sky-500/30 bg-sky-500/5 p-3 text-sm">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-sky-300">{t('Tip · buy a Magic one instead')}</h4>
      <p className="text-muted-foreground">
        {t('A Magic tablet with one modifier you do not want can stand in for a plain one — worth more when the modifier sits on the side the craft does not need. Pay no more than this for one; a plain tablet is ')}{fmt(plainCost)}:
      </p>
      <ul className="space-y-1.5">
        {standIns.map((s) => {
          const url = urlFor(standInFilters(s));
          const ratio = s.worth / plainCost;
          return (
            <li key={s.side} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-[14rem]">{standInName(s)}</span>
              <span className="tabular-nums">
                {tx("worth up to <0>{v}</0><1>{v2}</1>", [<strong key="0" className={cn(ratio > 1.02 ? 'text-emerald-400' : ratio < 0.9 ? 'text-amber-300' : 'text-foreground')}>{null}</strong>, <span key="1" className="text-xs text-muted-foreground">{null}</span>], { v: fmt(s.worth), v2: ratio > 1.02 ? t(' — more than a plain one') : ratio < 0.9 ? t(' — less than a plain one: only under this price') : t(' — about a plain one') })}
              </span>
              {url && (
                <a
                  href={url} target="_blank" rel="noopener noreferrer"
                  aria-label={t('Search on trade for {v0}', { v0: standInName(s) })}
                  title={t('Opens the trade site: Magic, 10 uses, holding only this side\'s modifier, instant buyout, cheapest first')}
                  className={cn('rounded border border-border px-1.5 py-0.5 text-xs hover:border-primary/60 hover:text-foreground', FOCUS)}
                >
                  {t('Search on trade')}</a>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
