/**
 * ==========================================================================================
 *  FINANCE SNAPSHOT: the receivables / payables figures inside the dashboard's Financial overview card
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link SnapshotTile}: the dashboard passes only the figures the role may see
 *   2. {@link FinanceSnapshot}: lays them out (stacked in a narrow column, or in a row), separated by thin lines
 *   3. {@link Tile}: one figure (display only): a coloured round icon, the label, the amount and a note
 *   4. {@link TrendLine}: "▲ 8.6% vs last month" or "6,350,000 overdue", coloured good / bad
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { Text } from '@mantine/core'
import { AppIcon } from '../appIcon'

// #region Types

/** One figure of the strip. */
export type SnapshotTile = {
  key: string
  label: string
  icon: string
  /** the round icon's colour, e.g. '#3ac47d' */
  color: string
  /** the exact amount in TZS, shown in full (e.g. 36,800,000) */
  amount: number
  /** paints the amount green (a good result, e.g. a profit) or red (a loss) */
  valueTone?: 'good' | 'bad'
  /** a percent change, e.g. { value: 8.6, label: 'vs last month' }; upIs 'bad' for costs */
  change?: { value: number; label: string; upIs?: 'good' | 'bad' }
  /** or a highlighted amount in TZS, e.g. { amount: 6350000, label: 'overdue', tone: 'risk' };
   *  tone 'good' is green news, e.g. { amount: 1850000, label: 'received today', tone: 'good' } */
  detail?: { amount: number; label: string; tone: 'risk' | 'attention' | 'good' }
  /** plain grey words when there is no change or detail */
  hint?: string
}

// #endregion

// #region Pieces

/** 36800000 -> "36,800,000" (the full amount; the columns are wide enough to show it) */
const full = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 })

/** A round icon's fill: a lighter tint of its colour at the top left, fading to the full colour at the bottom right. */
const iconGradient = (color: string) =>
  `linear-gradient(135deg, color-mix(in srgb, ${color} 62%, white) 0%, ${color} 100%)`

/** Text colours for good, bad and attention. */
const INK = { good: 'text-emerald-500', bad: 'text-red-500', attention: 'text-amber-500' }

/** The small line under the amount: a coloured change or amount, then grey words. */
function TrendLine({ tile }: { tile: SnapshotTile }) {
  if (tile.change) {
    const up = tile.change.value >= 0
    const good = up === ((tile.change.upIs ?? 'good') === 'good')
    const ink = good ? INK.good : INK.bad
    return (
      <span className="flex flex-wrap items-center gap-x-1.5 text-xs">
        {/* the same solid ▲ / ▼ as the net profit and cash changes, so every change on the card looks alike */}
        <span className={`whitespace-nowrap font-medium ${ink}`}>
          {up ? '▲' : '▼'} {Math.abs(tile.change.value).toFixed(1)}%
        </span>
        <span className="text-slate-500">{tile.change.label}</span>
      </span>
    )
  }
  if (tile.detail) {
    const tone = tile.detail.tone
    const ink = tone === 'risk' ? INK.bad : tone === 'good' ? INK.good : INK.attention
    return (
      <span className="flex flex-wrap items-center gap-x-1.5 text-xs">
        <span className={`flex items-center gap-0.5 whitespace-nowrap font-medium ${ink}`}>
          {/* a warning sign for risk / attention, a tick for good news */}
          <AppIcon name={tone === 'good' ? 'circle-check' : 'triangle-alert'} size={12} strokeWidth={2} />
          {full(tile.detail.amount)}
        </span>
        <span className="text-slate-500">{tile.detail.label}</span>
      </span>
    )
  }
  return <span className="text-xs text-slate-500">{tile.hint}</span>
}

/** One figure (display only, not clickable): round coloured icon on the left; label, amount and note on the right. */
function Tile({ tile }: { tile: SnapshotTile }) {
  const valueInk = tile.valueTone === 'good' ? INK.good : tile.valueTone === 'bad' ? INK.bad : 'text-slate-700'
  return (
    <div
      // the 1px shadows on the right and bottom draw the thin lines between tiles;
      // the outer edges are cut off by the card, so only the inner lines show
      className="flex min-w-0 items-center gap-3 bg-white px-6 py-2 shadow-[1px_0_0_#eef0f4,0_1px_0_#eef0f4]"
    >
      <span
        aria-hidden="true"
        // smaller than before (was 40px) so these figures read as secondary to Net profit and Cash & bank
        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-white shadow-[0_3px_8px_rgba(15,23,42,0.1)]"
        style={{ background: iconGradient(tile.color) }}
      >
        <AppIcon name={tile.icon} size={16} strokeWidth={1.75} />
      </span>
      <span className="min-w-0">
        <Text size="13px" className="truncate text-slate-500">
          {tile.label}
        </Text>
        {/* mt-1: a little space between the label and the amount */}
        <span className={`mt-1 flex items-baseline gap-1 whitespace-nowrap ${valueInk}`}>
          <span className="text-[10px] font-semibold text-brand">TZS</span>
          {/* secondary figures: smaller and lighter than the left column's numbers; weight 550 sits halfway
              between medium and semi-bold (the app font is variable, so in-between weights work) */}
          <span className="text-[19px] font-[550] leading-6 tracking-tight">{full(tile.amount)}</span>
        </span>
        {/* a little space between the amount and its note, so they don't feel squeezed together */}
        <span className="mt-1 block">
          <TrendLine tile={tile} />
        </span>
      </span>
    </div>
  )
}

// #endregion

// #region Strip

/** In a row, every tile sits side by side from tablet width up (full class names, so Tailwind can find them). */
const ONE_ROW: Record<number, string> = {
  1: 'sm:grid-cols-1',
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
}

/**
 * The receivables / payables figures, without a card of their own: the dashboard places them inside
 * the "Financial overview" card, which holds the header and the "Balance as of" date.
 */
export function FinanceSnapshot({
  tiles,
  stacked = false,
  slots,
  className = '',
}: {
  tiles: SnapshotTile[]
  /** one tile per line on large screens (when it sits in a narrow column) */
  stacked?: boolean
  /** in a row: how many places the row has (more than the tiles leaves the rest empty, so rows line up) */
  slots?: number
  /** lets the dashboard place it */
  className?: string
}) {
  if (tiles.length === 0) return null
  return (
    // overflow-hidden cuts off the tiles' outer divider lines, so only the lines between tiles show
    <div className={`flex flex-col overflow-hidden ${className}`}>
      {/* stacked: the tiles share the height, one per line (two side by side on tablets) */}
      <div
        className={`grid flex-1 ${
          stacked
            ? 'auto-rows-fr sm:grid-cols-2 lg:grid-cols-1'
            : (ONE_ROW[Math.max(slots ?? 0, tiles.length)] ?? 'sm:grid-cols-2 lg:grid-cols-4')
        }`}
      >
        {tiles.map((tile) => (
          <Tile key={tile.key} tile={tile} />
        ))}
      </div>
    </div>
  )
}

// #endregion
