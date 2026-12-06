/**
 * ==========================================================================================
 *  FINANCE CALENDAR: the month calendar of due dates and tax deadlines (Noticeboard & Events page)
 *  and the dashboard's Noticeboard & Events card
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link FinanceCalendar}: shows one month (grid left, events right); the arrows move between months
 *   2. {@link sampleEventsFor}: the events of that month (sample data until the backend has them)
 *   3. {@link MonthGrid}: day boxes with the day's events inside as small coloured labels, most urgent first
 *      ({@link byUrgency}); "+N more" opens a pop-up with all of them; click a day to pick it,
 *      hover it to see its events ({@link DayTooltip})
 *   4. {@link EventList}: the picked day's events, or the next upcoming ones when no day is picked
 *   5. {@link NoticeboardCard}: the dashboard card: a small read-only month ({@link MiniMonth}) as a highlight,
 *      the next deadlines (e.g. TRA) beside it, and "View all" (/events) for the full calendar
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import dayjs, { type Dayjs } from 'dayjs'
import { ActionIcon, Button, Popover, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { AppIcon } from '../appIcon'
import { formatTzs } from '../../utils/format'
import { sampleEventsFor, type CalendarEvent, type EventKind } from '../../pages/company/financeSample'

// #region Look

/** Colour and words for each kind of event. */
const KIND: Record<EventKind, { dot: string; chip: string; label: string }> = {
  in: { dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Money in' },
  out: { dot: 'bg-amber-400', chip: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Money out' },
  tax: { dot: 'bg-red-500', chip: 'bg-red-50 text-red-700 border-red-200', label: 'Tax' },
  company: { dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-700 border-sky-200', label: 'Company' },
}

/** Week starts on Monday. */
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** At most this many event labels inside a day box; the rest become "+N more". */
const CHIPS_PER_DAY = 2

/** Most urgent first inside a day: tax deadlines, then bills to pay, then invoices to collect, then company events. */
const URGENCY: Record<EventKind, number> = { tax: 0, out: 1, in: 2, company: 3 }

/** A day's events, most urgent first (same kind: by name). */
const byUrgency = (list: CalendarEvent[]) =>
  [...list].sort((a, b) => URGENCY[a.kind] - URGENCY[b.kind] || a.title.localeCompare(b.title))

/** How many upcoming events the list shows. */
const UPCOMING = 6

/** YYYY-MM-DD for a day. */
const ymd = (d: Dayjs) => d.format('YYYY-MM-DD')

/** The next events from today on (this month and the next), soonest first. */
function nextEvents(count: number): CalendarEvent[] {
  const today = ymd(dayjs())
  return [...sampleEventsFor(dayjs()), ...sampleEventsFor(dayjs().add(1, 'month'))]
    .filter((e) => e.date >= today)
    .slice(0, count)
}

// #endregion

// #region Month grid

/** What a day's tooltip shows: the date, then each event with its colour, name, what it is and amount. */
function DayTooltip({ day, events }: { day: Dayjs; events: CalendarEvent[] }) {
  return (
    <div className="space-y-1.5 py-0.5">
      <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">
        {day.format('dddd, D MMM')}
      </div>
      {events.map((e) => (
        <div key={e.id} className="flex items-start gap-2">
          <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${KIND[e.kind].dot}`} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-slate-800">{e.title}</div>
            <div className="truncate text-[11px] text-slate-500">{e.sub}</div>
          </div>
          {e.amount !== undefined && (
            <span className="shrink-0 text-[11px] font-semibold text-slate-700">{formatTzs(e.amount)}</span>
          )}
        </div>
      ))}
    </div>
  )
}

/**
 * The month as a table of day boxes: the date in the top-right corner and the day's events inside as small
 * coloured labels (coloured dots on phones, where labels do not fit). Click a box to pick that day.
 */
function MonthGrid({
  month,
  events,
  selected,
  onSelect,
}: {
  month: Dayjs
  events: CalendarEvent[]
  selected: string | null
  onSelect: (day: string | null) => void
}) {
  // blank boxes before the 1st, so it lands under the right weekday (Monday = 0), and after the last day
  const lead = (month.startOf('month').day() + 6) % 7
  const days = Array.from({ length: month.daysInMonth() }, (_, i) => month.date(i + 1))
  const trail = (7 - ((lead + days.length) % 7)) % 7
  const today = ymd(dayjs())
  // the day whose "+N more" pop-up is open
  const [moreDay, setMoreDay] = useState<string | null>(null)
  const blank = (key: string) => <div key={key} className="border-b border-r border-slate-200 bg-slate-50/60" />
  return (
    <div className="overflow-hidden rounded-md border-l border-t border-slate-200">
      <div className="grid grid-cols-7">
        {WEEKDAYS.map((w) => (
          <span
            key={w}
            className="border-b border-r border-slate-200 bg-slate-50 py-1.5 text-center text-[11px] font-semibold text-slate-500"
          >
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => blank(`lead-${i}`))}
        {days.map((d) => {
          const key = ymd(d)
          const mine = byUrgency(events.filter((e) => e.date === key))
          const kinds = [...new Set(mine.map((e) => e.kind))].slice(0, 3)
          const isSelected = key === selected
          const isToday = key === today
          const extra = mine.length - CHIPS_PER_DAY
          const pick = () => onSelect(isSelected ? null : key)
          return (
            // hovering a day with events shows them in full (not while its "+N more" pop-up is open)
            <Tooltip
              key={key}
              label={<DayTooltip day={d} events={mine} />}
              disabled={mine.length === 0 || moreDay === key}
              withArrow
              openDelay={150}
              position="top"
              w={260}
              color="white"
              classNames={{ tooltip: 'border border-slate-200 !text-slate-800 shadow-lg' }}
            >
              {/* a box, not a <button>, so the "+N more" button can sit inside it; Enter / Space still pick the day */}
              <div
                role="button"
                tabIndex={0}
                onClick={pick}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault()
                    pick()
                  }
                }}
                aria-label={`${d.format('D MMMM')}${mine.length ? `, ${mine.length} event${mine.length > 1 ? 's' : ''}` : ''}`}
                aria-pressed={isSelected}
                className={`flex min-h-[4.25rem] min-w-0 cursor-pointer flex-col gap-0.5 border-b border-r border-slate-200 p-1 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${
                  isSelected
                    ? 'bg-[color-mix(in_srgb,var(--app-brand)_9%,white)] ring-2 ring-inset ring-brand'
                    : isToday
                      ? 'bg-[color-mix(in_srgb,var(--app-brand)_5%,white)] hover:bg-[color-mix(in_srgb,var(--app-brand)_8%,white)]'
                      : 'bg-white hover:bg-slate-50'
                }`}
              >
                {/* the date, top right; today's date sits in a filled circle */}
                <span
                  className={`ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] leading-none ${
                    isToday ? 'bg-brand font-semibold text-white' : 'text-slate-600'
                  }`}
                >
                  {d.date()}
                </span>
                {/* labels on tablets and up, most urgent first */}
                <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                  {mine.slice(0, CHIPS_PER_DAY).map((e) => (
                    <span
                      key={e.id}
                      className={`block truncate rounded border px-1 text-[10px] font-medium leading-4 ${KIND[e.kind].chip}`}
                    >
                      {e.short}
                    </span>
                  ))}
                  {extra > 0 && (
                    // "+N more" opens a small card on the day with every event (it does not pick the day)
                    <Popover
                      opened={moreDay === key}
                      onChange={(open) => setMoreDay(open ? key : null)}
                      position="bottom"
                      withArrow
                      shadow="lg"
                      width={290}
                      withinPortal
                    >
                      <Popover.Target>
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            setMoreDay(moreDay === key ? null : key)
                          }}
                          onKeyDown={(ev) => ev.stopPropagation()}
                          aria-label={`Show all ${mine.length} events on ${d.format('D MMMM')}`}
                          className="self-start rounded px-1 text-[10px] font-medium leading-4 text-brand hover:bg-[color-mix(in_srgb,var(--app-brand)_10%,white)] hover:underline"
                        >
                          +{extra} more
                        </button>
                      </Popover.Target>
                      <Popover.Dropdown p="xs" onClick={(ev) => ev.stopPropagation()}>
                        <div className="mb-1 flex items-center justify-between gap-2 px-1">
                          <Text size="11px" fw={600} tt="uppercase" className="tracking-[0.06em] text-slate-500">
                            {d.format('dddd, D MMM')} · {mine.length} events
                          </Text>
                          <ActionIcon
                            size="xs"
                            variant="subtle"
                            color="gray"
                            aria-label="Close"
                            onClick={() => setMoreDay(null)}
                          >
                            <AppIcon name="x" size={12} />
                          </ActionIcon>
                        </div>
                        <EventList events={mine} showDate={false} />
                      </Popover.Dropdown>
                    </Popover>
                  )}
                </span>
                {/* dots on phones */}
                <span className="flex justify-center gap-0.5 sm:hidden">
                  {kinds.map((k) => (
                    <span key={k} className={`h-1.5 w-1.5 rounded-full ${KIND[k].dot}`} />
                  ))}
                </span>
              </div>
            </Tooltip>
          )
        })}
        {Array.from({ length: trail }, (_, i) => blank(`trail-${i}`))}
      </div>
    </div>
  )
}

// #endregion

// #region Event list

/**
 * A short list of events: a white tag badge (with the event's coloured dot on its corner), name,
 * what it is, date and amount; clicking opens its page.
 */
function EventList({ events, showDate }: { events: CalendarEvent[]; showDate: boolean }) {
  const navigate = useNavigate()
  if (events.length === 0) {
    return (
      <Text size="xs" c="dimmed" className="py-3 text-center">
        Nothing due on this day.
      </Text>
    )
  }
  return (
    <div className="divide-y divide-slate-100">
      {events.map((e) => (
        <UnstyledButton
          key={e.id}
          onClick={() => e.to && navigate(e.to)}
          disabled={!e.to}
          className="flex w-full items-center gap-3 rounded-md px-1.5 py-2.5 text-left transition-colors enabled:hover:bg-slate-50"
        >
          {/* the tag icon in a plain white badge; the coloured dot (the same as the calendar's) sits on its
              top-right corner and carries the event's colour */}
          <span
            aria-label={KIND[e.kind].label}
            className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500"
          >
            <AppIcon name="tag" size={14} strokeWidth={1.75} />
            <span
              aria-hidden="true"
              className={`absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white ${KIND[e.kind].dot}`}
            />
          </span>
          <span className="min-w-0 flex-1">
            <Text size="xs" fw={600} className="truncate text-slate-800">
              {e.title}
            </Text>
            <Text size="11px" c="dimmed" className="truncate">
              {showDate ? `${dayjs(e.date).format('ddd, D MMM')} · ` : ''}
              {e.sub}
            </Text>
          </span>
          {e.amount !== undefined && (
            <Text size="xs" fw={600} className="shrink-0 text-slate-700">
              {formatTzs(e.amount)}
            </Text>
          )}
        </UnstyledButton>
      ))}
    </div>
  )
}

// #endregion

// #region Card

/** The full calendar card (Events page): month header with arrows; the month grid and colour key on the left, the events on the right. */
export function FinanceCalendar() {
  const [month, setMonth] = useState(() => dayjs().startOf('month'))
  const [selected, setSelected] = useState<string | null>(null)

  const events = sampleEventsFor(month)
  // upcoming = from today on, across this month and the next, whatever month is on screen
  const upcoming = nextEvents(UPCOMING)
  const listed = selected ? events.filter((e) => e.date === selected) : upcoming

  const go = (by: number) => {
    setMonth(month.add(by, 'month'))
    setSelected(null)
  }
  const isThisMonth = month.isSame(dayjs(), 'month')

  return (
    <section className="flex h-full flex-col rounded-md bg-white p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <Text fw={600} size="sm" className="text-slate-800">
            Calendar
          </Text>
          <Text size="xs" c="dimmed">
            Due dates and deadlines
          </Text>
        </div>
        <div className="flex items-center gap-0.5">
          <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Previous month" onClick={() => go(-1)}>
            <AppIcon name="chevron-left" size={15} />
          </ActionIcon>
          <Tooltip label="Back to this month" disabled={isThisMonth} withArrow openDelay={300}>
            <UnstyledButton
              onClick={() => {
                setMonth(dayjs().startOf('month'))
                setSelected(null)
              }}
              className="min-w-24 rounded px-1 text-center text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {month.format('MMMM YYYY')}
            </UnstyledButton>
          </Tooltip>
          <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Next month" onClick={() => go(1)}>
            <AppIcon name="chevron-right" size={15} />
          </ActionIcon>
        </div>
      </div>

      {/* side by side from tablet width up: the month (wider, about two-thirds) on the left, its events on the right; stacked on phones */}
      <div className="grid flex-1 gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <MonthGrid month={month} events={events} selected={selected} onSelect={setSelected} />
          {/* colour key */}
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
            {(Object.keys(KIND) as EventKind[]).map((k) => (
              <span key={k} className="flex items-center gap-1 text-[10.5px] text-slate-500">
                <span className={`h-1.5 w-1.5 rounded-full ${KIND[k].dot}`} />
                {KIND[k].label}
              </span>
            ))}
          </div>
        </div>

        <div className="min-w-0 border-slate-100 max-md:border-t max-md:pt-4 md:border-l md:pl-6">
          <div className="mb-1 flex items-center justify-between">
            <Text size="11px" fw={600} tt="uppercase" className="tracking-[0.06em] text-slate-500">
              {selected ? dayjs(selected).format('dddd, D MMM') : 'Upcoming'}
            </Text>
            {selected && (
              <UnstyledButton onClick={() => setSelected(null)} className="text-[11px] text-brand hover:underline">
                Show upcoming
              </UnstyledButton>
            )}
          </div>
          <EventList events={listed} showDate={!selected} />
        </div>
      </div>
    </section>
  )
}

// #endregion

// #region Dashboard card

/** How many upcoming deadlines and events the dashboard card lists. */
const DASHBOARD_UPCOMING = 6

/** One-letter weekday names for the small calendar (Monday first). */
const MINI_WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/**
 * A small read-only calendar of this month, as a highlight: today circled, coloured dots on days with events,
 * hover a day to see them; clicking a day opens the full Noticeboard & Events page (the real calendar).
 */
function MiniMonth() {
  const navigate = useNavigate()
  const month = dayjs().startOf('month')
  const events = sampleEventsFor(month)
  const lead = (month.day() + 6) % 7
  const days = Array.from({ length: month.daysInMonth() }, (_, i) => month.date(i + 1))
  const trail = (7 - ((lead + days.length) % 7)) % 7
  const today = ymd(dayjs())
  const blank = (key: string) => <span key={key} className="border-b border-r border-slate-200 bg-slate-50/60" />
  return (
    <div>
      <Text size="xs" fw={600} className="mb-1.5 text-center text-slate-700">
        {month.format('MMMM YYYY')}
      </Text>
      {/* a bordered grid, like the full calendar: thin lines around every day */}
      <div className="grid grid-cols-7 overflow-hidden rounded-md border-l border-t border-slate-200 text-center">
        {MINI_WEEKDAYS.map((w, i) => (
          <span
            key={i}
            className="border-b border-r border-slate-200 bg-slate-50 py-0.5 text-[10px] font-semibold text-slate-500"
          >
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => blank(`lead-${i}`))}
        {days.map((d) => {
          const key = ymd(d)
          const mine = byUrgency(events.filter((e) => e.date === key))
          const kinds = [...new Set(mine.map((e) => e.kind))].slice(0, 3)
          const isToday = key === today
          const isPast = key < today
          return (
            <Tooltip
              key={key}
              label={<DayTooltip day={d} events={mine} />}
              disabled={mine.length === 0}
              withArrow
              openDelay={150}
              position="top"
              w={260}
              color="white"
              classNames={{ tooltip: 'border border-slate-200 !text-slate-800 shadow-lg' }}
            >
              <UnstyledButton
                onClick={() => navigate('/events')}
                aria-label={`${d.format('D MMMM')}${mine.length ? `, ${mine.length} event${mine.length > 1 ? 's' : ''}` : ''}. Open the calendar`}
                className={`flex h-8 w-full flex-col items-center justify-center gap-px border-b border-r border-slate-200 text-[11.5px] transition-colors ${
                  isToday
                    ? 'bg-[color-mix(in_srgb,var(--app-brand)_6%,white)]'
                    : `bg-white hover:bg-slate-50 ${mine.length > 0 ? 'font-medium text-slate-800' : isPast ? 'text-slate-300' : 'text-slate-600'}`
                }`}
              >
                {/* today's date sits in a small filled circle */}
                <span
                  className={`flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 leading-none ${
                    isToday ? 'bg-brand font-semibold text-white' : ''
                  }`}
                >
                  {d.date()}
                </span>
                <span className="flex h-1 items-center gap-0.5">
                  {kinds.map((k) => (
                    <span key={k} className={`h-1 w-1 rounded-full ${KIND[k].dot}`} />
                  ))}
                </span>
              </UnstyledButton>
            </Tooltip>
          )
        })}
        {Array.from({ length: trail }, (_, i) => blank(`trail-${i}`))}
      </div>
      {/* colour key */}
      <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-0.5">
        {(Object.keys(KIND) as EventKind[]).map((k) => (
          <span key={k} className="flex items-center gap-1 text-[10px] text-slate-500">
            <span className={`h-1.5 w-1.5 rounded-full ${KIND[k].dot}`} />
            {KIND[k].label}
          </span>
        ))}
      </div>
    </div>
  )
}

/** The dashboard's "Noticeboard & Events" card: the next deadlines (TRA, bills, invoices, payroll); "View all" opens the page. */
export function NoticeboardCard() {
  const events = nextEvents(DASHBOARD_UPCOMING)
  return (
    <section className="flex h-full flex-col rounded-md bg-white p-4 shadow-card">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Text fw={600} size="sm" className="text-slate-800">
            Noticeboard & Events
          </Text>
          <Text size="xs" c="dimmed">
            Upcoming deadlines and due dates
          </Text>
        </div>
        <Button
          component={Link}
          to="/events"
          size="compact-xs"
          variant="subtle"
          rightSection={<AppIcon name="chevron-right" size={13} />}
        >
          View all
        </Button>
      </div>
      {/* the small calendar (a highlight) and the list of what is coming share the width equally; stacked on small screens */}
      <div className="grid flex-1 gap-5 sm:grid-cols-2">
        <MiniMonth />
        <div className="min-w-0 border-slate-100 max-sm:border-t max-sm:pt-3 sm:border-l sm:pl-5">
          <Text size="11px" fw={600} tt="uppercase" className="mb-1 tracking-[0.06em] text-slate-500">
            Upcoming
          </Text>
          {events.length === 0 ? (
            <Text size="xs" c="dimmed" className="py-6 text-center">
              Nothing is due soon.
            </Text>
          ) : (
            <EventList events={events} showDate />
          )}
        </div>
      </div>
    </section>
  )
}

// #endregion
