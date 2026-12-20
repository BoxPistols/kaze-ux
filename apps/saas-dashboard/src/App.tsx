import AutoStoriesIcon from '@mui/icons-material/AutoStories'
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth'
import ContactsIcon from '@mui/icons-material/Contacts'
import DashboardIcon from '@mui/icons-material/Dashboard'
import FolderIcon from '@mui/icons-material/Folder'
import GroupIcon from '@mui/icons-material/Group'
import IntegrationInstructionsIcon from '@mui/icons-material/IntegrationInstructions'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import MapIcon from '@mui/icons-material/Map'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import RestaurantIcon from '@mui/icons-material/Restaurant'
import SettingsIcon from '@mui/icons-material/Settings'
import SummarizeIcon from '@mui/icons-material/Summarize'
import { lazy, Suspense } from 'react'
import {
  Navigate,
  Route,
  HashRouter as Router,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'

import { SpatialSettingsProvider } from '@/components/spatial/core'
import { ThemeProvider } from '@/components/ThemeProvider'
import {
  NotFoundView,
  PageErrorBoundary,
  PageLoading,
} from '@/components/ui/feedback'
import { KazeLogo } from '@/components/ui/logo'
import { CustomToaster } from '@/components/ui/toast'
import {
  LayoutWithSidebar,
  SidebarProvider,
  type AccountMenuType,
  type MenuItem as SidebarMenuItem,
} from '@/layouts/sidebar'
import { DsLocaleProvider } from '@/locale'
import { CalendarSettingsProvider } from '@/providers/CalendarSettingsProvider'
import { APP_LINKS } from '@/utils/appLinks'

/** React Router v7 の挙動を先取りする（未指定だと開発時に警告が出続ける） */
const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true }

