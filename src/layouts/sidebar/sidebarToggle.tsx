import { Close, Menu } from '@mui/icons-material'
import { Fab, Tooltip } from '@mui/material'
import type { SxProps, Theme } from '@mui/material'

import { useDsMessages } from '@/locale'
import { motionOf } from '@/themes/motion'

import { useSidebarWidth } from './useSidebarWidth'

type SidebarToggleProps = {
  isOpen: boolean
  onToggle: () => void
  sx?: SxProps<Theme>
}

const TOGGLE_SIZE = 40

/** サイドバーの右の縁に、中心を合わせて浮かべる開閉ボタン */
export const SidebarToggle = ({ isOpen, onToggle, sx }: SidebarToggleProps) => {
  const { layout } = useDsMessages()
  const sidebarEdge = useSidebarWidth(isOpen)
  const Icon = isOpen ? Close : Menu

  return (
    <Tooltip
      title={isOpen ? layout.closeSidebar : layout.openSidebar}
      placement='left'
      enterDelay={2000}
      leaveDelay={200}>
      <Fab
        size='small'
        onClick={onToggle}
        disableRipple
        aria-expanded={isOpen}
        sx={{
          position: 'fixed',
          top: 32,
          left: `${sidebarEdge - TOGGLE_SIZE / 2}px`,
          width: TOGGLE_SIZE,
          height: TOGGLE_SIZE,
          minWidth: TOGGLE_SIZE,
          minHeight: TOGGLE_SIZE,
          zIndex: 1300,
          backgroundColor: 'background.paper',
          color: 'text.primary',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: 1,
          transition: motionOf(['left'], 'long'),
          ...sx,
        }}>
        <Icon />
      </Fab>
    </Tooltip>
  )
}
