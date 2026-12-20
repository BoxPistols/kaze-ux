import DarkModeIcon from '@mui/icons-material/DarkMode'
import HomeIcon from '@mui/icons-material/Home'
import LightModeIcon from '@mui/icons-material/LightMode'
import PersonIcon from '@mui/icons-material/Person'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import RestaurantMenuIcon from '@mui/icons-material/RestaurantMenu'
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart'
import {
  Box,
  AppBar,
  Toolbar,
  Typography,
  Badge,
  BottomNavigation,
  BottomNavigationAction,
  useMediaQuery,
} from '@mui/material'
import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { lazy, Suspense, useState, useCallback, useMemo } from 'react'
import {
  HashRouter,
  Routes,
  Route,
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom'

// 初期チャンクを小さく保つため、殻の入口（index）ではなく部品のファイルから直接読む
import { SpatialSettingsProvider } from '@/components/spatial/core/SpatialSettingsProvider'
import { AppSwitcher } from '@/components/ui/AppSwitcher'
import { PageErrorBoundary, PageLoading } from '@/components/ui/feedback'
import { IconButton } from '@/components/ui/icon-button'
import { CustomToaster } from '@/components/ui/toast'
import { DsLocaleProvider } from '@/locale'

import { CartBar } from '~/components/CartBar'
import { selectItemCount, useCartStore } from '~/data/cart'
import { HomePage } from '~/pages/HomePage'
import { KE_GREEN, KE_ON_GREEN, keWordmarkColor } from '~/theme/colors'
import { keDarkTheme, keLightTheme } from '~/theme/keTheme'
import { BOTTOM_NAV_HEIGHT, HEADER_HEIGHT } from '~/theme/layout'
import { pluralize } from '~/utils/format'

type ThemeMode = 'light' | 'dark'

// hookUseTheme ではなく独自管理: KazeEats は専用テーマ (keLightTheme/keDarkTheme) を使用し、
// localStorage キーも他アプリと分離するため。
// SaaS Dashboard は共通 ThemeProvider + CssVarsProvider を利用するが、
// 本アプリはブランドカラー専用のため独立した ThemeProvider/useState で管理する。
// 最初に開くホームだけを先に読み、残りは開いたときに取得する。
// 1 本にまとめると、注文履歴でしか使わない DataGrid までホームで読む
const CartPage = lazy(() =>
  import('~/pages/CartPage').then((m) => ({ default: m.CartPage }))
)
const OrderHistoryPage = lazy(() =>
  import('~/pages/OrderHistoryPage').then((m) => ({
    default: m.OrderHistoryPage,
  }))
)
const OrderTrackingPage = lazy(() =>
  import('~/pages/OrderTrackingPage').then((m) => ({
    default: m.OrderTrackingPage,
  }))
)
const ProfilePage = lazy(() =>
  import('~/pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
)
const RestaurantPage = lazy(() =>
  import('~/pages/RestaurantPage').then((m) => ({ default: m.RestaurantPage }))
)

/** React Router v7 の挙動を先取りする（未指定だと開発時に警告が出続ける） */
const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true }

/** トーストをヘッダーの下に出すための余白 */
const TOAST_OFFSET = { top: HEADER_HEIGHT + 8 }

const THEME_STORAGE_KEY = 'kaze-eats-theme'
/** 改名前のキー。読むだけで書かない（次回保存で新キーに移る） */
const LEGACY_THEME_STORAGE_KEY = 'ubereats-theme' // brand-check-allow: ubereats — 改名前キーの読み取り互換

const getInitialMode = (): ThemeMode => {
  if (typeof window === 'undefined') return 'light'
  const saved =
    localStorage.getItem(THEME_STORAGE_KEY) ??
    localStorage.getItem(LEGACY_THEME_STORAGE_KEY)
  if (saved === 'dark' || saved === 'light') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

const navItems = [
  { label: 'Home', path: '/', icon: <HomeIcon aria-hidden='true' /> },
  {
    label: 'Orders',
    path: '/orders',
    icon: <ReceiptLongIcon aria-hidden='true' />,
  },
  {
    label: 'Cart',
    path: '/cart',
    icon: <ShoppingCartIcon aria-hidden='true' />,
  },
  {
    label: 'Account',
    path: '/profile',
    icon: <PersonIcon aria-hidden='true' />,
  },
]

const isNavActive = (path: string, pathname: string) =>
  path === '/' ? pathname === '/' : pathname.startsWith(path)

const showsCartBar = (pathname: string) =>
  pathname === '/' || pathname.startsWith('/restaurant/')

const BADGE_SX = {
  '& .MuiBadge-badge': {
    bgcolor: 'keGreen.main',
    color: 'keGreen.contrastText',
  },
} as const

const renderNavIcon = (item: (typeof navItems)[0], cartCount: number) =>
  item.label === 'Cart' ? (
    <Badge badgeContent={cartCount} sx={BADGE_SX}>
      {item.icon}
    </Badge>
  ) : (
    item.icon
  )

const AppContent = ({
  mode,
  onToggleMode,
}: {
  mode: ThemeMode
  onToggleMode: () => void
}) => {
  const location = useLocation()
  const navigate = useNavigate()
  const isDarkMode = mode === 'dark'
  const cartCount = useCartStore(selectItemCount)
  const isMobile = useMediaQuery('(max-width:768px)')

  const currentTab = navItems.findIndex((item) =>
    isNavActive(item.path, location.pathname)
  )

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        bgcolor: 'background.default',
      }}>
      <AppBar
        position='sticky'
        elevation={0}
        // テーマは AppBar の高さを 44px に固定している。ロゴと操作が収まる高さに
        // 広げ、下に貼り付く要素（店舗ページのカテゴリ列）と同じ定数を使う
        sx={{
          height: HEADER_HEIGHT,
          bgcolor: 'background.paper',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}>
        <Toolbar
          disableGutters
          // テーマの Toolbar はメディアクエリ付きで minHeight を決めているので、
          // 同じ形で上書きしないと効かない
          sx={{
            height: HEADER_HEIGHT,
            '@media(min-width:0px)': { minHeight: HEADER_HEIGHT },
          }}>
          <Box
            sx={{
              maxWidth: 1200,
              width: '100%',
              mx: 'auto',
              px: { xs: 2, md: 3 },
              display: 'flex',
              alignItems: 'center',
            }}>
            {/* Logo */}
            <Box
              component={Link}
              to='/'
              aria-label='KazeEats home'
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                mr: 'auto',
                textDecoration: 'none',
                color: 'inherit',
                outline: 'none',
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: KE_GREEN,
                  outlineOffset: 4,
                  borderRadius: 1,
                },
              }}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 36,
                  height: 36,
                  borderRadius: 2,
                  bgcolor: KE_GREEN,
                  flexShrink: 0,
                }}>
                <RestaurantMenuIcon
                  sx={{ color: KE_ON_GREEN, fontSize: 22 }}
                  aria-hidden='true'
                />
              </Box>
              <Typography
                sx={{
                  fontWeight: 700,
                  // 3:1 で足りる「大きい文字」の下限は太字 18.66px。全幅でそれ以上にする
                  fontSize: '1.4rem',
                  letterSpacing: '-0.03em',
                  color: 'text.primary',
                  lineHeight: 1,
                }}>
                Kaze
                <Box
                  component='span'
                  // ブランドの緑をそのまま白地に置くと 2.38:1。
                  // 面はモードで変わるので、置く面を渡して都度決める
                  sx={(t) => ({
                    color: keWordmarkColor(t.palette.background.paper),
                  })}>
                  Eats
                </Box>
              </Typography>
            </Box>

            {/* Desktop Navigation */}
            {!isMobile && (
              <Box
                component='nav'
                aria-label='Main navigation'
                sx={{ display: 'flex', alignItems: 'center', gap: 1, mr: 2 }}>
                {navItems
                  .filter((item) => item.path !== '/cart')
                  .map((item) => {
                    const isActive = isNavActive(item.path, location.pathname)
                    return (
                      <Box
                        key={item.label}
                        component={Link}
                        to={item.path}
                        aria-current={isActive ? 'page' : undefined}
                        sx={{
                          px: 3,
                          py: 2,
                          borderRadius: 1,
                          fontSize: 14,
                          fontWeight: isActive ? 700 : 400,
                          color: isActive ? 'text.primary' : 'text.secondary',
                          textDecoration: 'none',
                          '&:hover': {
                            color: 'text.primary',
                            bgcolor: 'action.hover',
                          },
                          '&:focus-visible': {
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                            outlineOffset: 2,
                          },
                        }}>
                        {item.label}
                      </Box>
                    )
                  })}
                {/* カートは点数が見えるボタンにする。空のときも位置は変えない */}
                <Box
                  component={Link}
                  to='/cart'
                  aria-label={
                    cartCount > 0
                      ? `Cart, ${pluralize(cartCount, 'item')}`
                      : 'Cart, empty'
                  }
                  aria-current={
                    location.pathname === '/cart' ? 'page' : undefined
                  }
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    ml: 2,
                    px: 4,
                    height: 40,
                    borderRadius: 999,
                    fontSize: 14,
                    fontWeight: 700,
                    textDecoration: 'none',
                    fontVariantNumeric: 'tabular-nums',
                    bgcolor: cartCount > 0 ? 'primary.main' : 'action.hover',
                    color:
                      cartCount > 0 ? 'primary.contrastText' : 'text.primary',
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'text.primary',
                      outlineOffset: 2,
                    },
                  }}>
                  <ShoppingCartIcon aria-hidden='true' sx={{ fontSize: 20 }} />
                  {cartCount > 0 ? `Cart · ${cartCount}` : 'Cart'}
                </Box>
              </Box>
            )}

            {/* Theme Toggle */}
            <IconButton
              onClick={onToggleMode}
              tooltip={isDarkMode ? 'Light mode' : 'Dark mode'}
              aria-label={
                isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'
              }
              size='medium'>
              {isDarkMode ? <LightModeIcon /> : <DarkModeIcon />}
            </IconButton>

            {/* アプリ切替 */}
            <AppSwitcher currentApp='kaze-eats' />
          </Box>
        </Toolbar>
      </AppBar>

      <Box component='main' sx={{ flex: 1, pb: isMobile ? 8 : 0 }}>
        {/* 画面コードの取得に失敗しても、ヘッダーとナビは残して再試行できるようにする */}
        <PageErrorBoundary resetKey={location.pathname}>
          <Suspense
            fallback={
              <PageLoading sx={{ maxWidth: 1200, mx: 'auto', p: 3 }} />
            }>
            <Routes>
              <Route path='/' element={<HomePage />} />
              <Route path='/restaurant/:id' element={<RestaurantPage />} />
              <Route path='/cart' element={<CartPage />} />
              <Route path='/orders' element={<OrderHistoryPage />} />
              <Route path='/orders/:id' element={<OrderTrackingPage />} />
              <Route path='/profile' element={<ProfilePage />} />
              <Route path='*' element={<Navigate to='/' replace />} />
            </Routes>
          </Suspense>
        </PageErrorBoundary>
      </Box>

      {/* Mobile Bottom Navigation */}
      {isMobile && (
        <BottomNavigation
          component='nav'
          aria-label='Main navigation'
          value={currentTab >= 0 ? currentTab : 0}
          onChange={(_e, newValue) => navigate(navItems[newValue].path)}
          showLabels
          sx={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            height: BOTTOM_NAV_HEIGHT,
            borderTop: '1px solid',
            borderColor: 'divider',
            zIndex: 1200,
            bgcolor: 'background.paper',
          }}>
          {navItems.map((item) => (
            <BottomNavigationAction
              key={item.label}
              label={item.label}
              icon={renderNavIcon(item, cartCount)}
              sx={{
                minWidth: 64,
                '& .MuiSvgIcon-root': { fontSize: 24 },
                '& .MuiBottomNavigationAction-label': {
                  fontSize: '0.86rem',
                  mt: 0.25,
                },
              }}
            />
          ))}
        </BottomNavigation>
      )}

      {/* 選んでいる最中の画面でだけ出す。カート画面自身や注文の追跡では出さない */}
      {isMobile && showsCartBar(location.pathname) && <CartBar />}

      {/* 下に出すとモバイルの下部ナビとカートバーに重なるので上に出す。
          ヘッダーの操作（戻る・カート）を塞がないよう、その分だけ下げる */}
      <CustomToaster position='top-center' offset={TOAST_OFFSET} />
    </Box>
  )
}

const App = () => {
  const [mode, setMode] = useState<ThemeMode>(getInitialMode)
  const theme = useMemo(
    () => (mode === 'dark' ? keDarkTheme : keLightTheme),
    [mode]
  )
  const toggleMode = useCallback(() => {
    setMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      localStorage.setItem(THEME_STORAGE_KEY, next)
      return next
    })
  }, [])

  return (
    <DsLocaleProvider locale='en'>
      {/* 動きを減らす・立体の品質の設定（Account で変える）と canvas の枠を全画面に配る。
          reduce のとき、DS の useReducedMotion() も配下でまとめて true になる */}
      <SpatialSettingsProvider>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <HashRouter future={ROUTER_FUTURE}>
            <AppContent mode={mode} onToggleMode={toggleMode} />
          </HashRouter>
        </ThemeProvider>
      </SpatialSettingsProvider>
    </DsLocaleProvider>
  )
}

export { App }
