/**
 * ==========================================================================================
 *  DASHBOARD LAYOUT: the frame around every signed-in page (top bar + sidebar + content)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link DashboardLayout}: a page passes its title, breadcrumbs and content
 *   2. the URL picks the highlighted menu link (getActiveKey)
 *   3. DashboardHeader draws the top bar; Sidebar draws the menu and the account footer
 *      (My Account -> /account, Logout -> signs out)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getActiveKey, navItems } from './navItems'
import { useAuth } from '../../auth/authContext'
import { Sidebar } from './sidebar'
import { DashboardHeader, type DashboardHeaderProps } from './dashboardHeader'

type DashboardLayoutProps = Omit<
  DashboardHeaderProps,
  'collapsed' | 'onMenuClick' | 'onNavigate' | 'sidebar' | 'user'
> & {
  /** pull the page content up over the header, default true */
  overlap?: boolean
  onSettings?: () => void
  onLogout?: () => void
  children: ReactNode
}

export function DashboardLayout({
  title,
  breadcrumbs,
  subtitle,
  actions,
  overlap = true,
  onSettings,
  onLogout,
  children,
}: DashboardLayoutProps) {
    const { logout, user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false) // mobile drawer
  const [collapsed, setCollapsed] = useState(false) // desktop icon rail

  // the highlighted item comes from the URL, so refresh and back/forward stay correct
  const active = getActiveKey(pathname)
  /** The name and role shown in the sidebar's account footer. */
  const account = { name: user?.name ?? 'User', role: user?.role ?? 'No role' }

  const handleMenuClick = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setCollapsed((current) => !current)
      return
    }
    setMenuOpen((current) => !current)
  }

  const handleNavigate = (key: string) => {
    const item = navItems.find((i) => i.key === key)
    if (item) navigate(item.path)
    setMenuOpen(false)
  }

  return (
    <DashboardHeader
      title={title}
      breadcrumbs={breadcrumbs}
      subtitle={subtitle}
      actions={actions}
      collapsed={collapsed}
      onMenuClick={handleMenuClick}
      onNavigate={handleNavigate}
      user={account}
      overlap={overlap}
      sidebar={
        <Sidebar
          active={active}
          onChange={handleNavigate}
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          collapsed={collapsed}
          user={account}
          onSettings={onSettings ?? (() => navigate('/account'))}
          onLogout={onLogout ?? logout}
        />
      }
    >
      {children}
    </DashboardHeader>
  )
}