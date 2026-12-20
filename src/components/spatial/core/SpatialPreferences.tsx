import { Box, Stack, Typography } from '@mui/material'
import { useId } from 'react'

import { ToggleButtonGroup } from '@/components/ui/toggle-button'
import { useDsMessages } from '@/locale/DsLocaleProvider'

import {
  useSpatialSettings,
  type SpatialMotionSetting,
} from './spatialSettings'

import type { SpatialQuality } from './renderTier'

export interface SpatialPreferencesProps {
  /** 見出しを出すか（設定画面の中に置くときは外す） */
  showTitle?: boolean
}

const MOTION_OPTIONS: readonly SpatialMotionSetting[] = ['system', 'reduce']
const QUALITY_OPTIONS: readonly SpatialQuality[] = ['auto', 'saver', 'off']

/** DS の ToggleButtonGroup の値（string | string[] | null）を選択肢に絞る */
const pick = <T extends string>(
  options: readonly T[],
  next: string | string[] | null
): T | undefined => options.find((option) => option === next)

/**
 * 空間表示の設定（動き・立体表示の品質）。
 *
 * - 動き: 端末の設定に従う / 減らす。「減らす」は OS の設定に関わらず効く
 * - 立体表示: 自動 / 省電力 / 使わない。「使わない」では data は平面、decor は静止画
 *
 * 値は SpatialSettingsProvider（無ければ既定の store）に入り、
 * localStorage の 'kaze:spatial-settings' に保存される。
 */
export const SpatialPreferences = ({
  showTitle = true,
}: SpatialPreferencesProps) => {
  const t = useDsMessages().spatial.preferences
  const { motion, quality, setMotion, setQuality } = useSpatialSettings()
  const titleId = useId()
  const motionId = useId()
  const qualityId = useId()

  const motionLabel: Record<SpatialMotionSetting, string> = {
    system: t.motionSystem,
    reduce: t.motionReduce,
  }
  const qualityLabel: Record<SpatialQuality, string> = {
    auto: t.qualityAuto,
    saver: t.qualitySaver,
    off: t.qualityOff,
  }

  return (
    <Box
      role='group'
      aria-labelledby={showTitle ? titleId : undefined}
      aria-label={showTitle ? undefined : t.title}>
      {showTitle && (
        <Typography
          id={titleId}
          variant='subtitle1'
          component='p'
          sx={{ mb: 1 }}>
          {t.title}
        </Typography>
      )}
      <Stack spacing={1.5}>
        <Stack spacing={0.5}>
          <Typography id={motionId} variant='body2' color='text.secondary'>
            {t.motion}
          </Typography>
          <ToggleButtonGroup
            exclusive
            size='small'
            color='primary'
            aria-labelledby={motionId}
            value={motion}
            options={MOTION_OPTIONS.map((value) => ({
              value,
              label: motionLabel[value],
            }))}
            onChange={(next) => {
              const value = pick(MOTION_OPTIONS, next)
              if (value) setMotion(value)
            }}
          />
        </Stack>
        <Stack spacing={0.5}>
          <Typography id={qualityId} variant='body2' color='text.secondary'>
            {t.quality}
          </Typography>
          <ToggleButtonGroup
            exclusive
            size='small'
            color='primary'
            aria-labelledby={qualityId}
            value={quality}
            options={QUALITY_OPTIONS.map((value) => ({
              value,
              label: qualityLabel[value],
            }))}
            onChange={(next) => {
              const value = pick(QUALITY_OPTIONS, next)
              if (value) setQuality(value)
            }}
          />
        </Stack>
      </Stack>
    </Box>
  )
}
