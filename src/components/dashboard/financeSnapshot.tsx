/**
 * ==========================================================================================
 *  FINANCE SNAPSHOT: the dashboard's summary widgets (Business Health, Cash in, Cash out)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link SnapshotTile}: the dashboard passes only the figures the role may see
 *   2. {@link SummaryCard}: one widget: a coloured top bar, a white header (dark title, short note, tinted icon
 *      badge), then its figures side by side, split by thin vertical lines
 *   3. {@link MiniFigure}: one figure: its name (hover it for a plain-English meaning), then "TZS" and the amount
 *      (sized by importance), then a small note
 *   4. {@link TrendLine}: the note, e.g. "▲ 8.6% vs last month" or "6,350,000 overdue", coloured good / bad
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { Tooltip } from '@mantine/core'
import { AppIcon } from '../appIcon'

// #region Types

/** One figure of a widget. */
export type SnapshotTile = {
  key: string
  label: string
  /** the exact amount in TZS, shown in full (e.g. 36,800,000) */
  amount: number
  /** 'bad' paints the amount red (e.g. a loss); otherwise it stays dark */
  valueTone?: 'good' | 'bad'
  /** a percent change, e.g. { value: 8.6, label: 'vs last month' }; upIs 'bad' turns a rise red,
   *  'neutral' keeps it grey either way (e.g. expenses: spending more is not always bad) */
  change?: { value: number; label: string; upIs?: 'good' | 'bad' | 'neutral' }
  /** or a highlighted amount in TZS, e.g. { amount: 6350000, label: 'overdue', tone: 'risk' };
   *  tone 'good' is green news, e.g. { amount: 1850000, label: 'received today', tone: 'good' } */
  detail?: { amount: number; label: string; tone: 'risk' | 'attention' | 'good' }
  /** or a plain fact: a dark value, then grey words, e.g. { value: '2.0 months', label: 'of expenses covered' } */
  stat?: { value: string; label: string }
  /** plain grey words when there is no change, detail or stat */
  hint?: string
  /** a one-line plain-English meaning, shown when the mouse rests on the figure's name */
  info?: string
  /** how important the figure is, shown by size alone: 'hero' (Net profit, the largest), 'large' (Cash & bank) */
  size?: 'hero' | 'large'
}

// #endregion

// #region Pieces

/** 36800000 -> "36,800,000" (the full amount) */
const full = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 })

/** Text colours for good, bad and attention. */
const INK = { good: 'text-emerald-600', bad: 'text-red-600', attention: 'text-amber-600' }

/**
 * The amount's size and weight, by importance: the Business Health figures are larger and semi-bold (not heavy bold), the
 * Cash in / Cash out figures smaller and medium, so the step shows through size and a gentle change in weight.
 */
const AMOUNT = {
  hero: 'text-[24px] font-bold leading-8',
  large: 'text-[20px] font-bold leading-8',
  normal: 'text-[18px] font-medium leading-8',
}

/**
 * A figure's name, in the theme colour (it follows Theme Settings): a deeper shade (75% colour, 25% black) so it
 * stays easy to read on white even with a light theme, and a paler dotted underline when it has a hint.
 */
const LABEL =
  'text-[13px] font-medium text-[color-mix(in_srgb,var(--app-brand)_75%,black)] decoration-[color-mix(in_srgb,var(--app-brand)_40%,white)]'

/**
 * The small line under a figure: a coloured change or amount, then grey words, always on one line (if space is
 * ever too tight, the grey words end in "…" instead of wrapping to a second line).
 */
function TrendLine({ tile }: { tile: SnapshotTile }) {
  if (tile.change) {
    const up = tile.change.value >= 0
    const upIs = tile.change.upIs ?? 'good'
    const good = up === (upIs === 'good')
    const ink = upIs === 'neutral' ? 'text-slate-600' : good ? INK.good : INK.bad
    return (
      <span className="flex min-w-0 items-center gap-x-1 whitespace-nowrap text-[11px]">
        <span className={`whitespace-nowrap font-semibold ${ink}`}>
          {/* screen readers say "up" / "down" instead of "black up-pointing triangle" */}
          <span aria-hidden="true">{up ? '▲' : '▼'}</span>
          <span className="sr-only">{up ? 'up' : 'down'}</span> {Math.abs(tile.change.value).toFixed(1)}%
        </span>
        <span className="truncate text-slate-500">{tile.change.label}</span>
      </span>
    )
  }
  if (tile.detail) {
    const tone = tile.detail.tone
    const ink = tone === 'risk' ? INK.bad : tone === 'good' ? INK.good : INK.attention
    return (
      <span className="flex min-w-0 items-center gap-x-1 whitespace-nowrap text-[11px]">
        <span className={`flex items-center gap-0.5 whitespace-nowrap font-semibold ${ink}`}>
          {/* a warning sign for risk / attention, a tick for good news */}
          <AppIcon name={tone === 'good' ? 'circle-check' : 'triangle-alert'} size={11} strokeWidth={2} />
          {full(tile.detail.amount)}
        </span>
        <span className="truncate text-slate-500">{tile.detail.label}</span>
      </span>
    )
  }
  if (tile.stat) {
    return (
      <span className="flex min-w-0 items-center gap-x-1 whitespace-nowrap text-[11px]">
        <span className="whitespace-nowrap font-semibold text-slate-700">{tile.stat.value}</span>
        <span className="truncate text-slate-500">{tile.stat.label}</span>
      </span>
    )
  }
  return <span className="text-[11px] text-slate-500">{tile.hint}</span>
}

