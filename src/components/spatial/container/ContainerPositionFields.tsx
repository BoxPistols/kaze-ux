import { Stack } from '@mui/material'
import { useEffect, useId, useState, type KeyboardEvent } from 'react'

import { CustomTextField } from '@/components/Form/CustomTextField'

import { CONTAINER_GRID_CM } from './containerModel'

import type { ContainerMessages } from './containerMessages'
import type { ContainerItem, ContainerPosition } from './containerTypes'

export interface ContainerPositionFieldsProps {
  item: ContainerItem
  messages: ContainerMessages
  /** 確定する。置けなければ false（入力を元に戻す） */
  onCommit: (position: ContainerPosition) => boolean
  disabled?: boolean
}

const AXES = ['x', 'z', 'y'] as const
type Axis = (typeof AXES)[number]

const toText = (position: ContainerPosition): Record<Axis, string> => ({
  x: String(position.x),
  y: String(position.y),
  z: String(position.z),
})

/** 行の ↑↓・Home・End（SceneObjectList のロービング）にキーを渡さない */
const OWN_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'Enter',
  ' ',
  'PageUp',
  'PageDown',
])

/**
 * 荷物の位置を数値で入れる（一覧の列）。ドラッグもキー操作もできないときの
 * 最後の代替経路で、値は確定時に 10cm の格子へ吸着し、荷台の中へ収める。
 *
 * - Enter と、欄を離れたときに確定する。Esc で入力前の値に戻す
 * - 重なって置けないときは呼ぶ側が読み上げ、欄は元の値に戻る
 */
export const ContainerPositionFields = ({
  item,
  messages,
  onCommit,
  disabled = false,
}: ContainerPositionFieldsProps) => {
  const uid = useId()
  const [text, setText] = useState(() => toText(item.position))
  const { x, y, z } = item.position
  useEffect(() => {
    setText(toText({ x, y, z }))
  }, [x, y, z])

  const commit = () => {
    const next = {
      x: Number(text.x),
      y: Number(text.y),
      z: Number(text.z),
    }
    if (![next.x, next.y, next.z].every(Number.isFinite)) {
      setText(toText(item.position))
      return
    }
    if (next.x === x && next.y === y && next.z === z) return
    if (!onCommit(next)) setText(toText(item.position))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return
    if (OWN_KEYS.has(e.key)) e.stopPropagation()
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    }
    if (e.key === 'Escape') {
      e.stopPropagation()
      setText(toText(item.position))
    }
  }

  return (
    <Stack direction='row' spacing={1} sx={{ minWidth: 300 }}>
      {AXES.map((axis) => (
        <CustomTextField
          key={axis}
          id={`${uid}-${axis}`}
          label={messages.field(item.label, messages.axis[axis])}
          type='number'
          size='small'
          disabled={disabled}
          value={text[axis]}
          placeholder=''
          inputProps={{ step: CONTAINER_GRID_CM, inputMode: 'numeric' }}
          onChange={(e) =>
            setText((prev) => ({ ...prev, [axis]: e.target.value }))
          }
          onBlur={commit}
          onKeyDown={onKeyDown}
          onClick={(e) => e.stopPropagation()}
        />
      ))}
    </Stack>
  )
}
