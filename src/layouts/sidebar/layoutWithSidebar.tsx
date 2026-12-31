import MenuIcon from '@mui/icons-material/Menu'
import { Box, IconButton, Typography, useMediaQuery } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

import { ThemeToggle } from '@/components/ui/themeToggle'
import { useDsMessages } from '@/locale'
import type { ContainerMaxWidthVariant } from '@/themes/breakpoints'
import { motionOf } from '@/themes/motion'

import {
  CONTAINER_MAX_WIDTH,
  MAIN_ELEMENT_PADDING_BOTTOM_SPACING,
  MAIN_ELEMENT_PADDING_TOP_SPACING,
  MOBILE_TOP_BAR_HEIGHT,
} from './constants'
import { Sidebar, type SidebarProps } from './sidebar'
import { useSidebar } from './sidebarContext'
import { matchesAnyPath, toCssMaxWidth } from './utils'

/** パスの指定。文字列は完全一致、正規表現は一致する箇所があるかで見る */
type PathPattern = string | RegExp

/**
 * パスの一覧ごとに、外枠の出し方が決まる。どの一覧に入れるかは画面の側が選ぶ。
 *
 * @example
 * ```tsx
 * <LayoutWithSidebar
 *   appName='Shop Admin'
 *   defaultUrl='/orders'
 *   menuItems={menuItems}
 *   accountMenu={{ userName: 'Aoi' }}
 *   availablePaths={['/orders', /^\/orders\/\d+$/, '/editor', '/print']}
 *   fullWidthPaths={['/editor']}
 *   sidebarExcludedPaths={['/print']}
 *   sidebarCollapsedPaths={['/editor']}>
 *   <Outlet />
 * </LayoutWithSidebar>
 * ```
 */
export type LayoutWithSidebarProps = {
  /** アプリに在るパス。どれにも当たらない画面（404 など）は外枠なしで出す */
  availablePaths: PathPattern[]
  /** 余白も幅の上限も付けず、残りの領域を全部使うパス */
  fullWidthPaths: PathPattern[]
  /** サイドバーを出さないパス */
  sidebarExcludedPaths: PathPattern[]
  /** 移ってきたときにサイドバーを閉じるパス。利用者はあとから開ける */
  sidebarCollapsedPaths?: PathPattern[]
  /** 幅の上限が付いた本文を、左右の中央に置く */
  centerContent?: boolean
  /**
   * 本文の幅の上限。
   * 名前（`standard` / `narrow` / `wide`）で渡すとテーマの
   * `layout.containerMaxWidth` の値になり、`full` は上限なし。
   * 名前に合わないときは、数値を px、文字列を CSS の値（`80ch` など）として使う。
   * 文章や入力欄は `narrow`、列の多い表は `wide` が目安
   * @default 'standard'
   */
  maxWidth?: ContainerMaxWidthVariant | number | string
  children: React.ReactNode
} & Required<
  Pick<SidebarProps, 'accountMenu' | 'menuItems' | 'appName' | 'defaultUrl'>
>