/**
 * One figure (display only): its name, then "TZS" and the amount, then the small note. Every figure sits on plain
 * white like the rest of the page; only the amount's size says how important it is.
 */
function MiniFigure({ tile }: { tile: SnapshotTile }) {
  // amounts stay near-black (green is kept for "good news" notes); only a loss turns red. The two big Business Health
  // figures (Net profit, Cash & bank) keep their weight but use a soft grey (slate-500), so they look less heavy
  const ink = tile.valueTone === 'bad' ? 'text-red-600' : tile.size ? 'text-slate-500' : 'text-slate-900'
  return (
    <div className="min-w-0 px-4">
      {tile.info ? (
        // the name with a dotted underline: resting the mouse (or focusing it) shows what the figure means
        <Tooltip label={tile.info} withArrow multiline maw={240} openDelay={200} fz="xs">
          <span
            tabIndex={0}
            className={`block cursor-help truncate underline decoration-dotted underline-offset-[3px] outline-none ${LABEL}`}
          >
            {tile.label}
          </span>
        </Tooltip>
      ) : (
        <span className={`block truncate ${LABEL}`}>{tile.label}</span>
      )}
      <span className="mt-0.5 flex items-baseline gap-1 whitespace-nowrap">
        <span className="text-[10px] font-semibold text-slate-400">TZS</span>
        <span className={`tracking-tight ${AMOUNT[tile.size ?? 'normal']} ${ink}`}>{full(tile.amount)}</span>
      </span>
      <span className="mt-1.5 block">
        <TrendLine tile={tile} />
      </span>
    </div>
  )
}

// #endregion

// #region Widget

/** Figures side by side, by how many there are (full class names, so Tailwind can find them). */
const COLS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

/**
 * Each widget's colour (the theme colour, green for money coming in, muted rose for money going out): only the
 * thin top bar and the icon badge carry it, so titles and amounts stay calm and dark on every card.
 */
const TONES = {
  // badge: a bright gradient (lighter at the top left) with a white icon, so the icons pop like the Quick Actions ones
  brand: {
    bar: 'border-t-brand',
    badge: 'bg-linear-135 from-[color-mix(in_srgb,var(--app-brand)_65%,white)] to-brand',
  },
  in: { bar: 'border-t-emerald-500', badge: 'bg-linear-135 from-emerald-400 to-emerald-600' },
  // rose (not alarm red), so money going out stays bright without reading as an error
  out: { bar: 'border-t-rose-300', badge: 'bg-linear-135 from-rose-400 to-rose-600' },
}

/**
 * One summary widget, in its own card: a coloured top bar, a white header (title, short note, tinted icon badge),
 * then the figures side by side below it, split by thin vertical lines.
 */
export function SummaryCard({
  title,
  note,
  tone,
  icon,
  tiles,
  grow,
  className = '',
}: {
  title: string
  /** an icon in a small tinted badge at the top right, e.g. 'chart-pie' */
  icon?: string
  /** the small line under the title, saying what the card holds */
  note?: string
  /** the card's colour (top bar and icon badge) */
  tone: keyof typeof TONES
  tiles: SnapshotTile[]
  /** how much width it takes beside the other widgets (default: its number of figures) */
  grow?: number
  /** lets the dashboard place it */
  className?: string
}) {
  if (tiles.length === 0) return null
  return (
    <section
      // side by side (wide screens), each widget's width grows with its number of figures
      style={{ flexGrow: grow ?? tiles.length }}
      // a faint outline so the edges show, and a thin coloured accent bar along the top edge
      className={`flex min-w-0 flex-col overflow-hidden rounded-md border border-t-2 border-slate-200/80 ${TONES[tone].bar} bg-white shadow-card xl:basis-0 ${className}`}
    >
      {/* the header: pure white with a faint line underneath; dark title and grey note on the left, the icon in a
          bright badge on the right */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-white px-4 py-1.5">
        <div className="min-w-0">
          <h3 className="text-[16px] font-semibold leading-6 text-slate-800">{title}</h3>
          {note && <p className="truncate text-xs text-slate-500">{note}</p>}
        </div>
        {icon && (
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-white shadow-[0_2px_6px_rgba(15,23,42,0.15)] ${TONES[tone].badge}`}
          >
            <AppIcon name={icon} size={15} strokeWidth={1.75} />
          </span>
        )}
      </div>
      {/* the figures, side by side, a thin line between each */}
      <div className={`grid flex-1 divide-x divide-slate-200 pb-5 pt-4 ${COLS[tiles.length] ?? 'grid-cols-3'}`}>
        {tiles.map((tile) => (
          <MiniFigure key={tile.key} tile={tile} />
        ))}
      </div>
    </section>
  )
}

// #endregion
