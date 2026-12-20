import { Box, Typography, type SxProps, type Theme } from '@mui/material'
import { useState } from 'react'

import { columnColor, columnTextColor, type ColumnsTone } from './columnsColor'
import { visuallyHiddenSx } from '../core/visuallyHidden'

import type { ColumnsMessages } from './columnsMessages'
import type { ColumnsCell, ColumnsModel } from './columnsModel'
import type { SceneTheme } from '../core/sceneTheme'

export interface FlatColumnsProps {
  title: string
  model: ColumnsModel
  sceneTheme: SceneTheme
  tone: ColumnsTone
  messages: ColumnsMessages
  selectedId?: string | null
  /** セルを押したとき（キーボードの経路は SceneObjectList が持つ） */
  onSelect?: (id: string) => void
  sx?: SxProps<Theme>
}

/**
 * 行列の平面表示（既定）。role=table のヒートマップで、各セルに数値を出す。
 * 色の段は sceneTheme.data.ramp（立体と同じ値）。色だけに頼らず数値を必ず添え、
 * 値の無いセルは破線と文言、負の値は印と注記、基準以上は ▲ で示す。
 */
export const FlatColumns = ({
  title,
  model,
  sceneTheme,
  tone,
  messages,
  selectedId = null,
  onSelect,
  sx,
}: FlatColumnsProps) => {
  const [hoverId, setHoverId] = useState<string | null>(null)
  const { data } = sceneTheme
  const byRow = Array.from({ length: model.rowCount }, (_, r) =>
    model.cells.filter((cell) => cell.row === r)
  )
  const columnLabels = model.cells
    .filter((cell) => cell.row === 0)
    .map((cell) => cell.columnLabel)

  const cellSx = (cell: ColumnsCell) => {
    const fill =
      tone === 'single'
        ? sceneTheme.ground
        : columnColor(cell, sceneTheme, tone)
    const selected = cell.id === selectedId
    const hovered = cell.id === hoverId
    const outlineWidth = selected
      ? data.outlineWidth.selected
      : hovered
        ? data.outlineWidth.hover
        : 0
    return {
      position: 'relative' as const,
      minWidth: 56,
      px: 1,
      py: 0.75,
      textAlign: 'right' as const,
      fontVariantNumeric: 'tabular-nums',
      bgcolor: fill,
      color: columnTextColor(fill, sceneTheme),
      border:
        cell.kind === 'missing'
          ? `1.5px dashed ${data.missing}`
          : `1px solid ${sceneTheme.grid}`,
      outline: outlineWidth > 0 ? `${outlineWidth}px solid` : 'none',
      outlineColor: data.outline,
      outlineOffset: -outlineWidth,
      cursor: onSelect && cell.kind !== 'missing' ? 'pointer' : 'default',
      // 単色のときは帯の長さで量を示す（色の段の代わり）
      backgroundImage:
        tone === 'single' && cell.kind === 'value'
          ? `linear-gradient(to right, ${data.base} ${cell.t * 100}%, transparent ${cell.t * 100}%)`
          : 'none',
      backgroundSize: '100% 4px',
      backgroundPosition: 'left bottom',
      backgroundRepeat: 'no-repeat',
    }
  }

  return (
    <Box
      sx={[
        { overflowX: 'auto' },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      <Box
        component='table'
        data-columns-flat=''
        sx={{
          borderCollapse: 'separate',
          borderSpacing: 2,
          typography: 'body2',
        }}>
        <Box component='caption' sx={visuallyHiddenSx}>
          {title}
        </Box>
        <thead>
          <tr>
            <Box
              component='th'
              scope='col'
              sx={{ px: 1, textAlign: 'left', color: 'text.secondary' }}>
              {messages.corner}
            </Box>
            {columnLabels.map((label, c) => (
              <Box
                component='th'
                scope='col'
                key={`${c}-${label}`}
                sx={{
                  px: 1,
                  textAlign: 'right',
                  fontWeight: 400,
                  color: 'text.secondary',
                  whiteSpace: 'nowrap',
                }}>
                {label}
              </Box>
            ))}
          </tr>
        </thead>
        <tbody>
          {byRow.map((cells, r) => (
            <tr key={cells[0]?.id ?? r}>
              <Box
                component='th'
                scope='row'
                sx={{
                  px: 1,
                  textAlign: 'left',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                }}>
                {cells[0]?.rowLabel}
              </Box>
              {cells.map((cell) => (
                <Box
                  component='td'
                  key={cell.id}
                  data-cell-id={cell.id}
                  data-cell-kind={cell.kind}
                  aria-current={cell.id === selectedId ? 'true' : undefined}
                  onClick={
                    onSelect && cell.kind !== 'missing'
                      ? () => onSelect(cell.id)
                      : undefined
                  }
                  onPointerEnter={() => setHoverId(cell.id)}
                  onPointerLeave={() =>
                    setHoverId((prev) => (prev === cell.id ? null : prev))
                  }
                  sx={cellSx(cell)}>
                  {cell.kind === 'missing' ? (
                    <>
                      <span aria-hidden='true'>—</span>
                      <Box component='span' sx={visuallyHiddenSx}>
                        {messages.missing}
                      </Box>
                    </>
                  ) : (
                    <>
                      {cell.text}
                      {cell.kind === 'negative' && (
                        // 上付き（sup）は文字が 12px を割るので、同じ大きさで並べる
                        <Box component='span' sx={{ ml: 0.25 }}>
                          {messages.negativeMark}
                        </Box>
                      )}
                      {cell.overReference && (
                        <>
                          <Box
                            component='span'
                            aria-hidden='true'
                            sx={{ ml: 0.5 }}>
                            ▲
                          </Box>
                          <Box component='span' sx={visuallyHiddenSx}>
                            {messages.overReference}
                          </Box>
                        </>
                      )}
                    </>
                  )}
                </Box>
              ))}
            </tr>
          ))}
        </tbody>
      </Box>
      {model.hasNegative && (
        <Typography
          variant='caption'
          color='text.secondary'
          component='p'
          sx={{ mt: 0.5 }}>
          {messages.negativeNote}
        </Typography>
      )}
    </Box>
  )
}