export const LayoutWithSidebar = ({
  children,
  availablePaths,
  fullWidthPaths,
  sidebarExcludedPaths,
  sidebarCollapsedPaths = [],
  maxWidth = 'standard',
  centerContent = false,
  ...sidebarProps
}: LayoutWithSidebarProps) => {
  // Context APIからサイドバーの状態を取得
  const {
    isSidebarOpen,
    setSidebarOpen,
    toggleSidebar,
    sidebarWidth,
    isMobile,
  } = useSidebar()

  const { layout } = useDsMessages()

  // テーマとレスポンシブ判定
  const theme = useTheme()
  const laptopBreakpoint = theme.breakpoints.values.lg || 1366
  const desktopBreakpoint = theme.breakpoints.values.xl || 1920
  // SSR時はデスクトップをデフォルトと仮定
  const isLaptop = useMediaQuery(
    `(min-width:${laptopBreakpoint}px) and (max-width:${desktopBreakpoint - 1}px)`,
    { defaultMatches: false }
  )

  // 現在のパスを取得
  const location = useLocation()
  const pathname = location.pathname || '/'

  const isValidPath = matchesAnyPath(availablePaths, pathname)
  const shouldApplySidebar = !matchesAnyPath(sidebarExcludedPaths, pathname)
  const shouldUseFullWidth = matchesAnyPath(fullWidthPaths, pathname)
  const shouldCollapseSidebar = matchesAnyPath(sidebarCollapsedPaths, pathname)

  // 前回のパスを記憶
  const prevPathRef = useRef(pathname)

  // サイドバー自動折りたたみ（パス遷移時のみ）
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      // 狭い画面では重ねて開いているので、遷移したら必ず閉じる
      if ((shouldCollapseSidebar || isMobile) && isSidebarOpen) {
        setSidebarOpen(false)
      }
      prevPathRef.current = pathname
    }
  }, [pathname, shouldCollapseSidebar, isMobile, isSidebarOpen, setSidebarOpen])

  // サイドバーを閉じる（メニューアイテムクリック時は呼ばれないようにする）
  const handleSidebarClose = () => {
    // 常設表示では何もしない（メニューを選んでもサイドバーは閉じない）。
    // 狭い画面では本文を覆っているので、選んだら閉じる
    if (isMobile) setSidebarOpen(false)
  }

  const hasSidebar = isValidPath && shouldApplySidebar
  // 狭い画面では、メニューを開くボタンの置き場として上部バーを常設する
  const hasMobileTopBar = isMobile && hasSidebar
  const mobileTopOffset = hasMobileTopBar ? MOBILE_TOP_BAR_HEIGHT : 0

  // 共通のメインコンテンツスタイル
  const getMainContentStyles = () => {
    if (!isValidPath || shouldUseFullWidth) {
      // 余白を付けずに端まで使う。サイドバーは固定で浮いているので、その幅だけ避ける
      return {
        marginLeft: hasSidebar ? `${sidebarWidth}px` : undefined,
        width: hasSidebar ? `calc(100% - ${sidebarWidth}px)` : '100%',
        height: hasMobileTopBar
          ? `calc(100vh - ${mobileTopOffset}px)`
          : '100vh',
        marginTop: hasMobileTopBar ? `${mobileTopOffset}px` : undefined,
        position: 'relative' as const,
        transition: motionOf(['margin-left', 'width'], 'long'),
      }
    }

    // 狭い画面。サイドバーは本文の上に重なるので、横の余白は取らない
    if (isMobile) {
      return {
        width: '100%',
        minWidth: 0,
        minHeight: '100vh',
        height: 'auto',
        padding: 2,
        paddingTop: `calc(${theme.spacing(2)} + ${mobileTopOffset}px)`,
        paddingBottom: MAIN_ELEMENT_PADDING_BOTTOM_SPACING,
        transition: motionOf(['margin-left', 'width'], 'long'),
      }
    }

    // 通常レイアウト（サイドバー考慮）
    const contentMaxWidth = toCssMaxWidth(
      maxWidth,
      theme.layout?.containerMaxWidth ?? CONTAINER_MAX_WIDTH
    )

    // 環境別のマージンとパディング
    const sideMargin = isLaptop ? 16 : 24
    const contentPadding = isLaptop ? 2 : 3

    return {
      marginLeft: `${sidebarWidth + sideMargin}px`,
      width: `calc(100% - ${sidebarWidth + sideMargin}px)`,
      minHeight: '100vh',
      height: 'auto',
      overflow: 'auto',
      padding: contentPadding,
      paddingTop: MAIN_ELEMENT_PADDING_TOP_SPACING,
      paddingBottom: MAIN_ELEMENT_PADDING_BOTTOM_SPACING,
      transition: motionOf(['margin-left', 'width'], 'long'),
      ...(contentMaxWidth !== undefined && {
        maxWidth: contentMaxWidth,
        ...(centerContent && {
          marginLeft: 'auto',
          marginRight: 'auto',
        }),
      }),
    }
  }

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* サイドバーコンポーネント（固定位置） */}
      {hasSidebar && !isMobile && (
        <Box
          sx={{
            position: 'fixed',
            top: 0,
            left: 0,
            zIndex: 10,
            height: '100vh',
          }}>
          <Sidebar
            isOpen={isSidebarOpen}
            onClose={handleSidebarClose}
            onToggle={toggleSidebar}
            pathname={pathname}
            {...sidebarProps}
          />
        </Box>
      )}

      {/* 狭い画面: 上部バー + 本文の上に重ねて開くサイドバー */}
      {hasMobileTopBar && (
        <>
          <Box
            component='header'
            sx={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 10,
              height: MOBILE_TOP_BAR_HEIGHT,
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              px: 0.5,
              // 右上に固定されたテーマ切替ボタンと重ならないよう空ける
              pr: 6,
              bgcolor: 'background.paper',
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}>
            <IconButton
              onClick={toggleSidebar}
              aria-label={layout.openSidebar}
              aria-expanded={isSidebarOpen}
              sx={{ color: 'text.primary' }}>
              <MenuIcon />
            </IconButton>
            <Typography
              component='span'
              variant='body2'
              noWrap
              sx={{ fontWeight: 'bold', color: 'text.primary' }}>
              {sidebarProps.appName}
            </Typography>
          </Box>
          <Sidebar
            overlay
            isOpen={isSidebarOpen}
            onClose={handleSidebarClose}
            onToggle={toggleSidebar}
            pathname={pathname}
            {...sidebarProps}
          />
        </>
      )}

      {/* 右上に固定で浮くので、端まで使う画面では中身に重なる。そこには出さない */}
      {!shouldUseFullWidth && <ThemeToggle />}

      {/* メインコンテンツエリア */}
      <Box component='main' sx={getMainContentStyles()}>
        {children}
      </Box>
    </Box>
  )
}
