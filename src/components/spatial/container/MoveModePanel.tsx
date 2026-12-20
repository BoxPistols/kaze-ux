import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import VerticalAlignBottomIcon from '@mui/icons-material/VerticalAlignBottom'
import VerticalAlignTopIcon from '@mui/icons-material/VerticalAlignTop'
import { Stack, type SxProps, type Theme } from '@mui/material'
import { useLayoutEffect, useRef, type ReactNode } from 'react'

import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/icon-button'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import { touchTargets } from '@/themes/breakpoints'
import { COARSE_POINTER_QUERY } from '@/themes/touchTarget'

import type { ContainerMessages } from './containerMessages'
import type { MoveDirection } from './useMoveMode'

export interface MoveModePanelProps {
  /** 動かす対象の名前。null なら何も出さない */
  label: string | null
  /** 移動モード中か */
  moving: boolean
  messages: ContainerMessages
  onEnter: () => void
  onNudge: (direction: MoveDirection) => void
  onConfirm: () => void
  onCancel: () => void
  sx?: SxProps<Theme>
}

/** 指の端末では 44px */
const coarseSx = {
  [COARSE_POINTER_QUERY]: {
    minWidth: touchTargets.minimum,
    minHeight: touchTargets.minimum,
  },
} as const

/**
 * 荷物の操作メニュー。ドラッグできない人・端末（タッチ・スイッチ操作）のための
 * 1 回の押下だけで完結する代替経路（WCAG 2.5.7）。
 *
 * - 選んでいるとき: 「◯◯を動かす」で移動モードに入る
 * - 移動モード中: 上下左右・高さを 1 目ずつ動かすボタンと、確定・取り消し
 *
 * キー操作（矢印・PageUp/PageDown・Enter・Esc）と同じ useMoveMode を呼ぶ。
 * 押したボタンは移動モードの出入りで入れ替わるので、フォーカスを次に押す
 * ボタン（入ったら最初の向き、出たら「動かす」）へ移す（body へ落とさない）。
 */
export const MoveModePanel = ({
  label,
  moving,
  messages,
  onEnter,
  onNudge,
  onConfirm,
  onCancel,
  sx,
}: MoveModePanelProps) => {
  const common = useDsMessages().common
  const enterRef = useRef<HTMLButtonElement>(null)
  const firstNudgeRef = useRef<HTMLButtonElement>(null)
  // このパネルのボタンで出入りしたときだけ、フォーカスを移す
  // （キー操作で出入りしたときは、操作面のフォーカスを奪わない）
  const pending = useRef<{ from: boolean } | null>(null)

  useLayoutEffect(() => {
    if (!pending.current || pending.current.from === moving) return
    pending.current = null
    ;(moving ? firstNudgeRef : enterRef).current?.focus()
  }, [moving])

  const press = (handler: () => void) => () => {
    pending.current = { from: moving }
    handler()
    // 出入りしなかった（重なって確定できない等）なら、次の変化には使わない
    globalThis.setTimeout(() => {
      pending.current = null
    }, 0)
  }

  if (!label) return null
  const m = messages.move
  const nudge = (
    direction: MoveDirection,
    text: string,
    icon: ReactNode,
    first = false
  ) => (
    <IconButton
      key={direction}
      ref={first ? firstNudgeRef : undefined}
      size='small'
      variant='outlined'
      color='inherit'
      aria-label={text}
      tooltip={text}
      onClick={() => onNudge(direction)}
      sx={coarseSx}>
      {icon}
    </IconButton>
  )
  return (
    <Stack
      role='group'
      aria-label={common.actionMenu}
      direction='row'
      spacing={0.5}
      useFlexGap
      sx={[
        { alignItems: 'center', flexWrap: 'wrap' },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      {!moving ? (
        <Button
          ref={enterRef}
          variant='outline'
          size='sm'
          onClick={press(onEnter)}>
          {m.enter(label)}
        </Button>
      ) : (
        <>
          {nudge('left', m.left, <ArrowBackIcon fontSize='small' />, true)}
          {nudge('back', m.back, <ArrowUpwardIcon fontSize='small' />)}
          {nudge('front', m.front, <ArrowDownwardIcon fontSize='small' />)}
          {nudge('right', m.right, <ArrowForwardIcon fontSize='small' />)}
          {nudge('up', m.up, <VerticalAlignTopIcon fontSize='small' />)}
          {nudge('down', m.down, <VerticalAlignBottomIcon fontSize='small' />)}
          <Button size='sm' onClick={press(onConfirm)}>
            {m.confirm}
          </Button>
          <Button variant='outline' size='sm' onClick={press(onCancel)}>
            {m.cancel}
          </Button>
        </>
      )}
    </Stack>
  )
}
