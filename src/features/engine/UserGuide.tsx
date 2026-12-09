import React, { useState } from 'react';
import { DISCORD_URL } from './ReportProblem.tsx';
import { openGuide } from '../../lib/guideRoute.ts';
import { useMode } from '../../lib/workspace';
import { t } from '../../i18n/index.ts';
import { tx } from '../../i18n/tx.ts';

/**
 * The short orientation panel above the tabs — collapsed by default, and the app's only signpost to
 * the full guide.
 *
 * WHY IT EXISTS. `docs/USER_GUIDE.md` has been thorough for months and nothing in the app linked to
 * it, so it was reachable only by finding the GitHub repo. This is the link, plus the shortest
 * walkthrough that gets someone from an empty page to a plan.
 *
 * IT FOLLOWS THE TAB. The two tabs are different jobs with different controls, and showing both sets
 * of steps at once was a wall a beginner had to filter before starting. `useMode` is the same store
 * the tab bar writes to, so the steps are always the ones for the screen underneath. The other tab is
 * named at the end of the steps rather than hidden, or the panel would teach that it does not exist.
 *
 * IT COVERS THE 🔒/💀/📌 FLAGS, and it is the only thing that does before you use them. The in-place
 * explainers for those are rendered CONDITIONALLY — `fractured.size > 0` on the lab tab,
 * `fracturedIds.size > 0` and `desecratedIds.size > 0` on the item tab — so each one appears only
 * after you have already found the control it describes. That is fine as a reminder and useless as
 * discovery: a player who does not know they can say "this mod is fractured" is exactly the player
 * the condition hides the sentence from.
 *
 * DELIBERATELY SHORT. The app explains itself heavily inline elsewhere; this orients and gets out of
 * the way. Anything needing a paragraph belongs in the guide.
 *
 * IT QUOTES THE UI, so a rename can falsify it. `QUOTED_UI` is the list of strings it lifts verbatim
 * and `UserGuide.test.tsx` checks each against the component that renders it.
 */

/** Every user-visible string this panel quotes from elsewhere in the app. Pinned by a test. */
export const QUOTED_UI = [
  'Plan from scratch',
  'I have an item',
  'Variant',
  'Item level',
  'Rarity',
  'Find plans',
  'Compute plan',
  'Quick currency check',
  'Full plan to a target',
  'chance per attempt',
  'what one run costs',
  'True expected cost',
  'Search effort',
  'Quick',
  'Standard',
  'Exhaustive',
] as const;

// `text-sm`, not the `text-[11px]` used for the one-line asides under controls. Those are captions
// you glance at; this is a walkthrough somebody sits and reads, and it is the same job as the plan
// cards and the policy route list, which are `text-sm` already. The uppercase section labels stay
// small on purpose — raising those too would just make the panel shout.
const P = 'text-sm leading-relaxed text-muted-foreground';
const LABEL = 'text-xs font-semibold uppercase tracking-wider text-muted-foreground';
const LINK = 'underline underline-offset-2 hover:text-foreground';
const OL = `${P} ml-4 list-decimal space-y-1 marker:text-muted-foreground`;

/** A control named in the copy. Bold, so the words a reader hunts for on screen stand out. */
const UI: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <strong className="text-foreground">{children}</strong>
);

const PlanSteps: React.FC = () => (
  <ol className={OL}>
    <li>
      {tx("Pick your <0>Base</0> and the <1>Item level</1> of the one you will buy — the level is a hard gate on which tiers can roll at all. If a<2>Variant</2> menu appears, it matters: a cold wand cannot roll fire mods.", [<UI key="0">{null}</UI>, <UI key="1">{null}</UI>, <UI key="2">{null}</UI>])}</li>
    <li>
      {tx("Click mods in the <0>Prefixes</0> and <1>Suffixes</1> lists to make them targets. Each gets a tier selector, and it means<2>that tier or better</2>. Three of each side is the most a Rare can hold.", [<UI key="0">{null}</UI>, <UI key="1">{null}</UI>, <em key="2">{null}</em>])}</li>
    <li>
      {tx("Say what is special about a row. <0>🔒</0> marks a mod already <1>fractured</1> onto your base — it can never be removed or re-rolled, so the plan plays around it instead of starting from white.<2>⊕ or…</2> lets any one of several mods fill the slot, which is usually the single biggest saving available.<3>📌</3> protects a mod from being traded away when you set a budget.", [<UI key="0">{null}</UI>, <em key="1">{null}</em>, <UI key="2">{null}</UI>, <UI key="3">{null}</UI>])}</li>
    <li>
      {tx("Press <0>Find plans</0> and read what comes back.", [<UI key="0">{null}</UI>])}</li>
  </ol>
);

