import { Menu as MenuIcon } from '@mui/icons-material'
import { Box, Divider, Drawer, IconButton, Stack } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useState } from 'react'

import { useDsMessages } from '@/locale'
import { motionOf } from '@/themes/motion'

import { AccountMenu } from './accountMenu'
import { OVERLAY_WIDTH } from './constants'
import { MenuCategory } from './menuCategory'
import { SidebarHeader } from './sidebarHeader'
import { useSidebarWidth } from './useSidebarWidth'
import { groupMenuItemsByCategory } from './utils'

import type { AccountMenu as AccountMenuType, MenuItem } from './types'

/**
 * サイドバーコンポーネントのProps型定義
 */
export type SidebarProps = {
  /** サイドバーの開閉状態 */
  isOpen: boolean
  /** サイドバーを閉じるコールバック */
  onClose: () => void
  /** サイドバーの開閉を切り替えるコールバック */
  onToggle: () => void
  /** メニューアイテム配列（オプション） */
  menuItems?: MenuItem[]
  /** アプリケーション名（オプション） */
  appName?: string
  /** 現在のパス名（オプション） */
  pathname?: string
  /** デフォルトのURL（オプション） */
  defaultUrl?: string
  /** アカウントメニュー */
  accountMenu?: AccountMenuType
  /** タイトルの文字色（オプション） */
  titleColor?: string
  /** タイトルの背景色（オプション） */
  titleBackgroundColor?: string
  /**
   * 狭い画面用の表示にする。
   * 本文の横に常設せず、開いたときだけ本文の上に重ねる
   * @default false
   */
  overlay?: boolean
}

/**
 * サイドバー。置き方（常設・重ね表示）だけをここで選び、
 * 中身は SidebarPanel が両方に同じものを出す
 */
export const Sidebar = ({ overlay = false, ...panelProps }: SidebarProps) => {
  const { isOpen, onToggle } = panelProps
  const [expandedItems, toggleExpanded] = useExpandedItems(isOpen)
  const width = useSidebarWidth(isOpen)

  const panel = (
    <SidebarPanel
      {...panelProps}
      // 重ね表示は、閉じると画面から消える。細い列の形にはしない
      isOpen={overlay || isOpen}
      isOpaque={overlay}
      expandedItems={expandedItems}
      onToggleExpanded={toggleExpanded}
    />
  )

  if (overlay) {
    return (
      <Drawer
        variant='temporary'
        open={isOpen}
        onClose={onToggle}
        ModalProps={{ keepMounted: true }}
        sx={{
          '& .MuiDrawer-paper': {
            width: OVERLAY_WIDTH,
            maxWidth: '85vw',
            boxSizing: 'border-box',
            overflowX: 'hidden',
          },
        }}>
        {panel}
      </Drawer>
    )
  }

  // 場所を取る外側と面を同じ幅・同じ動きにし、本文との間に隙間を作らない
  const dockedWidthSx = { width, transition: motionOf(['width'], 'long') }

  return (
    <Drawer
      variant='permanent'
      open
      sx={{
        ...dockedWidthSx,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          ...dockedWidthSx,
          position: 'relative',
          height: '100vh',
          boxSizing: 'border-box',
          overflowX: 'hidden',
          backgroundColor: 'transparent',
          borderRight: '1px solid',
          borderColor: 'divider',
          boxShadow: 2,
        },
      }}>
      {panel}
    </Drawer>
  )
}

/** 下位を出している項目を覚える。サイドバーを閉じたら忘れる */
const useExpandedItems = (isOpen: boolean) => {
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    {}
  )
  const [wasOpen, setWasOpen] = useState(isOpen)

  // effect で消すと、消える前の形が一度描かれる
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen)
    setExpandedItems({})
  }

  const toggle = (itemId: string) =>
    setExpandedItems((current) => ({ ...current, [itemId]: !current[itemId] }))

  return [expandedItems, toggle] as const
}

type SidebarPanelProps = Omit<SidebarProps, 'overlay'> & {
  /** 面を透かさない（重ね表示では背後が本文なので、透かすと読めない） */
  isOpaque: boolean
  expandedItems: Record<string, boolean>
  onToggleExpanded: (itemId: string) => void
}

/** 上から、見出し・開くボタン・メニュー・アカウント */
const SidebarPanel = ({
  menuItems = [],
  appName = 'Kaze UX',
  pathname = '',
  defaultUrl = '/',
  accountMenu,
  isOpaque,
  expandedItems,
  onToggleExpanded,
  // 残りは開閉と見出しの配色。見出しへそのまま渡す
  ...headerProps
}: SidebarPanelProps) => {
  const { isOpen, onClose, onToggle } = headerProps
  return (
    <Box
      sx={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        ...(isOpaque
          ? { backgroundColor: 'background.paper' }
          : {
              backgroundColor: (theme) =>
                alpha(theme.palette.background.paper, 0.8),
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
            }),
      }}>
      <SidebarHeader
        {...headerProps}
        appName={appName}
        defaultUrl={defaultUrl}
      />

      {!isOpen && <RailOpener onOpen={onToggle} />}

      <Stack
        component='nav'
        aria-label={appName}
        divider={<Divider sx={{ mx: 2 }} />}
        // メニューが長いときはここだけを送り、アカウントを常に見せておく
        sx={{ flex: 1, minHeight: 0, mt: 1, overflowX: 'hidden' }}>
        {Object.entries(groupMenuItemsByCategory(menuItems)).map(
          ([category, items]) => (
            <MenuCategory
              key={category}
              category={category}
              items={items}
              isOpen={isOpen}
              onClose={onClose}
              expandedItems={expandedItems}
              onToggleExpanded={onToggleExpanded}
              pathname={pathname}
            />
          )
        )}
      </Stack>

      <Box sx={{ pb: 1 }}>
        {accountMenu && <AccountMenu {...accountMenu} isOpen={isOpen} />}
      </Box>
    </Box>
  )
}

/** アイコンだけの列に置く、サイドバーを開くボタン */
const RailOpener = ({ onOpen }: { onOpen: () => void }) => {
  const { layout } = useDsMessages()
  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 2, my: 1 }}>
        <IconButton
          size='small'
          onClick={onOpen}
          aria-label={layout.openSidebar}
          aria-expanded={false}
          sx={{ color: 'text.secondary' }}>
          <MenuIcon fontSize='small' />
        </IconButton>
      </Box>
      <Divider sx={{ mx: 2 }} />
    </>
  )
}
