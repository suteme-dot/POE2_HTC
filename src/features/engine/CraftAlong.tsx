import React, { useMemo, useState } from 'react';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/utils';
import { locateItem, stepFor, type Engine, type EngineMarkovResult } from '../../lib/engine';
import type { ImportedItem } from '../../lib/engineTypes';
import type { EnginePolicyEdge, EnginePolicyNode } from '../../lib/engineTypes';
import { formatBoundedCost, formatChance, formatIn, pickUnit, type Rates } from '../../lib/currency';
import { advance, holdsEverySlot, jump, movesMade, readSession, startSession, undo, writeSession, type CraftSession, type CraftTab } from '../../lib/craftAlong';
import { START_OVER, describeItem, outcomeWords } from '../../lib/stateWords';
import { FOCUS_RING } from './ui';
import PasteItem from './PasteItem';
import { t } from '../../i18n/index.ts';
import { tx } from '../../i18n/tx.ts';

/** One outcome as a button: what it did, and how often it happens. */
const Outcome: React.FC<{
  node: EnginePolicyNode;
  next: EnginePolicyNode | undefined;
  edge: EnginePolicyEdge;
  odds: string;
  onPick: () => void;
}> = ({ node, next, edge, odds, onPick }) => (
  <button
    type="button"
    onClick={onPick}
    className={cn(
      'flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm hover:bg-accent',
      // A brick — an outcome that leaves the item further from done — reads apart at a glance.
      edge.regress ? 'border-amber-500/50' : next?.isGoal ? 'border-emerald-500/60' : 'border-border',
      FOCUS_RING,
    )}
  >
    <span>{outcomeWords(node, next, edge)}</span>
    <span className="shrink-0 tabular-nums text-xs text-muted-foreground">{odds}</span>
  </button>
);

/**
 * Craft along: follow the plan with the game open, one move at a time.
 *
 * The solve already holds the next move for every state the item can be in (`markov.routes`), so this
 * solves nothing. It shows the move for where the item is; the player plays it in game and picks what
 * happened; the next move is a lookup. What was spent is added up at the plan's average price for each
 * move. Kept per browser (`craftAlong.ts`): close the tab mid-craft, solve the same craft again, and it
 * picks up where it was.
 *
 * A Desecration is the one move where the player chooses — it offers three modifiers and one is kept —
 * so there it lists what to keep, best first, and where the plan rerolls with an Omen of Abyssal
 * Echoes, the line to reroll below. The odds shown already assume both rules are followed.
 *
 * `found`: a starter recipe counted in what drops (`SolveRequest.priceBasis: 'found'`). Every cost in
 * that plan is a weight, not an amount of any currency, so none is shown — the panel counts moves — and
 * the weapon is done once it holds every modifier asked for, whatever else is on it (`holdsEverySlot`).
 */