// 画面ごとにコードを分割する。1 本にまとめると、ダッシュボードを開く
// だけで DataGrid・日付ピッカー・地図まで全部を取得することになる
const CalendarPage = lazy(() =>
  import('~/pages/CalendarPage').then((m) => ({ default: m.CalendarPage }))
)
const ContactsPage = lazy(() =>
  import('~/pages/ContactsPage').then((m) => ({ default: m.ContactsPage }))
)
const DashboardPage = lazy(() =>
  import('~/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
)
const IntegrationsPage = lazy(() =>
  import('~/pages/IntegrationsPage').then((m) => ({
    default: m.IntegrationsPage,
  }))
)
const InvoicesPage = lazy(() =>
  import('~/pages/InvoicesPage').then((m) => ({ default: m.InvoicesPage }))
)
const MapPage = lazy(() =>
  import('~/pages/MapPage').then((m) => ({ default: m.MapPage }))
)
const ProjectDetailPage = lazy(() =>
  import('~/pages/ProjectDetailPage').then((m) => ({
    default: m.ProjectDetailPage,
  }))
)
const ProjectFormPage = lazy(() =>
  import('~/pages/ProjectFormPage').then((m) => ({
    default: m.ProjectFormPage,
  }))
)
const ProjectsPage = lazy(() =>
  import('~/pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
)
const ReportsPage = lazy(() =>
  import('~/pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
)
const SettingsPage = lazy(() =>
  import('~/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
)
const TeamPage = lazy(() =>
  import('~/pages/TeamPage').then((m) => ({ default: m.TeamPage }))
)

const menuItems: SidebarMenuItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: <DashboardIcon />,
    href: '/dashboard',
    category: 'MAIN',
    description: 'Overview & KPIs',
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: <FolderIcon />,
    href: '/projects',
    category: 'MAIN',
    description: 'Project management',
  },
  {
    id: 'contacts',
    label: 'Contacts',
    icon: <ContactsIcon />,
    href: '/contacts',
    category: 'MAIN',
    description: 'Contacts & leads',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: <CalendarMonthIcon />,
    href: '/calendar',
    category: 'TOOLS',
    description: 'Schedule & events',
  },
  {
    id: 'invoices',
    label: 'Invoices',
    icon: <ReceiptLongIcon />,
    href: '/invoices',
    category: 'TOOLS',
    description: 'Billing & invoices',
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: <SummarizeIcon />,
    href: '/reports',
    category: 'TOOLS',
    description: 'Analytics & reports',
  },
  {
    id: 'team',
    label: 'Team',
    icon: <GroupIcon />,
    href: '/team',
    category: 'ORGANIZATION',
    description: 'Team members',
  },
  {
    id: 'map',
    label: 'Map',
    icon: <MapIcon />,
    href: '/map',
    category: 'ORGANIZATION',
    description: 'Office locations',
  },
  {
    id: 'integrations',
    label: 'Integrations',
    icon: <IntegrationInstructionsIcon />,
    href: '/integrations',
    category: 'ORGANIZATION',
    description: 'Connected services',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: <SettingsIcon />,
    href: '/settings',
    category: 'SYSTEM',
    description: 'App settings',
  },
  {
    id: 'kaze-design',
    label: 'Kaze Design System',
    icon: <KazeLogo size={20} title='' />,
    href: APP_LINKS.top(),
    category: 'APPS',
    description: 'トップページ',
  },
  {
    id: 'storybook',
    label: 'Storybook',
    icon: <AutoStoriesIcon />,
    href: APP_LINKS.storybook(),
    category: 'APPS',
    description: 'コンポーネント',
  },
  {
    id: 'logistics',
    label: 'KazeLogistics',
    icon: <LocalShippingIcon />,
    href: APP_LINKS.skyKaze(),
    category: 'APPS',
    description: '配送監視',
  },
  {
    id: 'kaze-eats',
    label: 'KazeEats',
    icon: <RestaurantIcon />,
    href: APP_LINKS.kazeEats(),
    category: 'APPS',
    description: 'フードデリバリー',
  },
]

const availablePaths = [
  '/',
  '/dashboard',
  '/projects',
  '/projects/new',
  '/contacts',
  '/calendar',
  '/reports',
  '/invoices',
  '/team',
  '/map',
  '/integrations',
  '/settings',
  /^\/projects\/.+/,
]

const AppContent = () => {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const accountMenu: AccountMenuType = {
    userName: 'Takeshi Yamada',
    userEmail: 'takeshi@example.com',
    menuItems: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: <DashboardIcon />,
        onClick: () => navigate('/dashboard'),
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: <SettingsIcon />,
        onClick: () => navigate('/settings'),
      },
    ],
  }

  return (
    <SidebarProvider>
      <LayoutWithSidebar
        availablePaths={availablePaths}
        fullWidthPaths={['/map']}
        sidebarExcludedPaths={[]}
        menuItems={menuItems}
        accountMenu={accountMenu}
        appName='Kaze Dashboard'
        defaultUrl='/dashboard'>
        {/* 画面コードの取得に失敗しても、サイドバーは残して再試行できるようにする */}
        <PageErrorBoundary resetKey={pathname}>
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path='/' element={<Navigate to='/dashboard' replace />} />
              <Route path='/dashboard' element={<DashboardPage />} />
              <Route path='/projects' element={<ProjectsPage />} />
              <Route path='/projects/new' element={<ProjectFormPage />} />
              <Route path='/projects/:id' element={<ProjectDetailPage />} />
              <Route path='/contacts' element={<ContactsPage />} />
              <Route path='/calendar' element={<CalendarPage />} />
              <Route path='/reports' element={<ReportsPage />} />
              <Route path='/invoices' element={<InvoicesPage />} />
              <Route path='/team' element={<TeamPage />} />
              <Route path='/map' element={<MapPage />} />
              <Route path='/integrations' element={<IntegrationsPage />} />
              <Route path='/settings' element={<SettingsPage />} />
              <Route
                path='*'
                element={<NotFoundView homePath='/dashboard' />}
              />
            </Routes>
          </Suspense>
        </PageErrorBoundary>
      </LayoutWithSidebar>
      <CustomToaster />
    </SidebarProvider>
  )
}

const App = () => {
  return (
    <DsLocaleProvider locale='en'>
      {/* 動きを減らす・立体の品質の設定（Settings で変える）を全画面に配る。
          reduce のとき、DS の useReducedMotion() も配下でまとめて true になる */}
      <SpatialSettingsProvider>
        <ThemeProvider>
          <CalendarSettingsProvider>
            <Router future={ROUTER_FUTURE}>
              <AppContent />
            </Router>
          </CalendarSettingsProvider>
        </ThemeProvider>
      </SpatialSettingsProvider>
    </DsLocaleProvider>
  )
}

export { App }
