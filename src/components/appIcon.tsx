/**
 * ==========================================================================================
 *  APP ICON: one place that turns an icon name (e.g. 'bell') into its picture, plus the stepper look
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link icons}: the list of every icon name the app may use
 *   2. {@link AppIcon}: a page asks for an icon by name and gets the drawing
 *   3. {@link stepIcon} / {@link THEMED_STEPPER_STYLES}: the icons and look shared by the steppers
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import {
  createLucideIcon,
  ArrowLeft,
  ArrowLeftRight,
  ArrowDown,
  ArrowUp,
  Banknote,
  Bell,
  Book,
  BookOpenText,
  Building2,
  Calculator,
  Calendar,
  CalendarCheck,
  CalendarDays,
  ChartColumnIncreasing,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  CircleUserRound,
  CircleX,
  Clipboard,
  Clock,
  ContactRound,
  CreditCard,
  Download,
  EllipsisVertical,
  ExternalLink,
  Eye,
  File,
  FileDown,
  FileImage,
  FileText,
  Filter,
  Flag,
  Gavel,
  Gauge,
  HandCoins,
  History,
  Home,
  Hourglass,
  Info,
  KeyRound,
  Landmark,
  LayoutDashboard,
  ListOrdered,
  LockKeyhole,
  Mail,
  MapPin,
  Maximize,
  Menu,
  Network,
  Palette,
  Percent,
  Phone,
  Pencil,
  PenLine,
  Plus,
  Minus,
  Monitor,
  Star,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Send,
  Settings,
  Shield,
  Smartphone,
  LogOut,
  SquareCheck,
  Table,
  Trash,
  Trash2,
  TriangleAlert,
  Undo2,
  Upload,
  UserRound,
  UserRoundPlus,
  UserRoundX,
  Users,
  X,
  NotebookPen,
  type LucideIcon,
  FileChartColumn,
  FileCheck2,
  FileUser,
  ChevronUp,
  SaveCheck,
  BanknoteArrowDown,
  BanknoteArrowUp,
  TrendingUp,
  ChartPie,
  Tag,
  // the Accounting module's icon (navItems.tsx MODULES)
  Wallet,
} from 'lucide-react'

// #region Icon list

/** Lucide's diagram-flow-vertical (one box above two, joined), copied from Lucide 1.92 because our version is older. */
const DiagramFlowVertical = createLucideIcon('diagram-flow-vertical', [
  ['path', { d: 'M12 8.5a3.5 3.5 0 0 0 3.5 3.5 3.5 3.5 0 0 1 3.5 3.5v.5', key: '1orimm' }],
  ['path', { d: 'M12 8v.5A3.5 3.5 0 0 1 8.5 12 3.5 3.5 0 0 0 5 15.5v.5', key: '1xnmlw' }],
  ['rect', { x: '16', y: '16', width: '6', height: '6', rx: '1', key: '4q2zg0' }],
  ['rect', { x: '2', y: '16', width: '6', height: '6', rx: '1', key: '8cvhb9' }],
  ['rect', { x: '9', y: '2', width: '6', height: '6', rx: '1', key: '1egb70' }],
])

