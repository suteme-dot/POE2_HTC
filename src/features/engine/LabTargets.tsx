import React from 'react';
import { Card } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { priceBasis } from '../../lib/engine';
import { MIXED_TIER_NOTE, mixedTierAlternatives } from '../../lib/targetSlots';
import { modTextAtTier } from '../../lib/engineMap';
import { slotsOfTargets } from '../../lib/gearTrade';
import { FreeSlotNote, FreeSlotRows, withSpare } from './FreeSlots';
import { GearTradeLink } from './GearTradeLink';
import RuneHint from './RuneHint';
import { FOCUS_RING, selectCls } from './ui';
import type { LabCraft } from './useLabCraft';
import { t } from '../../i18n/index.ts';

/** The Plan tab's second card: the item being aimed at, slot by slot, and what each choice means. */
const LabTargets: React.FC<{ lab: LabCraft }> = ({ lab }) => {
  const {
    targets, freeSlots, slots, engine, baseId, addingTo, setAddingTo, modById, fractured, pinned,
    regularEssenceUsed, patchTarget, toggleFractured, togglePinned, pinEffect, removeTarget,
    startAlternative, spare, setSpare, essenceFractureConflict, desecratedUsed, bossTargetable, normalTargets,
    craftFound,
  } = lab;
  if (!(targets.length > 0 || freeSlots > 0)) return null;
  return (
    <Card className="p-4 space-y-2">
      {/* A craft with no alternatives keeps the words it always had. "Slots" is the precise term
          but it is only worth teaching to someone who has just made a slot mean something — and a
          free slot is exactly that, so it switches to the precise wording too.
          "named" is added only where a free slot makes "2 mods" ambiguous about whether the free
          one counts; a craft with alternatives alone keeps the sentence it has always had. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">
          {targets.length === slots.length && freeSlots === 0
            ? t('Target item ({v0} mod{v1})', { v0: targets.length, v1: targets.length !== 1 ? 's' : '' })
            : t('Target item ({v0} slot{v1}, ', { v0: slots.length + freeSlots, v1: slots.length + freeSlots !== 1 ? 's' : '' })
              + t('{v0} mod{v1}{v2})', { v0: targets.length, v1: targets.length !== 1 ? 's' : '', v2: freeSlots > 0 ? ' named' : '' })}
        </h3>
        {/* The item as it stands in the list, before any solve: what it goes for, ready made. Not for a
            craft counted in what drops — a starter recipe is the weapon a player makes without trading. */}
        {engine && targets.length > 0 && !craftFound && (
          <GearTradeLink
            data={engine.data} league={priceBasis(engine).league} baseId={baseId}
            slots={slotsOfTargets(targets)} rarity="nonunique" label="the target item"
          />
        )}
      </div>
      {/* Two "gain as extra" targets are already legal — different families — so this unlocks
          nothing; it says what a rune would make of them, which nobody would otherwise think of. */}
      {engine && (
        <RuneHint
          data={engine.data} baseId={baseId} targets={targets}
          prices={engine.prices.currency} rates={priceBasis(engine).rates}
        />
      )}
      {addingTo !== null && (
        <p className="flex flex-wrap items-center gap-2 rounded-md border border-sky-500/50 bg-sky-500/10 px-2 py-1.5 text-[11px] text-sky-700 dark:text-sky-300">
          <span>{t('Pick a mod above to add as an')} <strong>{t('alternative')}</strong> {t('— the slot is filled by whichever one lands.')}</span>
          <button
            onClick={() => setAddingTo(null)}
            className={`underline ${FOCUS_RING}`}
          >{t('Cancel')}</button>
        </p>
      )}
      <div className="space-y-2">
        {/* Rendered by SLOT, not by target: a slot with alternatives is one position on the item
            and has to read as one, or a three-way choice looks like three mods you must all get. */}
        {slots.map((slot) => {
          const key = slot.id === undefined ? `solo-${targets[slot.members[0]!]!.modId}` : `slot-${slot.id}`;
          const isGroup = slot.members.length > 1;
          const rows = slot.members.map((memberIndex) => {
          const row = targets[memberIndex]!;
          const mod = modById.get(row.modId);
          if (!mod) return null;
          const isFractured = fractured.has(row.modId);
          const canFracture = mod.source === 'normal'; // only a rollable mod can be pre-carved on the base
          const isPinned = pinned.has(row.modId) || isFractured; // a carved mod is pinned by definition
          return (
            <div key={row.modId} className={`flex flex-wrap items-center gap-2 rounded-md border px-2 py-1.5 ${isFractured ? 'border-amber-500/60 bg-amber-500/10' : 'border-border/60'}`}>
              <Badge variant={mod.type === 'prefix' ? 'default' : 'secondary'} className="text-[10px]">
                {mod.type === 'prefix' ? t('P') : t('S')}
              </Badge>
              <span className="flex-1 min-w-40 text-sm">
                {/* Resolved against the tier chosen on THIS row, the same as the Item tab. The
                    picker list above deliberately keeps its `#`: no tier has been chosen there,
                    so a number would be a claim about a roll the reader has not asked for. */}
                {modTextAtTier(mod, row.tierDisplay)}
                {mod.source === 'essence' && (
                  <span className="ml-1.5 rounded bg-purple-500/15 px-1 text-[10px] text-purple-600 dark:text-purple-300">{t('essence-only')}</span>
                )}
                {mod.source === 'desecrated' && (
                  <span className="ml-1.5 rounded bg-rose-500/15 px-1 text-[10px] text-rose-600 dark:text-rose-300">{t('desecrated')}</span>
                )}
                {isFractured && <span className="ml-1.5 rounded bg-amber-500/20 px-1 text-[10px] text-amber-700 dark:text-amber-300">{t('fractured')}</span>}
              </span>
              <select
                className={selectCls}
                value={row.tierDisplay}
                disabled={isFractured}
                onChange={(e) => patchTarget(row.modId, { tierDisplay: Number(e.target.value) })}
                aria-label={t('{v0} for {v1}', { v0: mod.source === 'essence' ? 'Essence level' : 'Target tier', v1: mod.text })}
                title={mod.source === 'essence' ? t('Essence level (fixes value, ilvl gate, and price)') : t('Target tier (or better)')}
              >
                {mod.tiers.map((ti) => (
                  <option key={ti.display} value={ti.display}>{ti.label}</option>
                ))}
              </select>
              {canFracture && (() => {
                // Locking a new fracture is blocked while an essence is in the craft (incompatible
                // starts); an already-locked one can still be unlocked to resolve the conflict.
                const lockBlocked = !isFractured && regularEssenceUsed;
                const why = lockBlocked
                  ? 'Can’t fracture with an essence in the craft — an essence needs a Magic start, a fracture forces a Rare'
                  : isFractured ? 'Fractured (carved on the base) — click to unlock'
                  : 'Mark as already fractured on the base (locked; the craft starts from a Rare holding it)';
                // A disabled control can't be focused, so its reason has to exist as text elsewhere.
                const whyId = lockBlocked ? `why-fracture-${row.modId}` : undefined;
                return (
                  <>
                    {whyId && <span id={whyId} className="sr-only">{why}</span>}
                    <button
                      onClick={() => toggleFractured(row.modId)}
                      disabled={lockBlocked}
                      aria-pressed={isFractured}
                      aria-label={t('Fractured on the base: {v0}', { v0: mod.text })}
                      {...(whyId ? { 'aria-describedby': whyId } : {})}
                      className={`px-0.5 ${FOCUS_RING} ${isFractured ? 'text-amber-500' : 'text-muted-foreground hover:text-amber-500'} ${lockBlocked ? 'opacity-30 cursor-not-allowed' : ''}`}
                      title={why}
                    >
                      <span aria-hidden="true">{isFractured ? '🔒' : '🔓'}</span>
                    </button>
                  </>
                );
              })()}
              {/* A pin only BITES in the budget search, but it stays togglable without a budget so the
                  craft can be set up in either order. Hiding it meant typing a budget, pinning, then
                  clearing the budget silently stranded the pins: still stored, no longer visible or
                  reachable. The title carries the state instead — the control is honest about being
                  dormant rather than absent. */}
              {isFractured && (
                <span id={`why-pin-${row.modId}`} className="sr-only">
                  {t('A fractured mod is already locked, so it’s never relaxed')}</span>
              )}
              <button
                onClick={() => !isFractured && togglePinned(row.modId)}
                disabled={isFractured}
                aria-pressed={isPinned}
                aria-label={t('Pin as non-negotiable: {v0}', { v0: mod.text })}
                {...(isFractured ? { 'aria-describedby': `why-pin-${row.modId}` } : {})}
                className={`px-0.5 ${FOCUS_RING} ${isPinned ? 'opacity-100' : 'opacity-40 hover:opacity-100'} ${isFractured ? 'cursor-not-allowed' : ''}`}
                title={isFractured
                  ? t('A fractured mod is already locked, so it’s never relaxed')
                  : isPinned
                    ? t('Pinned — {pinEffect}. Click to unpin.', { pinEffect: pinEffect })
                    : t('Pin as non-negotiable: {pinEffect}', { pinEffect: pinEffect })}
              >
                <span aria-hidden="true">📌</span>
              </button>
              <button
                onClick={() => removeTarget(row.modId)}
                className={`text-muted-foreground hover:text-destructive px-1 ${FOCUS_RING}`}
                aria-label={t('Remove {v0} from the target', { v0: mod.text })}
                title={t('Remove')}
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          );
          });
          /* An "or" invitation belongs on every slot — the affordance IS the discovery, and a
             control that only appeared on slots already grouped could never be found. */
          const orButton = (
            <button
              onClick={() => startAlternative(slot.members[0]!)}
              className={`shrink-0 rounded border border-dashed border-border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground hover:border-foreground/50 ${FOCUS_RING}`}
              title={t('Add an alternative: this slot is filled by whichever of its mods lands, so you don’t have to pick one')}
            >
              <span aria-hidden="true">⊕ </span>{t('or…')}</button>
          );
          if (!isGroup) {
            return (
              <div key={key} className="flex items-center gap-2">
                <div className="flex-1 min-w-0">{rows}</div>
                {orButton}
              </div>
            );
          }
          return (
            <div key={key} className="rounded-md border border-sky-500/40 bg-sky-500/5 p-1.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  {t('Any one of')}</span>
                {orButton}
              </div>
              {rows}
              {mixedTierAlternatives(slot, targets, modById) && (
                /* A PLANNER note, not a game rule: the craft is legal and the answer identical.
                   Same-family alternatives merge whatever tiers you ask of them; different-family
                   ones can only be folded together while they are indistinguishable, and a
                   different tier is the one difference the player controls. */
                <p className="px-0.5 text-[11px] text-muted-foreground">{MIXED_TIER_NOTE}</p>
              )}
            </div>
          );
        })}
        {/* Last, because a free slot is what you have NOT decided — reading the named positions
            first and "and one more, whatever" after is the order the player thinks in. */}
        <FreeSlotRows spare={spare} onRemove={(side) => setSpare(withSpare(spare, side, -1))} />
      </div>
      {/* Its second half compares the step-by-step plans with the true expected cost: neither is drawn
          for a craft counted in what drops, so it says only what a free slot is. */}
      <FreeSlotNote spare={spare} fromWhite={fractured.size === 0 && !craftFound} />
      {slots.some((sl) => sl.members.length > 1) && (
        /* Answered honestly rather than left to be discovered: an alternative eases ONE slot, so a
           target with six of them gains far less than a small one. Measured on Wands from white —
           a three-way slot took a 4-slot craft 62% cheaper and a 6-slot craft 23% cheaper. */
        <p className="text-[11px] text-muted-foreground">
          {t('⊕ An alternative slot is filled by whichever of its mods lands, so it never costs you a choice. It eases ')}<strong>{t('one')}</strong> {t('slot, though — expect a bigger saving on a short target than on a full six-mod one.')}</p>
      )}
      {essenceFractureConflict && (
        <p className="rounded-md border border-amber-500/50 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
          {t('⚠ This craft can’t be planned: a regular')} <strong>{t('essence')}</strong> {t('needs a')} <strong>{t('Magic')}</strong> {t('item, but a ')}<strong>{t('fractured')}</strong> {t('mod makes the craft start from a ')} <strong>{t('Rare')}</strong>{t('. Unlock the fractured mod (🔒→🔓) or remove the essence-only mod. To end up with a fractured mod, craft the item from white first, then fracture it — that last step doesn’t change this plan’s odds.')}</p>
      )}
      {regularEssenceUsed && (
        <p className="text-[11px] text-muted-foreground">
          {t('Essence-only mods can only be applied by an essence (on a Magic item, turning it Rare). The level you pick fixes the value, its item-level gate, and the essence’s price — so the target must also include at least one rollable mod for the essence to land on.')}</p>
      )}
      {/* The pin's only other explanation is a tooltip — which touch never shows, and a screen reader
          only reaches on focus. So this line is always visible: the problem is discovery, not recall.
          It states the TRADE-OFF rather than just the mechanic, because the obvious-looking default
          (pin everything) is the one setting that breaks the panel: all three relaxation moves skip a
          pinned slot, so a fully pinned target collapses the frontier to the exact item alone. */}
      <p className="text-[11px] text-muted-foreground">
        {t('📌 Pins a mod as')} <strong>{t('non-negotiable')}</strong>{t('. Given a budget, the search relaxes, swaps or drops ')}<strong>{t('unpinned')}</strong> {t('mods to find something you can actually afford — so pin only what you’d never trade away. Pin everything and there’s nothing left for it to search.')}</p>
      {fractured.size > 0 && (
        <p className="text-[11px] text-muted-foreground">
          {t('🔒 Fractured mods are treated as already carved on the base — the plan starts from a Rare holding them and rolls the rest around them (using the keep-your-item cost model). They’re never rerolled and are excluded from what an Annulment / Chaos can hit.')}</p>
      )}
      {desecratedUsed && (
        <p className="text-[11px] text-muted-foreground">
          <span className="text-rose-600 dark:text-rose-300">{t('desecrated')}</span> {t('mods are added by a Desecration. A bone offers ')}<strong>{t('three')}</strong> {t('modifiers and you keep one — you can’t decline, so if all three are bad you still take one.')}{' '}
          {bossTargetable ? (
            <>{t('The boss omen that targets this mod narrows each of the three to a count-uniform 1-in-N over that boss’s pool (weights are unknown, so this is an approximation).')}</>
          ) : (
            <>{t('The boss omens are')} <strong>{t('Weapon or Jewellery only')}</strong>{t(', so on this base the draw can’t be narrowed — and it isn’t over desecrated mods alone, since')}{' '}
            <strong>{t('ordinary mods sit in the same pool')}</strong>{t('. On a Body Armour the desecrated mod you asked for turns up in the offer about ')}<strong>{t('1 time in 45')}</strong>{t('; you are only stuck with a desecrated mod you didn’t want when all three are, about 1 in 3,300.')}</>
          )}
          {normalTargets < 3 && fractured.size === 0 && (
            <> {t('From scratch, a Desecration needs a Rare first, so include')} <strong>{t('3 rollable mods')}</strong> {t('(or start from an item) — otherwise this search comes back empty. (In game you could instead roll three throwaway mods and annul them off; the planner doesn’t look for that.)')}</>
          )}
        </p>
      )}
    </Card>
  );
};

export default LabTargets;
