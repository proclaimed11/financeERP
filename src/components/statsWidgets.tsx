/**
 * ==========================================================================================
 *  STAT WIDGET: the small number tile at the top of list pages (e.g. "Total Users 12")
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link StatWidget}: a page passes a label, value, icon and colour (plus an optional change or hint)
 *   2. {@link shorten} / {@link sizeFor}: numbers up to 999,999,999 show in full; from 1 billion they are
 *      shortened (1.25B, 3T); long ones shrink to fit
 *   3. The tile shows a header band with the label and change (a solid arrowhead, {@link ArrowTip}), then the
 *      icon (white, on a round gradient of the widget's colour that pops out with a soft coloured shadow), value and a short note
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon } from './appIcon'
import { Card, Skeleton } from '@mantine/core'

type StatWidgetProps = {
  value: string | number
  label: string
  /** Lucide icon name, e.g. 'users' */
  icon: string
  /** color of the icon tile, any CSS color */
  color: string
  /** optional override for the value color, defaults to the normal dark text */
  valueColor?: string
  /** optional unit label; overrides the TZS prefix when the value is formatted as currency */
  miniLabel?: string | null
  /** percent change vs the comparison period; positive is up, negative is down */
  change?: number
  /** text before the change, e.g. 'Grow rate' or 'vs Sep 1 - Sep 30' */
  changeLabel?: string
  /** whether going up is good or bad, default 'up-good' */
  trend?: 'up-good' | 'up-bad'
  /** small context line under the value when there is no change, e.g. '3 need action' */
  hint?: string
  /** optional progress bar, 0 to 100 */
  progress?: number
  /** makes the whole card clickable */
  onClick?: () => void
  loading?: boolean
}

// #region Number helpers

/** A change like 12.5%. */
const formatChange = (change: number) => `${Math.abs(change).toFixed(1)}%`

/** Billions and trillions only: anything below 1 billion is shown in full. */
const UNITS = [
  { value: 1e12, label: 'T' },
  { value: 1e9, label: 'B' },
]

/** "999,999,999" stays as it is; "1,250,000,000" -> { num: "1.25", unit: "B" } */
function shorten(text: string): { num: string; unit: string } {
  const n = Number(text.replace(/,/g, ''))
  if (!Number.isFinite(n)) return { num: text, unit: '' }

  const abs = Math.abs(n)
  const unit = UNITS.find((u) => abs >= u.value)
  if (!unit) return { num: text, unit: '' }

  // up to 2 decimals, trailing zeros removed: 100.00 -> 100, 1.50 -> 1.5
  const scaled = (n / unit.value).toFixed(2).replace(/\.?0+$/, '')
  return { num: scaled, unit: unit.label }
}

// long currency values shrink instead of being cut off
const sizeFor = (text: string) =>
  text.length > 16 ? 'text-[14px]' : text.length > 12 ? 'text-[16px]' : text.length > 8 ? 'text-[19px]' : 'text-[21px]'

// #endregion

// #region Widget

/** A small solid arrowhead (▲ up, ▼ down, ▶ right) in the text colour; also used by the Approval Hierarchy list. */
export function ArrowTip({ up = true, right = false, className = '' }: { up?: boolean; right?: boolean; className?: string }) {
  const turn = right ? 'rotate-90' : up ? '' : 'rotate-180'
  return (
    <svg width="8" height="7" viewBox="0 0 8 7" aria-hidden="true" className={`${turn} ${className}`}>
      <path d="M4 0.5 L7.6 6.5 H0.4 Z" fill="currentColor" />
    </svg>
  )
}

