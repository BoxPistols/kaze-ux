import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  type SxProps,
  type Theme,
} from '@mui/material'
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { useDsMessages } from '@/locale/DsLocaleProvider'
import type { SpatialItem, SpatialViewApi } from '@/types/spatial'

export interface SceneObjectListColumn {
  id: string
  header: string
  render: (item: SpatialItem) => ReactNode
}

export interface SceneObjectListProps {
  /** 図の名前。caption は「◯◯の一覧」になる */
  title: string
  items: readonly SpatialItem[]
  selectedId?: string | null
  /** 渡さないと読むだけの表になる（行に Tab で止まらず、押しても何もしない） */
  onSelect?: (id: string) => void
  /** 渡すと、Enter で選んだ対象へ視点を寄せる */
  api?: SpatialViewApi | null
  /** 値の書式。既定は「数値 + 単位」 */
  formatValue?: (item: SpatialItem) => string
  /** 足す列（位置の数値入力など） */
  columns?: readonly SceneObjectListColumn[]
  /** 表の高さの上限（超えたら表の中でスクロール） */
  maxHeight?: number | string
  sx?: SxProps<Theme>
}

const defaultFormat = (item: SpatialItem) =>
  item.value === undefined
    ? ''
    : `${item.value.toLocaleString()}${item.unit ?? ''}`

/**
 * 立体の中の対象を表で並べる。立体と同じ情報を持つ DOM の等価物で、
 * スクリーンリーダーとキーボードの代替経路になる（立体でしか分からない
 * 情報を作らない）。
 *
 * - caption と th scope で表の構造を伝える
 * - ↑↓ で行を移り、Enter / Space で選ぶ（api があれば視点を寄せる）
 * - 選択は立体と双方向に同期する（selectedId / onSelect）
 * - onSelect が無ければ読むだけの表（選んでも何も変わらない図。progress など）
 *
 * DS の CustomTable は使わない。ページ送り・検索・列の表示切替を持つ
 * データ表で、caption・行のロービング（↑↓ で行へフォーカス）・選択を
 * 持てないため。ここでは MUI の Table の原始要素を組んで等価物を作る
 */
export const SceneObjectList = ({
  title,
  items,
  selectedId = null,
  onSelect,
  api,
  formatValue = defaultFormat,
  columns = [],
  maxHeight,
  sx,
}: SceneObjectListProps) => {
  const t = useDsMessages().spatial.table
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([])
  const selectedIndex = items.findIndex((item) => item.id === selectedId)
  const [activeIndex, setActiveIndex] = useState(Math.max(0, selectedIndex))
  const showValue = items.some((item) => item.value !== undefined)
  const showDetail = items.some((item) => item.description)
  const interactive = onSelect !== undefined
  // 行が減ったら、Tab で止まる行を最後の行に収める（どの行も止まらない状態を作らない）
  const tabbable = Math.min(activeIndex, Math.max(0, items.length - 1))

  // 立体の側で選ばれたら、Tab で戻ってきたときにその行から始める
  useEffect(() => {
    if (selectedIndex >= 0) setActiveIndex(selectedIndex)
  }, [selectedIndex])

  const choose = (item: SpatialItem, frame: boolean) => {
    if (item.disabled) return
    onSelect?.(item.id)
    if (frame) api?.frame([item.id], { reason: 'frame' })
  }

  const moveTo = (index: number) => {
    const next = Math.min(items.length - 1, Math.max(0, index))
    setActiveIndex(next)
    rowRefs.current[next]?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, index: number) => {
    if (e.nativeEvent.isComposing) return
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        moveTo(index + 1)
        break
      case 'ArrowUp':
        e.preventDefault()
        moveTo(index - 1)
        break
      case 'Home':
        e.preventDefault()
        moveTo(0)
        break
      case 'End':
        e.preventDefault()
        moveTo(items.length - 1)
        break
      case 'Enter':
      case ' ':
        // 行の中の入力欄などのキーは奪わない
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        choose(items[index], true)
        break
    }
  }

  const colCount =
    1 + (showValue ? 1 : 0) + (showDetail ? 1 : 0) + columns.length

  return (
    <Box
      sx={[
        { maxHeight, overflow: maxHeight ? 'auto' : undefined },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      <Table size='small' stickyHeader={Boolean(maxHeight)}>
        <Box
          component='caption'
          sx={{
            captionSide: 'top',
            textAlign: 'start',
            typography: 'subtitle2',
            color: 'text.primary',
            px: 1,
            py: 0.5,
          }}>
          {t.caption(title)}
        </Box>
        <TableHead>
          <TableRow>
            <TableCell component='th' scope='col'>
              {t.name}
            </TableCell>
            {showValue && (
              <TableCell component='th' scope='col' align='right'>
                {t.value}
              </TableCell>
            )}
            {showDetail && (
              <TableCell component='th' scope='col'>
                {t.detail}
              </TableCell>
            )}
            {columns.map((col) => (
              <TableCell
                key={col.id}
                component='th'
                scope='col'
                // 利用側の見出しは単位（cm・kg）を含むので、テーマの大文字化を外す
                sx={{ textTransform: 'none' }}>
                {col.header}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.length === 0 && (
            <TableRow>
              <TableCell colSpan={colCount} sx={{ color: 'text.secondary' }}>
                {t.empty}
              </TableCell>
            </TableRow>
          )}
          {items.map((item, index) => {
            const selected = item.id === selectedId
            return (
              <TableRow
                key={item.id}
                ref={(el: HTMLTableRowElement | null) => {
                  rowRefs.current[index] = el
                }}
                hover={interactive && !item.disabled}
                selected={selected}
                tabIndex={
                  interactive ? (index === tabbable ? 0 : -1) : undefined
                }
                aria-current={selected ? 'true' : undefined}
                aria-disabled={(interactive && item.disabled) || undefined}
                data-item-id={item.id}
                onClick={interactive ? () => choose(item, true) : undefined}
                onFocus={interactive ? () => setActiveIndex(index) : undefined}
                onKeyDown={interactive ? (e) => onKeyDown(e, index) : undefined}
                sx={{
                  cursor: interactive && !item.disabled ? 'pointer' : 'default',
                  '&:focus-visible': { outlineOffset: -2 },
                }}>
                <TableCell component='th' scope='row'>
                  {item.label}
                </TableCell>
                {showValue && (
                  <TableCell
                    align='right'
                    sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatValue(item)}
                  </TableCell>
                )}
                {showDetail && <TableCell>{item.description ?? ''}</TableCell>}
                {columns.map((col) => (
                  <TableCell key={col.id}>{col.render(item)}</TableCell>
                ))}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Box>
  )
}
