/**
 * タイムラインコントロールバー — 再生/停止/速度/経過時間/状況の内訳/ログ切替
 */
import ListAltIcon from '@mui/icons-material/ListAlt'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import ReplayIcon from '@mui/icons-material/Replay'
import { Box, Typography, useMediaQuery } from '@mui/material'

import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/icon-button'
import { motionOf } from '@/themes/motion'

import { useShipments } from '~/data/shipmentStore'
import { useSimulation, DRIVER_STATUS_COLOR } from '~/data/simulation'
import { formatElapsedTime } from '~/utils/format'
import {
  floatingPanelSx,
  MONITOR_LAYER,
  SHORT_LANDSCAPE_QUERY,
} from '~/utils/panelStyles'
import { localDay, sortByUrgency, unassignedShipments } from '~/utils/shipment'

const SPEEDS = [1, 2, 5, 10]

const Divider = () => (
  <Box
    aria-hidden='true'
    sx={{ width: '1px', height: 24, bgcolor: 'divider', flexShrink: 0 }}
  />
)

/** 状況の内訳 1 件。点（地図のマーカーと同じ色）+ 表示名 + 件数 */
const Tally = ({
  label,
  count,
  dotColor,
  emphasize = false,
}: {
  label: string
  count: number
  dotColor: string
  emphasize?: boolean
}) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 1.5,
      whiteSpace: 'nowrap',
    }}>
    <Box
      aria-hidden='true'
      sx={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        bgcolor: dotColor,
        flexShrink: 0,
      }}
    />
    <Typography
      sx={{
        fontSize: 13,
        color: emphasize ? 'error.textContrast' : 'text.secondary',
        fontWeight: emphasize ? 700 : 400,
      }}>
      {label}{' '}
      <Box
        component='span'
        sx={{
          fontSize: 14,
          fontWeight: 700,
          color: emphasize ? 'inherit' : 'text.primary',
          fontVariantNumeric: 'tabular-nums',
        }}>
        {count}
      </Box>
    </Typography>
  </Box>
)

