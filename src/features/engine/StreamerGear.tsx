import { modName } from '../../i18n/gameTerms.ts';
import { elementWord, runeCaveat, runeLabel } from '../../lib/runeWords.ts';
import React, { useEffect, useMemo, useState } from 'react';
import type { PatchData } from '../../../packages/engine/src/types.ts';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import {
  loadStreamers, readGear, placedCount, goalCount,
  type GearReading, type StreamerFile, type StreamerItem,
} from '../../lib/streamerGear';
import type { CraftGoal, ImportedItem } from '../../lib/engineTypes';
import { craftFromScratch, importToItem, useAsTarget } from '../../lib/importItem';
import { t } from '../../i18n/index.ts';
import { tx } from '../../i18n/tx.ts';

/**
 * "Streamer gear" — a tab for looking at items somebody actually built.
 *
 * The hard question in the Item tab is not how to type an item in, it is what a finished item is
 * supposed to LOOK like. A player who has never seen a six-mod endgame staff has no idea which
 * modifiers are worth wanting, and the pickers will not tell them. Real gear will.
 *
 * IT CRAFTS NOTHING ITSELF. It hands the item to one of the two planning tabs and switches there, so
 * there is one crafting surface rather than two that have to agree — and THREE ways to read the same
 * item, because they are genuinely different questions:
 *
 *   - **I own this** — it becomes the item you hold, and the tab plans from it.
 *   - **Craft it from scratch** — its modifiers become targets on a white base of the same kind.
 *   - **Aim at it** — its modifiers become the target while YOUR item stays put, which is the
 *     "I already have two of these six, what now?" question.
 *
 * THE TWO GOAL ROUTES SEND `goal`, NOT `item`, AND ON ONE REAL ITEM THOSE DIFFER. A staff carrying
 * two `Gain as Extra Fire` cannot be held by this planner — one family, twice — but it is perfectly
 * craftable: roll fire AND cold or lightning, then socket a Passion of Aldur, which converts it. Sending
 * the five-modifier version would have quoted a cheaper craft for an item nobody owns.
 *
 * IT IS A SNAPSHOT, AND IT SAYS SO. The resolving happened in a periodic job (`tools/streamers/`),
 * because it needs a column the browser's copy of the mod data does not carry; what ships is the
 * answer. So this shows the date and never claims to be live.
 *
 * IT NAMES WHAT IT LEFT OFF, EVERY TIME. `readGear` returns a sentence per dropped modifier and all
 * of them are printed. An item that silently differs from the streamer's is the failure mode worth
 * designing against: the plan would be for an item nobody owns, and nothing on screen would say so.
 */

const selectCls =
  'h-8 rounded-md border border-input bg-background px-2 text-xs ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring';

/** One modifier of the selected item, as the character holds it. */
const ModLine: React.FC<{ data: PatchData; modId: string; tier: number; fractured: boolean; desecrated: boolean; sanctified: boolean }> =
  ({ data, modId, tier, fractured, desecrated, sanctified }) => (
    <li className="flex flex-wrap items-baseline gap-x-2">
      <span className="text-[11px]">{modName(modId, data.mods.get(modId)?.text ?? modId)}</span>
      <span className="text-[10px] text-muted-foreground">{t('T')}{tier}</span>
      {fractured && <span className="text-[10px] text-amber-300">{t('🔒 fractured')}</span>}
      {desecrated && <span className="text-[10px] text-purple-300">{t('💀 desecrated')}</span>}
      {sanctified && (
        <span
          className="text-[10px] text-sky-300"
          title={t('Sanctified — this rolled higher than the modifier can normally reach, so it is read as the best tier.')}
        >
          {t('✨ sanctified')}</span>
      )}
    </li>
  );

/** The three routes out of this tab, injectable so a test can watch them without a workspace. */
export interface GearRoutes {
  readonly own: (it: ImportedItem) => void;
  readonly scratch: (goal: CraftGoal) => void;
  readonly aim: (goal: CraftGoal) => void;
}

export const DEFAULT_ROUTES: GearRoutes = {
  own: importToItem, scratch: craftFromScratch, aim: useAsTarget,
};

