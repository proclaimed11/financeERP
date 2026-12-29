/**
 * ==========================================================================================
 *  STAT FOOTER: the row of figures in a chart card (e.g. Revenue, Receivables, Expenses...)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link FooterStat}: one figure: a value and a label, plus a change arrow or a short coloured note
 *   2. {@link StatFooter}: with groups (e.g. Cash in | Cash out) each group is a white card with its name as a dark
 *      heading and its white icon on a bold gradient tile ({@link IconTile}), its name on top and its figures in equal columns; without groups the figures sit in one row. Phones:
 *      the panels stack, two figures per line. An optional caption goes underneath
 *   3. {@link Figure}: one figure, left-aligned: a quiet label, the amount, then its change or note
 *      ({@link TopLine}): the marker and number in colour, the words in grey ("▲ 4.2% vs last month", "6.35M overdue")
 *   4. {@link bigShort}: amounts from 1 billion are shortened like the stat widgets (1.25B), smaller ones stay full
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import type { CSSProperties } from 'react'
import { AppIcon } from '../appIcon'

// #region Shapes

/** One figure in the row. */
export type FooterStat = {
  label: string
  value: string
  /** change vs the previous period, in percent (or points when `unit` is 'pts') */
  change?: number
  /** what the change is compared with, shown after it in grey, e.g. 'vs last month' */
  vs?: string
  /** what the change is measured in, default '%' */
  unit?: '%' | 'pts'
  /** 'good' = green when it goes up, 'bad' = red when it goes up, 'neutral' = never coloured */
  upIs?: 'good' | 'bad' | 'neutral'
  /** instead of a change: a short note, e.g. { text: '6.35M overdue', tone: 'risk' } */
  note?: { text: string; tone: 'risk' | 'attention' | 'good' }
  /** which group it belongs to (e.g. 'in' = cash in, 'out' = cash out); see StatFooter's groups */
  group?: string
}

/** A group heading: its name, the colour of its line in the chart, and an optional icon (e.g. 'arrow-up'; a dot when left
    out). iconColor paints just the icon a fixed colour (e.g. always green for Cash in, whatever the theme). */
export type StatGroup = { key: string; name: string; color: string; icon?: string; iconColor?: string }

/** The props of the row. */
type StatFooterProps = {
  stats: FooterStat[]
  /** small caption under the row, e.g. "Change compared with last month" */
  caption?: string
  /** headings over the figures (e.g. Cash in over Revenue and Receivables), coloured like the chart's lines */
  groups?: StatGroup[]
}

/** A change smaller than this counts as no change. */
const FLAT_BELOW = 0.5

/** All figures in one line on wide screens (full class names, so Tailwind can find them). */
const WIDE_COLS: Record<number, string> = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' }

/** "1,250,000,000" -> "1.25B"; below 1 billion it stays in full (same rule as the stat widgets). */
const bigShort = (text: string) => {
  const n = Number(text.replace(/,/g, ''))
  const abs = Math.abs(n)
  if (!Number.isFinite(n) || abs < 1e9) return text
  const [size, unit] = abs >= 1e12 ? [1e12, 'T'] : [1e9, 'B']
  return (n / size).toFixed(2).replace(/\.?0+$/, '') + unit
}

/** The group's marker: its icon in the group colour, or a small dot. */
function Marker({ group, size }: { group?: StatGroup; size: number }) {
  if (!group) return null
  if (group.icon) {
    return (
      <span className="inline-flex shrink-0" style={{ color: group.iconColor ?? group.color }}>
        <AppIcon name={group.icon} size={size} strokeWidth={2.5} />
      </span>
    )
  }
  return <span className="shrink-0 rounded-full" style={{ backgroundColor: group.color, width: size / 2, height: size / 2 }} />
}

/** A group's icon in white on a bold rounded tile, a diagonal gradient of its colour (like the Quick Actions icons). */
function IconTile({ group }: { group: StatGroup }) {
  const c = group.iconColor ?? group.color
  return (
    <span
      className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] text-white"
      style={{
        background: `linear-gradient(135deg, color-mix(in srgb, ${c} 70%, white) 0%, ${c} 100%)`,
        boxShadow: `0 2px 5px color-mix(in srgb, ${c} 35%, transparent)`,
      }}
    >
      <AppIcon name={group.icon ?? 'circle'} size={13} strokeWidth={2.75} />
    </span>
  )
}

/** The colour of each note tone (text only, no background). */
const NOTE_INK = { risk: 'text-red-500', attention: 'text-amber-500', good: 'text-green-500' }

/** The colour of a change: green when good, red when bad, grey when flat or neutral. */
function tone(direction: 'up' | 'down' | 'flat', upIs: FooterStat['upIs']) {
  if (direction === 'flat' || upIs === 'neutral') return 'text-gray-400'
  const good = (direction === 'up') === (upIs !== 'bad')
  return good ? 'text-green-500' : 'text-red-500'
}

/** The shared look of the small line under an amount. */
const SMALL_LINE = 'inline-flex max-w-full items-center gap-1 truncate text-[11px] font-medium'