export const TimelineBar = () => {
  const isMobile = useMediaQuery('(max-width:768px)')
  // 内訳を上の段へ送って 2 段に積むか。横向きのスマホでは積まない
  // （高さが無く、積むと地図がほとんど隠れる）
  const isShort = useMediaQuery(SHORT_LANDSCAPE_QUERY)
  const stacked = isMobile && !isShort
  const elapsed = useSimulation((s) => s.elapsedSeconds)
  const isPlaying = useSimulation((s) => s.isPlaying)
  const speed = useSimulation((s) => s.speed)
  const play = useSimulation((s) => s.play)
  const pause = useSimulation((s) => s.pause)
  const setSpeed = useSimulation((s) => s.setSpeed)
  const reset = useSimulation((s) => s.reset)
  const positions = useSimulation((s) => s.positions)
  const incidents = useSimulation((s) => s.incidents)
  const deliveryCount = useSimulation((s) => s.deliveryCount)
  const showLog = useSimulation((s) => s.showLog)
  const toggleLog = useSimulation((s) => s.toggleLog)

  const shipments = useShipments((s) => s.shipments)
  const openShipment = useShipments((s) => s.open)

  const movingCount = positions.filter((p) => p.status === 'moving').length
  const incidentCount = incidents.filter((i) => !i.resolved).length
  // 未割当の荷物。いちばん急ぐものから配車できるようにする
  const unassigned = sortByUrgency(
    unassignedShipments(shipments),
    localDay(new Date())
  )

  return (
    <Box
      sx={{
        position: 'absolute',
        bottom: 16,
        zIndex: MONITOR_LAYER.timeline,
        display: 'flex',
        alignItems: 'center',
        gap: isMobile ? 2 : 3,
        px: 3,
        py: 2,
        // モバイル: 画面幅に合わせ、内訳を上の段へ送る（1 段では収まらない）
        ...(isMobile
          ? {
              left: 12,
              width: 'calc(100% - 24px)',
              ...(stacked
                ? { flexWrap: 'wrap' }
                : { justifyContent: 'space-between' }),
            }
          : { left: '50%', transform: 'translateX(-50%)' }),
        ...floatingPanelSx,
      }}>
      {/* 再生/停止。このバーで唯一の主操作なので面を敷いて目立たせる */}
      <IconButton
        onClick={isPlaying ? pause : play}
        tooltip={isPlaying ? '一時停止' : '再生'}
        size='small'
        sx={{
          width: 40,
          height: 40,
          flexShrink: 0,
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          '&:hover': { bgcolor: 'primary.dark' },
        }}>
        {isPlaying ? (
          <PauseIcon sx={{ fontSize: 22 }} />
        ) : (
          <PlayArrowIcon sx={{ fontSize: 22 }} />
        )}
      </IconButton>

      {/* 経過時間 */}
      <Box sx={{ flexShrink: 0 }}>
        <Typography
          sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.2 }}>
          経過
        </Typography>
        <Typography
          sx={{
            fontWeight: 700,
            fontSize: 16,
            lineHeight: 1.3,
            fontVariantNumeric: 'tabular-nums',
          }}>
          {formatElapsedTime(elapsed)}
        </Typography>
      </Box>

      {/* 速度（モバイル非表示） */}
      {!isMobile && (
        <>
          <Divider />
          <Box
            role='group'
            aria-label='再生速度'
            sx={{
              display: 'flex',
              p: 0.5,
              borderRadius: 2,
              bgcolor: 'action.hover',
            }}>
            {SPEEDS.map((s) => {
              const active = speed === s
              return (
                <Box
                  key={s}
                  component='button'
                  type='button'
                  aria-label={`再生速度 ${s}倍`}
                  aria-pressed={active}
                  onClick={() => setSpeed(s)}
                  sx={{
                    appearance: 'none',
                    border: 0,
                    font: 'inherit',
                    minWidth: 36,
                    px: 2,
                    py: 1,
                    borderRadius: 1.5,
                    fontSize: 13,
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    cursor: 'pointer',
                    // 選択中は面で示す（色だけに頼らない）
                    bgcolor: active ? 'background.paper' : 'transparent',
                    color: active ? 'text.primary' : 'text.secondary',
                    boxShadow: active ? 1 : 0,
                    transition: motionOf(
                      ['background-color', 'color'],
                      'micro'
                    ),
                    '&:hover': { color: 'text.primary' },
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                      outlineOffset: 1,
                    },
                  }}>
                  {s}×
                </Box>
              )
            })}
          </Box>
        </>
      )}

      {!isMobile && <Divider />}

      {/* 状況の内訳 */}
      <Box
        sx={{
          display: 'flex',
          gap: 4,
          alignItems: 'center',
          minWidth: 0,
          ...(stacked && {
            order: -1,
            flexBasis: '100%',
            justifyContent: 'space-between',
            pb: 2,
            borderBottom: 1,
            borderColor: 'divider',
          }),
        }}>
        <Tally
          label='走行中'
          count={movingCount}
          dotColor={DRIVER_STATUS_COLOR.moving}
        />
        <Tally
          label='完了'
          count={deliveryCount}
          dotColor={DRIVER_STATUS_COLOR.delivering}
        />
        {incidentCount > 0 && (
          <Tally
            label='要対応'
            count={incidentCount}
            dotColor={DRIVER_STATUS_COLOR.incident}
            emphasize
          />
        )}
        {unassigned.length > 0 && (
          <Button
            variant='outline'
            size='sm'
            onClick={() => openShipment(unassigned[0].id)}
            aria-label={`未割当の荷物 ${unassigned.length}件。配車する`}>
            未割当 {unassigned.length}件を配車
          </Button>
        )}
      </Box>

      {!isMobile && <Divider />}

      {/* ログ切替・やり直し */}
      <Box sx={{ display: 'flex', flexShrink: 0, ml: stacked ? 'auto' : 0 }}>
        <IconButton
          onClick={toggleLog}
          tooltip={showLog ? 'ログを閉じる' : 'イベントログ'}
          aria-pressed={showLog}
          size='small'
          sx={{
            color: showLog ? 'text.primary' : 'text.secondary',
            bgcolor: showLog ? 'action.selected' : 'transparent',
          }}>
          <ListAltIcon sx={{ fontSize: 20 }} />
        </IconButton>
        <IconButton onClick={reset} tooltip='最初からやり直す' size='small'>
          <ReplayIcon sx={{ fontSize: 20 }} />
        </IconButton>
      </Box>
    </Box>
  )
}