/** One stat tile. */
export function StatWidget({
  value,
  label,
  icon,
  color,
  valueColor,
  miniLabel,
  change,
  changeLabel = 'vs last period',
  trend = 'up-good',
  hint,
  progress,
  onClick,
  loading = false,
}: StatWidgetProps) {
  const Tag = onClick ? 'button' : 'div'

  const text = String(value)
  const hasTzsPrefix = typeof value === 'string' && value.startsWith('TZS ')
  // "TZS 3,000,000" -> prefix "TZS" and number "3,000,000"
  const prefix = hasTzsPrefix ? (miniLabel === undefined ? 'TZS' : miniLabel) : null
  const full = hasTzsPrefix ? text.slice(4) : text
  const { num, unit } = shorten(full)
  const shown = num + unit
  const suffix = !hasTzsPrefix && miniLabel ? miniLabel : null

  const hasChange = change !== undefined
  const flat = hasChange && Math.abs(change) < 0.05
  const up = hasChange && change >= 0
  const good = trend === 'up-good' ? up : !up
  const changeColor = flat ? 'text-slate-400' : good ? 'text-sky-500' : 'text-red-500'
  return (
    <Card
      padding={0}
      radius="md"
      withBorder={false}
      shadow="none"
      // always raised: a faint border and the same soft shadow the Quick Actions tiles get on hover; a clickable
      // widget rises a little further on hover
      className={`border border-slate-100 bg-white shadow-[0_6px_16px_rgba(15,23,42,0.09)] transition duration-150 ${
        onClick ? 'motion-safe:hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-[0_10px_24px_rgba(15,23,42,0.11)]' : ''
      }`}
    >
           <Tag
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className={`flex w-full flex-col gap-2 px-3 py-3 text-left ${
          onClick
            ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-300'
            : ''
        }`}
      >
        {loading ? (
          <>
            <Skeleton height={9} width="60%" />
            <div className="flex items-center gap-3">
              <Skeleton height={30} width={30} circle />
              <div className="flex-1 space-y-1.5">
                <Skeleton height={18} width={80} />
                <Skeleton height={8} width={100} />
              </div>
            </div>
          </>
        ) : (
          <>
            {/* the label across the top of the tile, full width */}
            {/* a very faint line separates the label from the figures below */}
            {/* -mx-3 / px-3: the line reaches both edges of the tile while the text keeps its inset */}
            {/* a greyish-white header band: -mt-3 / -mx-3 reach the tile's top and side edges */}
            <div className="-mx-3 -mt-3 flex items-center justify-between gap-2 rounded-t-md border-b border-slate-100 bg-[#fdfdfe] px-3 pb-1.5 pt-1.5 leading-tight">
              <span className="min-w-0 truncate text-[13px] text-slate-700">{label}</span>
              {/* the change, as plain coloured text in the top right corner */}
              {hasChange && (
                <span className={`inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium ${changeColor}`}>
                  {flat ? (
                    <span aria-hidden="true">–</span>
                  ) : (
                    <ArrowTip up={up} />
                  )}
                  {formatChange(change)}
                  <span className="sr-only">{flat ? 'no change' : up ? 'increase' : 'decrease'}</span>
                </span>
              )}
            </div>

            <div className="flex w-full items-center gap-3">
            {/* a white icon on a diagonal gradient of the widget's colour, lifted by a soft shadow in the same colour
                (round, so it reads as information; the Quick Actions and Cash Flow tiles are rounded squares) */}
            <span
              aria-hidden="true"
              className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-white"
              style={{
                background: `linear-gradient(135deg, color-mix(in srgb, ${color} 70%, white) 0%, ${color} 100%)`,
                boxShadow: `0 2px 5px color-mix(in srgb, ${color} 35%, transparent)`,
              }}
            >
              <AppIcon name={icon} size={15} strokeWidth={1.75} />
            </span>

            <div className="min-w-0 flex-1">
              <div
                title={text}
                className={`flex items-baseline gap-1 truncate font-bold leading-none tracking-tight text-[#3a4556] tabular-nums ${sizeFor(shown)}`}
                style={valueColor ? { color: valueColor } : undefined}
              >
                {prefix && <span className="text-[10px] font-semibold tracking-wide text-brand">{prefix}</span>}
                <span className="truncate">
                  {num}
                  {unit && (
                    <span style={{ color: 'color-mix(in srgb, var(--app-brand) 55%, transparent)' }}>{unit}</span>
                  )}
                </span>
                {suffix && <span className="text-[10px] font-medium text-brand">{suffix}</span>}
              </div>

              {progress !== undefined && (
                <div
                  className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(Math.min(100, Math.max(0, progress)))}
                  aria-label={label}
                >
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, progress))}%`, backgroundColor: color }}
                  />
                </div>
              )}

              {hasChange ? (
                // what the change in the top right is compared with
                <div className="mt-0.5 truncate text-[11px] leading-[1.2] text-slate-600">{changeLabel}</div>
              ) : (
                hint && <div className="mt-0.5 truncate text-[11px] leading-[1.2] text-slate-500">{hint}</div>
              )}
            </div>
            </div>
          </>
        )}
      </Tag>
    </Card>
  )
}

// #endregion