/** A group's columns on wide screens (full class names, so Tailwind can find them). */
const GROUP_COLS: Record<number, string> = { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' }

// #endregion

// #region Row

/** A small solid triangle pointing up or down (the change marker, like ▲ / ▼). */
function Caret({ up }: { up: boolean }) {
  return (
    <svg width="8" height="7" viewBox="0 0 8 7" aria-hidden="true" className={up ? '' : 'rotate-180'}>
      <path d="M4 0 8 7H0Z" fill="currentColor" />
    </svg>
  )
}

/** The line under an amount: the marker and number in colour, the words after them in grey. */
function TopLine({ s }: { s: FooterStat }) {
  if (s.note) {
    // "6.35M overdue": the first word (the amount) in colour, the rest grey
    const [lead, ...rest] = s.note.text.split(' ')
    return (
      <span className={`${SMALL_LINE} text-slate-400`}>
        <span className={`inline-flex shrink-0 items-center gap-1 ${NOTE_INK[s.note.tone]}`}>
          <AppIcon name={s.note.tone === 'good' ? 'circle-check' : 'triangle-alert'} size={11} />
          {lead}
        </span>
        {rest.length > 0 && <span className="truncate">{rest.join(' ')}</span>}
      </span>
    )
  }
  if (s.change === undefined) return <div className="h-[18px]" />
  const direction = Math.abs(s.change) < FLAT_BELOW ? 'flat' : s.change > 0 ? 'up' : 'down'
  return (
    <span className={`${SMALL_LINE} text-slate-400`}>
      <span className={`inline-flex shrink-0 items-center gap-1 ${tone(direction, s.upIs ?? 'good')}`}>
        {direction === 'up' && <Caret up />}
        {direction === 'down' && <Caret up={false} />}
        {direction === 'flat' ? '0' : Math.abs(s.change).toFixed(1)}
        {s.unit ?? '%'}
      </span>
      {s.vs && <span className="truncate">{s.vs}</span>}
    </span>
  )
}

/** One figure, left-aligned: a quiet label, the amount, then its change or note. */
function Figure({ s, marker }: { s: FooterStat; marker?: StatGroup }) {
  return (
    <div className="min-w-0 py-1">
      <div className="flex items-center gap-1 truncate text-[10.5px] font-medium uppercase tracking-wide text-slate-400">
        {/* on phones a panel's name can scroll away, so the group's small marker sits before each label */}
        {marker && (
          <span className="inline-flex lg:hidden">
            <Marker group={marker} size={11} />
          </span>
        )}
        {s.label}
      </div>
      {/* "TZS 36,800,000": the TZS small and grey (as on the stat widgets), the number in full size */}
      <div className="mt-0.5 flex items-baseline gap-1 truncate text-[15px] font-semibold text-[#3a4556]">
        {s.value.startsWith('TZS ') ? (
          <>
            <span className="text-[10px] font-semibold tracking-wide text-slate-400">TZS</span>
            <span className="truncate">{bigShort(s.value.slice(4))}</span>
          </>
        ) : (
          s.value
        )}
      </div>
      <div className="mt-1">
        <TopLine s={s} />
      </div>
    </div>
  )
}

/** The row of figures. */
export function StatFooter({ stats, caption, groups = [] }: StatFooterProps) {
  // the figures in a row of the same group become one heading (wide screens), e.g. Cash in over the first two
  const runs: { group: StatGroup; count: number }[] = []
  for (const st of stats) {
    const g = groups.find((x) => x.key === st.group)
    if (!g) continue
    const lastRun = runs[runs.length - 1]
    if (lastRun && lastRun.group.key === g.key) lastRun.count++
    else runs.push({ group: g, count: 1 })
  }
  const headed = runs.length > 0 && runs.reduce((n, r) => n + r.count, 0) === stats.length

  return (
    <div className="w-full">
      {headed ? (
        // one softly tinted panel per group, raised like a card with a soft shadow, as wide as its share of the
        // figures (wide screens); stacked on phones
        <div className="flex flex-col gap-3 lg:flex-row">
          {runs.map((r, ri) => {
            const start = runs.slice(0, ri).reduce((n, x) => n + x.count, 0)
            const mine = stats.slice(start, start + r.count)
            return (
              <div
                key={r.group.key}
                // white card with its icon and name as a dark heading
                style={{ '--span': r.count } as CSSProperties}
                className="min-w-0 overflow-hidden rounded-lg border border-slate-100 bg-white shadow-[0_1px_6px_rgba(76,87,125,0.08)] lg:[flex:var(--span)_1_0%]"
              >
                <div className="flex items-center gap-2 px-3 pt-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                  <IconTile group={r.group} />
                  {r.group.name}
                </div>
                <div className={`grid grid-cols-2 gap-x-4 px-3 py-1.5 ${GROUP_COLS[r.count] ?? 'lg:grid-cols-3'}`}>
                  {mine.map((s) => (
                    <Figure key={s.label} s={s} marker={r.group} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        // no groups: the figures side by side with a faint line between them
        <div className={`grid grid-cols-2 ${WIDE_COLS[stats.length] ?? 'lg:grid-cols-4'}`}>
          {stats.map((s, i) => (
            <div key={s.label} className={`min-w-0 px-3 ${i > 0 ? 'lg:border-l lg:border-gray-100' : ''} ${i % 2 === 1 ? 'border-l border-gray-100' : ''}`}>
              <Figure s={s} />
            </div>
          ))}
        </div>
      )}
      {caption && <div className="mt-2 text-center text-[11px] text-gray-400">{caption}</div>}
    </div>
  )
}

// #endregion
