import { ChevronRight as ExpandIcon } from '@mui/icons-material'
import {
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
} from '@mui/material'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'

import { touchTargets } from '@/themes/breakpoints'
import { motionOf } from '@/themes/motion'
import { COARSE_POINTER_QUERY } from '@/themes/touchTarget'

import type { MenuItem } from './types'

type MenuItemButtonProps = {
  item: MenuItem
  /** 現在地を指している項目か */
  isActive: boolean
  /** 現在のページそのものを指す項目か（下の階層にいるときは含めない） */
  isCurrentPage?: boolean
  /** サイドバーが開いているか（閉じている間はアイコンだけを出す） */
  isOpen: boolean
  /** 下位の項目を持つか */
  hasChildren: boolean
  /** 下位の項目を出しているか */
  isExpanded: boolean
  /** リンクを選んだときに呼ぶ */
  onClose: () => void
  /** 下位の項目の開閉を切り替えるときに呼ぶ */
  onToggleExpanded: (itemId: string) => void
  /** 下位の一覧の id（出している間だけ渡す） */
  submenuId?: string
  /** 下位の一覧。項目の中に置き、階層を読み上げに伝える */
  children?: ReactNode
}

const ROW_HEIGHT = 36

const rowSx = (isOpen: boolean) => ({
  // 開閉ボタンは button なので、指定しないと文字の幅までしか広がらない
  width: '100%',
  height: ROW_HEIGHT,
  minHeight: ROW_HEIGHT,
  // 項目どうしが隣り合うので、透明な範囲を足さずに項目自体を高くする
  [COARSE_POINTER_QUERY]: {
    height: touchTargets.minimum,
    minHeight: touchTargets.minimum,
  },
  px: isOpen ? 2.5 : 0,
  justifyContent: 'center',
  // 選択中の塗りはテーマが持つ。キーボードで来たときに MUI の既定の
  // 薄い塗りへ変わると、白い文字が読めなくなるのでここで濃い塗りを保つ
  '&.Mui-selected.Mui-focusVisible': {
    backgroundColor: 'primary.dark',
  },
})

const iconSx = (isOpen: boolean) => ({
  minWidth: 0,
  width: isOpen ? 'auto' : '100%',
  mr: isOpen ? 2 : 0,
  alignItems: 'center',
  justifyContent: 'center',
  color: 'text.secondary',
  '& svg': { width: '1.25rem', height: '1.25rem' },
})

const linkTo = (href: string) =>
  href.startsWith('http')
    ? { component: 'a' as const, href }
    : { component: Link, to: href }

/**
 * サイドバーの 1 項目。
 * 下位を持つ項目は開閉ボタン、それ以外はリンクになる。
 * 閉じたサイドバーには下位を出す場所が無いので、常にリンクにする
 */
export const MenuItemButton = ({
  item,
  isActive,
  isCurrentPage,
  isOpen,
  hasChildren,
  isExpanded,
  onClose,
  onToggleExpanded,
  submenuId,
  children,
}: MenuItemButtonProps) => {
  const icon = <ListItemIcon sx={iconSx(isOpen)}>{item.icon}</ListItemIcon>

  const row =
    hasChildren && isOpen ? (
      <ListItemButton
        component='button'
        type='button'
        selected={isActive}
        aria-expanded={Boolean(isExpanded)}
        aria-controls={submenuId}
        onClick={() => onToggleExpanded(item.id)}
        sx={rowSx(isOpen)}>
        {icon}
        <ListItemText primary={item.label} />
        <ExpandIcon
          aria-hidden
          sx={{
            fontSize: '1rem',
            mx: 1.5,
            transform: isExpanded ? 'rotate(90deg)' : 'none',
            transition: motionOf(['transform'], 'short'),
          }}
        />
      </ListItemButton>
    ) : (
      <ListItemButton
        {...linkTo(item.href)}
        selected={isActive}
        aria-current={isCurrentPage ? 'page' : undefined}
        onClick={onClose}
        sx={rowSx(isOpen)}>
        {icon}
        {isOpen && <ListItemText primary={item.label} />}
      </ListItemButton>
    )

  return (
    <ListItem disablePadding sx={{ display: 'block', mb: 0.5 }}>
      {/* 名前が見えている間はツールチップを出さない。包む形は変えず、
          開閉で項目が作り直されてフォーカスが外れるのを防ぐ */}
      <Tooltip
        title={isOpen ? null : item.label}
        placement='right'
        enterDelay={500}
        leaveDelay={200}>
        {row}
      </Tooltip>
      {children}
    </ListItem>
  )
}
