import React, { useState } from 'react';
import { DISCORD_URL } from './ReportProblem.tsx';
import { openGuide } from '../../lib/guideRoute.ts';
import { useMode } from '../../lib/workspace';
import { t } from '../../i18n/index.ts';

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
      {t('Pick your')} <UI>{t('Base')}</UI> {t('and the')} <UI>{t('Item level')}</UI> {t('of the one you will buy — the level is a hard gate on which tiers can roll at all. If a')}<UI>{t('Variant')}</UI> {t('menu appears, it matters: a cold wand cannot roll fire mods.')}</li>
    <li>
      {t('Click mods in the')} <UI>{t('Prefixes')}</UI> {t('and')} <UI>{t('Suffixes')}</UI> {t('lists to make them targets. Each gets a tier selector, and it means')}<em>{t('that tier or better')}</em>{t('. Three of each side is the most a Rare can hold.')}</li>
    <li>
      {t('Say what is special about a row.')} <UI>🔒</UI> {t('marks a mod already')} <em>{t('fractured')}</em> {t('onto your base — it can never be removed or re-rolled, so the plan plays around it instead of starting from white.')}<UI>{t('⊕ or…')}</UI> {t('lets any one of several mods fill the slot, which is usually the single biggest saving available.')}<UI>📌</UI> {t('protects a mod from being traded away when you set a budget.')}</li>
    <li>
      {t('Press')} <UI>{t('Find plans')}</UI> {t('and read what comes back.')}</li>
  </ol>
);

const ItemSteps: React.FC = () => (
  <ol className={OL}>
    <li>
      {t('Set the')} <UI>{t('Base')}</UI>{t(', the')} <UI>{t('Item level')}</UI> {t('and the')} <UI>{t('Rarity')}</UI> {t('of the item in your stash.')}</li>
    <li>
      {t('Add the mods it already has — and give each one')} <em>{t('the tier it is actually rolled at')}</em>{t('. The selectors default to T1, so an item entered without checking them is described as better than it is, and the plan you get back will be too cheap.')}</li>
    <li>
      {t('Flag the mods that are not ordinary.')} <UI>🔒</UI> {t('for a')} <em>{t('fractured')}</em> {t('mod, which nothing can remove or re-roll.')}<UI>💀</UI> {t('for one a')} <em>{t('Desecration')}</em> {t('placed — an item carries one such mod at a time, and while it does, another bone will not touch the item. Both change what your orbs can hit, so both change the route.')}</li>
    <li>
      {t('Then')} <UI>{t('Quick currency check')}</UI> {t('for “what would one orb do?”, or')} <UI>{t('Full plan to a target')}</UI>{' '}
      {t('— say what the item should end up as and press')} <UI>{t('Compute plan')}</UI>.
    </li>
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
          <span aria-hidden="true">📖</span> {t('New here? How to use this')}</span>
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
                ? <>{t('Starting from a white base instead? Switch to')} <UI>{t('Plan from scratch')}</UI> {t('and these steps change with it.')}</>
                : <>{t('Already holding a part-crafted item? Switch to')} <UI>{t('I have an item')}</UI> {t('and these steps change with it.')}</>}
            </p>
          </div>

          <div className="space-y-1">
            <div className={LABEL}>{t('Reading what comes back')}</div>
            <p className={P}>
              {t('The plan cards are a')} <em>{t('script')}</em> {t('— a fixed sequence you can follow without checking back. Each shows')}<UI>{t('chance per attempt')}</UI> {t('and')} <UI>{t('what one run costs')}</UI> {t('for one run of it.')}<UI>{t('True expected cost')}</UI> {t('answers a different question: what the craft costs when you re-decide after every orb instead of following a script. It is usually far lower, and both numbers are right.')}</p>
          </div>

          <div className="space-y-1">
            <div className={LABEL}>{t('If the answer looks unfinished')}</div>
            <p className={P}>
              <UI>{t('Search effort')}</UI> {t('is how long the solver may look before it gives up —')}{' '}
              <UI>{t('Quick')}</UI> {t('is seconds,')} <UI>{t('Standard')}</UI> {t('is the default,')} <UI>{t('Exhaustive')}</UI> {t('is minutes. It does')}<em>{t('not')}</em> {t('change the maths: every probability is exact at every setting. What it changes is whether the search')}<em>{t('finishes')}</em>{t('. So a cost that comes back marked')}<UI>≥</UI> {t('or')} <UI>≤</UI>{t(', or a policy that says “No route to show yet”, is the solver telling you it ran out of time rather than telling you about your craft — raise the effort and run it again.')}</p>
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
              {t('— something wrong? Use')} <span aria-hidden="true">🐛</span> {t('Report a problem, up top.')}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserGuide;
