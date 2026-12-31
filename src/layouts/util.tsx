import {
  AppBar as MuiAppBar,
  Drawer as MuiDrawer,
  type AppBarProps as MuiAppBarProps,
  type DrawerProps as MuiDrawerProps,
} from '@mui/material'
import { styled } from '@mui/material/styles'
import type { ComponentProps, ComponentType } from 'react'

import { getLayoutValue, LAYOUT_CONSTANTS } from '@/constants/layout'
import { motionOf } from '@/themes/motion'

type WithOpen<Props> = Props & {
  /** ドロワーが開いているか */
  open?: boolean
}

const OPEN_WIDTH = getLayoutValue(LAYOUT_CONSTANTS.SIDEBAR.WIDTH_OPENED)

/** 面の右の罫線 1px を足し、アイコンの置き場を罫線に食わせない */
const RAIL_WIDTH = {
  narrow: getLayoutValue(56 + 1),
  regular: getLayoutValue(LAYOUT_CONSTANTS.SIDEBAR.WIDTH_CLOSED + 1),
}

/** 上部バーとドロワーは縁が接して動くので、同じ時間と曲線を使う */
const slide = (properties: string[], open?: boolean) =>
  motionOf(properties, open ? 'macro' : 'short', 'sharp')

const isOwnProp = (prop: PropertyKey) => prop !== 'open'

/** ドロワーが開いた分だけ、左端と幅を詰める上部バー */
export const AppBar: ComponentType<WithOpen<MuiAppBarProps>> = styled(
  MuiAppBar,
  { shouldForwardProp: isOwnProp }
)<WithOpen<MuiAppBarProps>>(({ theme, open }) => {
  const offset = open ? OPEN_WIDTH : '0px'
  return {
    zIndex: theme.zIndex.drawer + 1,
    marginLeft: offset,
    width: `calc(100% - ${offset})`,
    transition: slide(['width', 'margin'], open),
  }
})

/**
 * 閉じるとアイコンの列だけが残るドロワー。
 * 場所を取る外側と、固定で描かれる面の幅がずれないよう、
 * 幅は CSS 変数 1 つで決めて両方から参照する
 */
export const Drawer: ComponentType<WithOpen<MuiDrawerProps>> = styled(
  MuiDrawer,
  { shouldForwardProp: isOwnProp }
)<WithOpen<MuiDrawerProps>>(({ theme, open }) => {
  const surface = {
    width: 'var(--nav-width)',
    overflowX: 'hidden',
    transition: slide(['width'], open),
  } as const

  return {
    '--nav-width': open ? OPEN_WIDTH : RAIL_WIDTH.narrow,
    [theme.breakpoints.up('sm')]: {
      '--nav-width': open ? OPEN_WIDTH : RAIL_WIDTH.regular,
    },
    ...surface,
    flexShrink: 0,
    boxSizing: 'border-box',
    whiteSpace: 'nowrap',
    '& .MuiDrawer-paper': surface,
  }
})

/** 上部バーの高さの分だけ、ドロワーの中身を下げる */
export const DrawerHeader: ComponentType<ComponentProps<'div'>> = styled('div')(
  ({ theme }) => [
    theme.mixins.toolbar,
    { display: 'flex', justifyContent: 'flex-end', alignItems: 'center' },
  ]
)
