/**
 * ==========================================================================================
 *  TABLE TOTALS: a list page's key figures, shown inside the table card beside the tabs
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. A page builds its figures as {@link TableTotal} items (they replace the old stat cards)
 *   2. {@link TableTotals}: draws each as a small label over a bold value, split by thin vertical lines;
 *      money gets a tiny "TZS"; the first figure in a row is never clipped (the row is pulled left by
 *      exactly the line + padding)
 *   3. {@link valueClass}: a figure's tone colours its value: bad (rejected, overdue...) light red,
 *      good (approved, active...) green, pending (waiting, in review...) amber; no tone stays dark grey.
 *      The colour shows even at zero
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

// #region Types

/** One key figure. */
export type TableTotal = {
  label: string
  /** a number of shillings (money: true), a plain count, or a short text such as "Balanced" */
  value: number | string
  /** shows the value as money: a tiny "TZS" before the full amount */
  money?: boolean
  /** what the figure means: bad = light red, good = green, pending = amber; none = plain grey */
  tone?: 'bad' | 'good' | 'pending'
}

// #endregion

// #region Colours

/** The value colour for each tone. */
const TONE_CLASS = { bad: 'text-red-500', good: 'text-green-600', pending: 'text-amber-500' } as const

/** A figure's value colour: its tone, or dark grey when it has none. */
const valueClass = (t: TableTotal) => (t.tone ? TONE_CLASS[t.tone] : 'text-gray-800')

// #endregion

// #region Figures

/** The key figures in one row (wraps on small screens); nothing is drawn when there are none. */
export function TableTotals({ items }: { items: TableTotal[] }) {
  if (items.length === 0) return null
  return (
    // every figure has a line on its left; the inner row is pulled left by that line plus its padding and the
    // outer box clips it, so whichever figure starts a row (also after wrapping) shows no line and no indent.
    // The pull is exactly the line (1px) + the padding (1rem): a fixed 17px cut the first letter ("nvites")
    // because the app's 1rem is 15.1px, not 16px
    <div className="overflow-hidden">
      <div className="-mr-4 -ml-[calc(1rem+1px)] flex flex-wrap items-center gap-y-2">
        {items.map((t) => (
          <div key={t.label} className="whitespace-nowrap border-l border-gray-200 px-4 leading-tight">
            <div className="text-xs text-gray-500">{t.label}</div>
            <div className={`text-xl font-semibold ${valueClass(t)}`}>
              {t.money && <span className="mr-1 text-[10px] font-medium text-gray-400">TZS</span>}
              {typeof t.value === 'number'
                ? t.value.toLocaleString('en-US', { maximumFractionDigits: t.money ? 0 : 1 })
                : t.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// #endregion