const StreamerGear: React.FC<{ data: PatchData; routes?: GearRoutes }> = ({ data, routes = DEFAULT_ROUTES }) => {
  const [file, setFile] = useState<StreamerFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [who, setWho] = useState(0);
  const [pick, setPick] = useState<number | null>(null);

  // The gear file is its own request, made when this tab is first shown — a player who never opens it
  // does not download it.
  useEffect(() => {
    let live = true;
    void loadStreamers().then(
      (f) => { if (live) setFile(f); },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, []);

  const character = file?.characters[who];
  const item: StreamerItem | undefined = pick === null ? undefined : character?.items[pick];
  const reading: GearReading | null = useMemo(
    () => (item ? readGear(data, item) : null),
    [data, item],
  );
  const blocked = reading?.blocked !== undefined;
  const skipped = character?.skipped ?? [];
  const uniques = skipped.filter((s) => s.rarity === 'Unique');
  const unread = skipped.filter((s) => s.rarity !== 'Unique');

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <h3 className="text-sm font-bold">{t('Gear other people are wearing')}</h3>
        <p className="text-[11px] text-muted-foreground">
          {tx("Pick an item to see how it was built, then load it into <0>I have an item</0> and plan from there — what to keep, what to re-roll, and what it would cost to finish.", [<strong key="0">{null}</strong>])}</p>
        {/* Each clause here is a true, current limitation — keep it that way. When one is fixed, delete
            its clause rather than leaving a caveat that no longer applies. */}
        <p className="rounded border border-amber-500/40 bg-amber-500/5 px-2 py-1.5 text-[11px] text-amber-300">
          {tx("<0>Beta — still being finished.</0> A handful of streamers for now, and their gear is a snapshot refreshed every week rather than live. A few item bases aren’t in this app’s data yet, so those items can’t be read, and a Sanctified roll counts as the best normal tier, so that item really cost more. The tab always says what it left out.", [<strong key="0">{null}</strong>])}</p>

        {failed && (
          <p className="text-[11px] text-amber-300">
            {t('Couldn’t load the gear file. Everything else in the app still works.')}</p>
        )}
        {!file && !failed && <p className="text-[11px] text-muted-foreground">{t('Loading gear…')}</p>}

        {file && character && (
          <>
            <p className="text-[11px] text-muted-foreground">
              {tx("Read from public {v} on <0>{v2}</0> — a snapshot, not live.", [<strong key="0">{null}</strong>], { v: file.source, v2: file.updated })}</p>

            {file.characters.length > 1 && (
              <label className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('Character')}</span>
                <select
                  className={selectCls}
                  value={who}
                  onChange={(e) => { setWho(Number(e.target.value)); setPick(null); }}
                >
                  {file.characters.map((c, i) => (
                    <option key={c.profile} value={i}>{c.character} — {c.className}</option>
                  ))}
                </select>
              </label>
            )}

            <p className="text-xs">
              <strong>{character.character}</strong>
              <span className="text-muted-foreground">
                {' '}· {character.className} {t('· level')} {character.level} · {character.league}
              </span>
            </p>

            <ul className="flex flex-wrap gap-1">
              {character.items.map((it, i) => (
                <li key={`${it.slot}-${it.name}`}>
                  <button
                    type="button"
                    onClick={() => setPick(pick === i ? null : i)}
                    aria-pressed={pick === i}
                    className={`rounded border px-2 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      pick === i ? 'border-primary bg-primary/10' : 'border-border/60 hover:border-border'
                    }`}
                  >
                    <span className="text-muted-foreground">{it.slot}</span> {it.name}
                  </button>
                </li>
              ))}
            </ul>

            {/* Whole items, held to the same rule as modifiers: nothing this character wears is left
                off without a sentence. Uniques are counted — none is craftable. Rares are NAMED, because
                each one is a gap in this app's data rather than anything about the item. */}
            {skipped.length > 0 && (
              <div className="text-[11px] text-muted-foreground">
                <strong>{t('Not shown:')}</strong>
                {uniques.length > 0 && (
                  <> {t(' {v} Unique — a Unique can’t be crafted.', { v: uniques.length })}</>
                )}
                {unread.length > 0 && (
                  <>
                    {t(' {v} Rare this app can’t read yet:', { v: unread.length })}<ul className="ml-4 list-disc">
                      {unread.map((s) => <li key={`${s.slot}-${s.name}`}>{s.name} ({s.slot}) — {s.reason}</li>)}
                    </ul>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </Card>

      {item && reading && (
        <Card className="p-4 space-y-2">
          <p className="text-xs">
            <strong>{item.name}</strong>
            <span className="text-muted-foreground"> · {item.baseName} {t('· ilvl')} {item.level}</span>
          </p>

          <ul className="space-y-0.5">
            {item.mods.map((m, i) => (
              <ModLine
                key={`${m.modId}-${i}`}
                data={data}
                modId={m.modId}
                tier={m.tierDisplay}
                fractured={m.fractured}
                desecrated={m.desecrated}
                sanctified={m.sanctified}
              />
            ))}
          </ul>

          {/* Every omission, always. This is the tab's whole claim to being trustworthy. */}
          {reading.omitted.map((o) => (
            <p key={o} className="text-[11px] text-amber-300">{o}</p>
          ))}
          {reading.blocked && <p className="text-[11px] text-amber-300">{reading.blocked}</p>}

          <p className="text-[11px] text-muted-foreground pt-1">
            {reading.blocked
              ? t('Nothing to take from this one — it is finished.')
              : reading.omitted.length === 0
                ? t('All {v0} modifiers come across.', { v0: placedCount(reading) })
                : t('{v0} of {v1} modifiers come across as the item you hold, for the reasons above.', { v0: placedCount(reading), v1: placedCount(reading) + reading.omitted.length })}
          </p>

          {/* The craft that actually produces this item, when it is not the item itself. Printed
              BEFORE the buttons, because it changes what two of the three of them do. */}
          {reading.rune && (
            <p className="rounded border border-sky-500/40 bg-sky-500/5 px-2 py-1.5 text-[11px] text-sky-200">
              {tx("<0>This one was made with a rune.</0> It holds two modifiers of one family, which no amount of currency can roll — so the craft aims at <1>{v} cross-family modifiers</1> ({v2}) and finishes by socketing a <2>{v3}</2>, which converts them all to {v4}.<3> Craft this from scratch</3> and <4>I have some of these</4> plan that craft; <5>I own this one</5> loads the {v5} this planner can hold.<6/>{v6}", [<strong key="0">{null}</strong>, <strong key="1">{null}</strong>, <strong key="2">{null}</strong>, <em key="3">{null}</em>, <em key="4">{null}</em>, <em key="5">{null}</em>, <br key="6" />], { v: goalCount(reading), v2: reading.rune.converts.join(t(', ')), v3: runeLabel(reading.rune.rune), v4: elementWord(reading.rune.element), v5: placedCount(reading), v6: runeCaveat(reading.rune.rune, reading.rune.element) })}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => routes.scratch(reading.goal)} disabled={blocked}>
              {t('Craft this from scratch →')}</Button>
            <Button size="sm" variant="outline" onClick={() => routes.aim(reading.goal)} disabled={blocked}>
              {t('I have some of these →')}</Button>
            <Button size="sm" variant="outline" onClick={() => routes.own(reading.item)} disabled={blocked}>
              {t('I own this one →')}</Button>
          </div>
          {/* Which tab each lands on, and what it does to work already on that tab. Three buttons that
              all say "→" and none of which says where is how a player loses a craft they had set up. */}
          <ul className="text-[11px] text-muted-foreground space-y-0.5">
            <li>{tx("<0>Craft this from scratch</0> — plans it on a white {v} from nothing, on<1>Plan from scratch</1>, and ranks the items you could buy instead with some of these already on, with the route from each.", [<strong key="0">{null}</strong>, <em key="1">{null}</em>], { v: item.baseName })}</li>
            {/* `{' '}` is load-bearing: JSX drops whitespace between an element and text across a
                line break, and this rendered as "I have an itemand leaves" in the browser. */}
            <li>{tx("<0>I have some of these</0> — makes it the target on <1>I have an item</1> and leaves your own item alone, so the plan covers only what you are missing.", [<strong key="0">{null}</strong>, <em key="1">{null}</em>])}</li>
            <li>{tx("<0>I own this one</0> — puts it on <1>I have an item</1> as the item you hold, replacing what is there.", [<strong key="0">{null}</strong>, <em key="1">{null}</em>])}</li>
          </ul>
        </Card>
      )}
    </div>
  );
};

export default StreamerGear;