/** Every icon the app may use, by the name pages pass to AppIcon. */
const icons = {
  'arrow-down': ArrowDown,
  'diagram-flow-vertical': DiagramFlowVertical,
  'arrow-left': ArrowLeft,
  'arrow-left-right': ArrowLeftRight,
  'arrow-up': ArrowUp,
  banknote: Banknote,
  bell: Bell,
  book: Book,
  'book-open-text': BookOpenText,
  'hand-coins': HandCoins,
  'building-2': Building2,
  calculator: Calculator,
  calendar: Calendar,
  'calendar-check': CalendarCheck,
  'calendar-days': CalendarDays,
  'chart-column-increasing': ChartColumnIncreasing,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'circle-check': CircleCheck,
  'circle-help': CircleHelp,
  'circle-user-round': CircleUserRound,
  'circle-x': CircleX,
  clipboard: Clipboard,
  clock: Clock,
  'contact-round': ContactRound,
  'credit-card': CreditCard,
  download: Download,
  'ellipsis-vertical': EllipsisVertical,
  'external-link': ExternalLink,
  eye: Eye,
  file: File,
  'file-down': FileDown,
  'file-image': FileImage,
  'file-text': FileText,
  filter: Filter,
  flag: Flag,
  gavel: Gavel,
  gauge: Gauge,
  history: History,
  home: Home,
  hourglass: Hourglass,
  info: Info,
  'key-round': KeyRound,
  landmark: Landmark,
  'layout-dashboard': LayoutDashboard,
  'list-ordered': ListOrdered,
  'lock-keyhole': LockKeyhole,
  mail: Mail,
  'map-pin': MapPin,
  maximize: Maximize,
  menu: Menu,
  network: Network,
  palette: Palette,
  percent: Percent,
  phone: Phone,
  pencil: Pencil,
  'pen-line': PenLine,
  plus: Plus,
  minus: Minus,
  monitor: Monitor,
  star: Star,
  printer: Printer,
  'refresh-cw': RefreshCw,
  scale: Scale,
  search: Search,
  send: Send,
  settings: Settings,
  shield: Shield,
  smartphone: Smartphone,
  'log-out': LogOut,
  'square-check': SquareCheck,
  table: Table,
  trash: Trash,
  'trash-2': Trash2,
  'triangle-alert': TriangleAlert,
  'undo-2': Undo2,
  upload: Upload,
  'user-round': UserRound,
  'user-round-plus': UserRoundPlus,
  'user-round-x': UserRoundX,
  users: Users,
  x: X,
  wallet: Wallet,
 'notebook-pen': NotebookPen,
 'file-chart-column': FileChartColumn,
 'file-check': FileCheck2,
 'file-user': FileUser,
 'chevron-up': ChevronUp,
 'save-check': SaveCheck,
 'banknote-arrow-down': BanknoteArrowDown,
 'banknote-arrow-up': BanknoteArrowUp,
 'trending-up': TrendingUp,
 'chart-pie': ChartPie,
 tag: Tag,
} satisfies Record<string, LucideIcon>

/** A name that is in the icon list. */
type AppIconName = keyof typeof icons

/** True when the name is in the icon list. */
function isAppIconName(name: string): name is AppIconName {
  return Object.prototype.hasOwnProperty.call(icons, name)
}

// #endregion

// #region Icon

/** What AppIcon accepts: the icon's name, plus optional class, size and line thickness. */
type AppIconProps = {
  name: string
  className?: string
  size?: number
  strokeWidth?: number
}

/** Draws one icon by name; stops with an error if the name is not in the list. */
export function AppIcon({ name, className, size = 16, strokeWidth = 2 }: AppIconProps) {
  if (!isAppIconName(name)) {
    throw new Error(`Unknown app icon: ${name}`)
  }
  const Icon = icons[name]

  return <Icon aria-hidden="true" className={className} size={size} strokeWidth={strokeWidth} />
}

// #endregion

// #region Stepper

/** Size of a stepper's round step icon, in pixels. */
export const STEPPER_ICON_SIZE = 28

// the icon inside a stepper node; the same icon is shown once the step is done
export const stepIcon = (name: string) => ({
  icon: <AppIcon name={name} size={14} strokeWidth={1.75} />,
  completedIcon: <AppIcon name={name} size={14} strokeWidth={1.75} />,
})

/** The shared look of every stepper: brand-coloured icons, labels centred under them. */
export const THEMED_STEPPER_STYLES = {
  // the line sits at the middle of the icon, not the middle of icon + label
  steps: { alignItems: 'flex-start' },
  step: { flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 72 },
  stepBody: { marginInlineStart: 0, textAlign: 'center' },
  stepLabel: { textAlign: 'center', whiteSpace: 'nowrap' },
  separator: { marginTop: STEPPER_ICON_SIZE / 2 - 1, marginInline: 8 },
  stepIcon: {
    width: STEPPER_ICON_SIZE,
    height: STEPPER_ICON_SIZE,
    minWidth: STEPPER_ICON_SIZE,
    minHeight: STEPPER_ICON_SIZE,
    border: 0,
    borderRadius: 0,
    background: 'transparent',
    color: 'var(--app-brand)',
    '--stepper-icon-color': 'var(--app-brand)',
  },
  stepCompletedIcon: { color: 'var(--app-brand)' },
  stepIconContent: { color: 'var(--app-brand)' },
}

// #endregion
