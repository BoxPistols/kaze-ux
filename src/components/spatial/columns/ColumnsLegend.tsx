import { Box, Stack, Typography } from '@mui/material'

import type { ColumnsTone } from './columnsColor'
import type { ColumnsMessages } from './columnsMessages'
import type { ColumnsModel } from './columnsModel'
import type { SceneTheme } from '../core/sceneTheme'

export interface ColumnsLegendProps {
  model: ColumnsModel
  sceneTheme: SceneTheme
  tone: ColumnsTone
  messages: ColumnsMessages
  /** 上限・基準の値の文（書式 + 単位） */
  formatValue: (value: number) => string
  reference?: number
}

const SWATCH = 12

/**
 * 凡例（DOM）。立体の中には凡例を描かない（読み上げ・拡大のため）。
 * 色の段の両端に数値を添え、0 の台座・値なしの破線・基準を文で示す。
 */
export const ColumnsLegend = ({
  model,
  sceneTheme,
  tone,
  messages,
  formatValue,
  reference,
}: ColumnsLegendProps) => {
  const { data } = sceneTheme
  const swatches = tone === 'single' ? [data.base] : data.ramp
  return (
    <Stack
      component='figure'
      aria-label={messages.legend.label}
      direction='row'
      spacing={1.5}
      useFlexGap
      data-columns-legend=''
      sx={{ m: 0, alignItems: 'center', flexWrap: 'wrap' }}>
      <Stack direction='row' spacing={0.5} sx={{ alignItems: 'center' }}>
        <Typography variant='caption' color='text.secondary'>
          {messages.legend.low} {formatValue(0)}
        </Typography>
        <Stack direction='row' aria-hidden='true'>
          {swatches.map((color) => (
            <Box
              key={color}
              sx={{ width: SWATCH, height: SWATCH, bgcolor: color }}
            />
          ))}
        </Stack>
        <Typography variant='caption' color='text.secondary'>
          {messages.legend.high} {formatValue(model.max)}
        </Typography>
      </Stack>
      <Stack direction='row' spacing={0.5} sx={{ alignItems: 'center' }}>
        <Box
          aria-hidden='true'
          sx={{ width: SWATCH, height: SWATCH / 3, bgcolor: data.missing }}
        />
        <Typography variant='caption' color='text.secondary'>
          {messages.legend.zero}
        </Typography>
      </Stack>
      {model.hasMissing && (
        <Stack direction='row' spacing={0.5} sx={{ alignItems: 'center' }}>
          <Box
            aria-hidden='true'
            sx={{
              width: SWATCH,
              height: SWATCH,
              border: `1.5px dashed ${data.missing}`,
            }}
          />
          <Typography variant='caption' color='text.secondary'>
            {messages.legend.missing}
          </Typography>
        </Stack>
      )}
      {reference !== undefined && (
        <Typography variant='caption' color='text.secondary'>
          {`${messages.reference(formatValue(reference))} · ${messages.overReference}`}
        </Typography>
      )}
    </Stack>
  )
}