const CraftAlong: React.FC<{
  engine: Engine;
  markov: EngineMarkovResult;
  tab: CraftTab;
  /** Which craft this is (`craftSig`): a session saved for another craft is not resumed. */
  sig: string;
  rates: Rates | undefined;
  /** What the start is called when it is a bare base: "A white base". */
  plain: string;
  found?: boolean | undefined;
}> = ({ engine, markov, tab, sig, rates, plain, found = false }) => {
  const routes = markov.routes;
  const [session, setSession] = useState<CraftSession | null>(null);
  const [resumed, setResumed] = useState(false);
  // What the last paste did: moved the session, or why it could not. Cleared by the next move.
  const [pasted, setPasted] = useState<{ readonly ok: boolean; readonly text: string } | null>(null);
  const step = useMemo(() => (session ? stepFor(engine, markov, session.key) : null), [engine, markov, session]);
  if (!routes) return null;
  // The craft's start — read only once the panel is open, which is when the table is first needed.
  const startOf = (): string => routes.keys[routes.restartIdx]!;

  // Never on the found sheet: its numbers are weights, and no unit may be picked for them.
  const unit = found ? null : pickUnit(markov.expectedCost, rates);
  const fmt = (ex: number): string => (unit === null ? '' : formatIn(unit, ex));
  // What finishing costs, read from the plan's values. On a solve that stopped early those values are a
  // CEILING's (markovFromItem attaches such a plan only once it is checked to finish), so they say "≤".
  const bounded = markov.bound !== 'exact';
  const toFinish = (ex: number): string => (bounded ? formatBoundedCost(markov.bound, ex, rates) : fmt(ex));
  const save = (s: CraftSession): void => { setSession(s); writeSession(tab, s); };
  const open = (): void => {
    const saved = readSession(tab, sig);
    // A saved place in a craft whose states have since changed (new game data) cannot be found again.
    const usable = saved && routes.keys.includes(saved.key as (typeof routes.keys)[number]) ? saved : undefined;
    setResumed(usable !== undefined && usable.history.length > 0);
    save(usable ?? startSession(sig, startOf()));
  };

  if (!session || !step) {
    return (
      <button
        type="button"
        onClick={open}
        className={cn('w-full rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-left hover:bg-primary/10', FOCUS_RING)}
      >
        <span className="text-sm font-medium text-primary">{t('Craft along')}</span>
        <span className="block text-[11px] text-muted-foreground">
          {found
            ? t('Follow this plan move by move with the game open: it shows what to use next, and you pick what happened.')
            : t('Follow this plan move by move with the game open: it shows the next orb, you pick what happened, and it keeps count of what you have spent.')}
        </span>
      </button>
    );
  }

  const node = step.nodes[0]!;
  const byKey = new Map(step.nodes.map((n) => [n.key, n]));
  const nextOf = (e: EnginePolicyEdge): EnginePolicyNode | undefined => byKey.get(e.to);
  const cost = node.actionCost ?? 0;
  const pick = (e: EnginePolicyEdge) => (): void => { setResumed(false); setPasted(null); save(advance(session, e.to, cost)); };
  /** Pick up from the item the player pasted, wherever it is in the plan. */
  const fromPaste = (item: ImportedItem): void => {
    const at = locateItem(engine, markov, item);
    if (!at.ok) { setPasted({ ok: false, text: at.reason }); return; }
    setResumed(false);
    save(jump(session, at.key));
    setPasted({
      ok: true,
      text: t('Moved to the item you pasted.')
        + (found ? '' : t(' What happened since your last click is not in what you have spent.'))
        + (at.level !== undefined ? t(' It is item level {level}; this plan was worked out for another, so its odds may differ.', { level: at.level }) : ''),
    });
  };
  const moves = movesMade(session);
  // Undo and Start again act on anything taken back — a pasted jump included.
  const anything = session.history.length > 0;
  const startOver = node.action === START_OVER;
  // What a move costs, beside its name — never on the found sheet, whose numbers are weights.
  const price = (ex: number): React.ReactNode => (found ? null : <span className="text-muted-foreground"> {t('(about')} {fmt(ex)})</span>);

  let body: React.ReactNode;
  if (found && (node.isGoal || holdsEverySlot(routes, node.key))) {
    body = (
      <p className="rounded-md border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
        {tx("✓ <0>Your weapon is done.</0> It has the modifiers you asked for; the others can be anything.", [<strong key="0">{null}</strong>])}</p>
    );
  } else if (node.isGoal) {
    body = (
      <p className="rounded-md border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
        {tx("✓ <0>Finished.</0> You spent about {v}; the plan put this craft at {v2} on average.", [<strong key="0">{null}</strong>], { v: fmt(session.spent), v2: toFinish(markov.expectedCost) })}</p>
    );
  } else if (startOver) {
    body = (
      <>
        <p>
          {tx("Next: <0>bin this item and start again on a new base</0>", [<strong key="0">{null}</strong>])}
          {found
            ? <> {t('— with what drops, that is a better bet than finishing this one.')}</>
            : <>{price(cost)} {t('— finishing this one would cost more than starting over.')}</>}
        </p>
        {step.edges[0] && (
          <Button size="sm" onClick={pick(step.edges[0])}>{t('Done — I have a new base')}</Button>
        )}
      </>
    );
  } else if (node.keepsOne) {
    // Best first: the plan keeps whichever of the three is cheapest to finish from.
    const ranked = [...step.edges].sort((a, b) => (nextOf(a)?.expectedCost ?? node.expectedCost) - (nextOf(b)?.expectedCost ?? node.expectedCost));
    const line = node.rerollAbove;
    const firstBelow = line === undefined ? -1 : ranked.findIndex((e) => (nextOf(e)?.expectedCost ?? node.expectedCost) > line);
    body = (
      <>
        <p>
          {tx("Next: <0>{v}</0>{v2}", [<strong key="0">{null}</strong>], { v: node.action, v2: price(cost) })}
        </p>
        <p className="text-xs text-muted-foreground">
          {tx("It offers three modifiers and you keep one. Keep the <0>first of these that is on offer</0>, then pick it here:", [<strong key="0">{null}</strong>])}</p>
        <div className="flex flex-col gap-1.5">
          {ranked.map((e, i) => (
            <React.Fragment key={e.to}>
              {i === firstBelow && (
                <p className="rounded-md border border-dashed border-sky-500/60 px-3 py-1.5 text-[11px] text-sky-700 dark:text-sky-300">
                  {tx("↻ All three below this line? Throw them back with the <0>Omen of Abyssal Echoes</0>, then keep the best of the new three.", [<strong key="0">{null}</strong>])}</p>
              )}
              <Outcome node={node} next={nextOf(e)} edge={e} odds={`kept ${formatChance(e.prob)}`} onPick={pick(e)} />
            </React.Fragment>
          ))}
        </div>
      </>
    );
  } else {
    const likeliest = [...step.edges].sort((a, b) => b.prob - a.prob);
    body = (
      <>
        <p>
          {tx("Next: <0>{v}</0>{v2}", [<strong key="0">{null}</strong>], { v: node.action, v2: price(cost) })}
        </p>
        <p className="text-xs text-muted-foreground">{t('Use it in game, then pick what happened:')}</p>
        <div className="flex flex-col gap-1.5">
          {likeliest.map((e) => (
            <Outcome key={e.to} node={node} next={nextOf(e)} edge={e} odds={formatChance(e.prob)} onPick={pick(e)} />
          ))}
        </div>
      </>
    );
  }

  return (
    <section aria-label={t('Craft along')} className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-primary">{t('Craft along')}</h4>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => { setResumed(false); setPasted(null); save(undo(session)); }} disabled={!anything}>
            {t('Undo')}</Button>
          <Button variant="outline" size="sm" onClick={() => { setResumed(false); setPasted(null); save(startSession(sig, startOf())); }} disabled={!anything}>
            {t('Start again')}</Button>
          <Button variant="ghost" size="sm" onClick={() => setSession(null)}>{t('Hide')}</Button>
        </div>
      </div>
      {bounded && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300">
          {found
            ? <>{t('The app stopped before it was sure this is the best plan. It is a plan that finishes.')}</>
            : markov.withoutBones
            ? <>{tx("This is the plan <0>without Desecration</0>: the solver ran out of time before the craft settled with bones, which could only make it cheaper. Every cost to finish here is a ceiling.", [<strong key="0">{null}</strong>])}</>
            : <>{t('The solver stopped before proving this plan the cheapest. It is a plan that finishes, and every cost to finish here is a ceiling.')}</>}
        </p>
      )}
      {found ? (
        <p className="text-xs text-muted-foreground" role="status">
          {resumed && <>{t('Picked up where you left off.')} </>}
          {tx("{v} move so far.", [], { v: moves })}</p>
      ) : (
      <p className="text-xs text-muted-foreground" role="status">
        {resumed && <>{t('Picked up where you left off.')} </>}
        {tx("Spent so far <0>{v}</0> over {v2} move", [<strong key="0" className="tabular-nums text-foreground">{null}</strong>], { v: fmt(session.spent), v2: moves })}
        {!node.isGoal && <> {tx(" · still to spend <0>{v}</0> on average", [<strong key="0" className="tabular-nums text-foreground">{null}</strong>], { v: toFinish(node.expectedCost) })}</>}
        {' '}{t('— each move counted at the plan’s average price for it.')}</p>
      )}
      {/* Not at the finish of a plan counted in what drops: every finished state is drawn as ONE goal (the
          fold in `routeFrom`), named after one member of each slot — an easy Bow finished with Fire read
          "increased Physical Damage". The done line says what holds instead. */}
      {!(found && node.isGoal) && <p>{tx("Your item: <0>{v}</0>", [<strong key="0">{null}</strong>], { v: describeItem(node, plain) })}</p>}
      {pasted && (
        <p className={cn('text-xs', pasted.ok ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-300')} role="status">
          {pasted.text}
        </p>
      )}
      {body}
      {/* Lost your place — a mis-click, a break, a few orbs used without clicking: paste the item. */}
      <PasteItem
        data={engine.data} onApply={fromPaste} inputId="paste-craft-along" applyLabel={t('This is my item now')}
        applyNote={t('Craft along picks up from this item.')} requireSettled
      />
      <p className="text-[11px] text-muted-foreground">
        {tx("Lost your place? Paste the item from the game and Craft along picks up from it. To go back to where the plan began, use <0>Start again</0>.", [<strong key="0">{null}</strong>])}</p>
    </section>
  );
};

export default CraftAlong;