const ItemSteps: React.FC = () => (
  <ol className={OL}>
    <li>
      {tx("Set the <0>Base</0>, the <1>Item level</1> and the <2>Rarity</2> of the item in your stash.", [<UI key="0">{null}</UI>, <UI key="1">{null}</UI>, <UI key="2">{null}</UI>])}</li>
    <li>
      {tx("Add the mods it already has — and give each one <0>the tier it is actually rolled at</0>. The selectors default to T1, so an item entered without checking them is described as better than it is, and the plan you get back will be too cheap.", [<em key="0">{null}</em>])}</li>
    <li>
      {tx("Flag the mods that are not ordinary. <0>🔒</0> for a <1>fractured</1> mod, which nothing can remove or re-roll.<2>💀</2> for one a <3>Desecration</3> placed — an item carries one such mod at a time, and while it does, another bone will not touch the item. Both change what your orbs can hit, so both change the route.", [<UI key="0">{null}</UI>, <em key="1">{null}</em>, <UI key="2">{null}</UI>, <em key="3">{null}</em>])}</li>
    <li>
      {tx("Then <0>Quick currency check</0> for “what would one orb do?”, or <1>Full plan to a target</1> — say what the item should end up as and press <2>Compute plan</2>.", [<UI key="0">{null}</UI>, <UI key="1">{null}</UI>, <UI key="2">{null}</UI>])}</li>
  </ol>
);

const UserGuide: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [mode] = useMode();
  const onItem = mode === 'item';

  return (
    <div className="rounded-md border border-border">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
        aria-expanded={open}
      >
        <span className={LABEL}>
          {tx("<0>📖</0> New here? How to use this", [<span key="0" aria-hidden="true">{null}</span>])}</span>
        <span className="text-xs text-muted-foreground">
          {open ? t('hide') : t('read the guide')}{' '}
          <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        </span>
      </button>

      {open && (
        <div className="px-3 pb-3 space-y-3 border-t border-border pt-2">
          <p className={P}>
            {t('Tell it what item you want. It works out how to craft it and what that will cost — exact probability maths over the real 0.5.0 modifier pools, priced from a live poe.ninja sheet.')}</p>

          <div className="space-y-1">
            <div className={LABEL}>
              {onItem ? t('I have an item — start to finish') : t('Plan from scratch — start to finish')}
            </div>
            {onItem ? <ItemSteps /> : <PlanSteps />}
            <p className={`${P} pt-1`}>
              {onItem
                ? <>{tx("Starting from a white base instead? Switch to <0>Plan from scratch</0> and these steps change with it.", [<UI key="0">{null}</UI>])}</>
                : <>{tx("Already holding a part-crafted item? Switch to <0>I have an item</0> and these steps change with it.", [<UI key="0">{null}</UI>])}</>}
            </p>
          </div>

          <div className="space-y-1">
            <div className={LABEL}>{t('Reading what comes back')}</div>
            <p className={P}>
              {tx("The plan cards are a <0>script</0> — a fixed sequence you can follow without checking back. Each shows<1>chance per attempt</1> and <2>what one run costs</2> for one run of it.<3>True expected cost</3> answers a different question: what the craft costs when you re-decide after every orb instead of following a script. It is usually far lower, and both numbers are right.", [<em key="0">{null}</em>, <UI key="1">{null}</UI>, <UI key="2">{null}</UI>, <UI key="3">{null}</UI>])}</p>
          </div>

          <div className="space-y-1">
            <div className={LABEL}>{t('If the answer looks unfinished')}</div>
            <p className={P}>
              {tx("<0>Search effort</0> is how long the solver may look before it gives up — <1>Quick</1> is seconds, <2>Standard</2> is the default, <3>Exhaustive</3> is minutes. It does<4>not</4> change the maths: every probability is exact at every setting. What it changes is whether the search<5>finishes</5>. So a cost that comes back marked<6>≥</6> or <7>≤</7>, or a policy that says “No route to show yet”, is the solver telling you it ran out of time rather than telling you about your craft — raise the effort and run it again.", [<UI key="0">{null}</UI>, <UI key="1">{null}</UI>, <UI key="2">{null}</UI>, <UI key="3">{null}</UI>, <em key="4">{null}</em>, <em key="5">{null}</em>, <UI key="6">{null}</UI>, <UI key="7">{null}</UI>])}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={openGuide}
              className="text-xs font-medium text-primary underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
            >
              {t('Read the full guide →')}</button>
            <a
              href={DISCORD_URL} target="_blank" rel="noopener noreferrer"
              className={`text-xs text-muted-foreground ${LINK}`}
            >
              {t('Ask on Discord')}</a>
            <span className="text-xs text-muted-foreground">
              {tx("— something wrong? Use <0>🐛</0> Report a problem, up top.", [<span key="0" aria-hidden="true">{null}</span>])}</span>
          </div>
          {/* The Japanese game terms are PoE2DB's (data/i18n/ja/README.md), shared under CC BY-NC-SA 3.0,
              which asks for the credit wherever they are shown. */}
          <p className="text-[11px] text-muted-foreground">
            {t('Japanese names of modifiers, bases and currencies: PoE2DB (poe2db.tw), CC BY-NC-SA 3.0. A name it has no Japanese for is shown in English.')}</p>
        </div>
      )}
    </div>
  );
};

export default UserGuide;
