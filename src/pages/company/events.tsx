/**
 * ==========================================================================================
 *  NOTICEBOARD & EVENTS PAGE: the full calendar of due dates, tax deadlines and company events
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link EventsPage}: opened from the sidebar or the dashboard's Noticeboard & Events card ("View all")
 *   2. {@link FinanceCalendar}: the month calendar with events inside each day, "+N more" pop-ups and
 *      the upcoming list (sample data until the backend can record events)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { FinanceCalendar } from '../../components/dashboard/financeCalendar'

// #region Page

/** The Noticeboard & Events page: one full-width calendar (notices can be added here later). */
export function EventsPage() {
  return (
    <DashboardLayout
      title="Noticeboard & Events"
      subtitle="Due dates, tax deadlines and company events"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Noticeboard & Events' }]}
    >
      <FinanceCalendar />
    </DashboardLayout>
  )
}

// #endregion
