/**
 * ドライバー監視パネル — 右側フローティング
 *
 * 一覧は「対応が要る車両 → 動いている車両 → 動かせない車両」の順に並べ、
 * 行ごとに行き先と到着までの残りを出す
 */
import CloseIcon from '@mui/icons-material/Close'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import PhoneIcon from '@mui/icons-material/Phone'
import ScaleIcon from '@mui/icons-material/Scale'
import ScheduleIcon from '@mui/icons-material/Schedule'
import SpeedIcon from '@mui/icons-material/Speed'
import { Box, Typography, useMediaQuery } from '@mui/material'
import { useMemo } from 'react'

import { Button } from '@/components/ui/Button'
import { ICON_SIZE } from '@/components/ui/icon'
import { IconButton } from '@/components/ui/icon-button'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { motionOf } from '@/themes/motion'

import { LINK_BUTTON_SX } from './ShipmentTable'
import { StatusBadge } from './StatusBadge'
import { VehicleTile } from './VehicleTile'

import { DRIVERS, SHIPMENTS, findHub } from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import {
  useSimulation,
  DRIVER_STATUS_COLOR,
  INCIDENT_LABELS,
} from '~/data/simulation'
import {
  drivingHoursLevel,
  formatEta,
  loadRate,
  sortForDispatch,
} from '~/utils/dispatch'
import {
  floatingPanelSx,
  floatingPanelEmphasizedSx,
  MONITOR_LAYER,
} from '~/utils/panelStyles'
import { driverLoad } from '~/utils/shipment'
import { DRIVER_STATUS_META } from '~/utils/statusMeta'

/** DRIVERS 配列をIDで引ける Map に変換（O(1)ルックアップ） */
const DRIVER_MAP = new Map(DRIVERS.map((d) => [d.id, d]))

const BUTTON_RESET_SX = {
  appearance: 'none',
  font: 'inherit',
  color: 'inherit',
  textAlign: 'left',
  bgcolor: 'transparent',
  border: 0,
  width: '100%',
} as const

/** 詳細パネルの「ラベル: 値」1 行 */
const DetailRow = ({
  label,
  icon,
  children,
}: {
  label: string
  icon: React.ReactNode
  children: React.ReactNode
}) => (
  <Box
    sx={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 3,
      py: 1.5,
    }}>
    <Typography
      component='dt'
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        fontSize: 13,
        color: 'text.secondary',
        flexShrink: 0,
        '& svg': { fontSize: ICON_SIZE.inline },
      }}>
      {icon}
      {label}
    </Typography>
    <Typography
      component='dd'
      sx={{
        m: 0,
        fontSize: 14,
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
      }}>
      {children}
    </Typography>
  </Box>
)

/** 割合を面で見せる細い帯。数字は隣に必ず添える */
const Meter = ({
  value,
  label,
  tone = 'neutral',
  marker = false,
}: {
  value: number
  label: string
  tone?: 'neutral' | 'warning' | 'error'
  /** 帯の先端に車両を置く（区間のどこを走っているか） */
  marker?: boolean
}) => {
  const clamped = Math.min(100, Math.max(0, value))
  // 動きを減らす設定（OS とアプリ内の表示設定）では、帯と車両を結果へ置く
  const reducedMotion = useReducedMotion()
  return (
    <Box
      role='progressbar'
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      sx={{ position: 'relative', py: marker ? 1.5 : 0 }}>
      <Box
        sx={{
          height: marker ? 6 : 4,
          borderRadius: 3,
          bgcolor: 'action.hover',
          overflow: 'hidden',
        }}>
        <Box
          sx={{
            height: '100%',
            width: `${clamped}%`,
            borderRadius: 3,
            bgcolor:
              tone === 'error'
                ? 'error.main'
                : tone === 'warning'
                  ? 'warning.main'
                  : 'text.secondary',
            transition: reducedMotion
              ? 'none'
              : motionOf(['width'], 'scene', 'enter'),
          }}
        />
      </Box>
      {marker && (
        <Box
          aria-hidden='true'
          sx={{
            position: 'absolute',
            top: '50%',
            left: `${clamped}%`,
            transform: 'translate(-50%, -50%)',
            width: 20,
            height: 20,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'background.paper',
            color: 'text.primary',
            boxShadow: 1,
            transition: reducedMotion
              ? 'none'
              : motionOf(['left'], 'scene', 'enter'),
          }}>
          <LocalShippingIcon sx={{ fontSize: 14 }} />
        </Box>
      )}
    </Box>
  )
}

export const DriverPanel = () => {
  const openShipment = useShipments((s) => s.open)
  // 追加・付け替え後の荷物も引けるよう、台帳から作る
  const shipments = useShipments((s) => s.shipments)
  const shipmentMap = useMemo(
    () => new Map(shipments.map((s) => [s.id, s])),
    [shipments]
  )
  const positions = useSimulation((s) => s.positions)
  const incidents = useSimulation((s) => s.incidents)
  const selectedDriverId = useSimulation((s) => s.selectedDriverId)
  const selectDriver = useSimulation((s) => s.selectDriver)
  const selectIncident = useSimulation((s) => s.selectIncident)
  const isMobile = useMediaQuery('(max-width:768px)')
  // 動きを減らす設定（OS とアプリ内の表示設定）では、詳細を滑らせずに出す
  const reducedMotion = useReducedMotion()

  /** 未解決のインシデントを抱えるドライバー */
  const attentionIds = useMemo(
    () => new Set(incidents.filter((i) => !i.resolved).map((i) => i.driverId)),
    [incidents]
  )
  const sorted = useMemo(
    () => sortForDispatch(positions, attentionIds),
    [positions, attentionIds]
  )

  const selected = positions.find((p) => p.driverId === selectedDriverId)
  const driver = selectedDriverId ? DRIVER_MAP.get(selectedDriverId) : undefined
  const shipment = selected?.shipmentId
    ? (shipmentMap.get(selected.shipmentId) ?? null)
    : null

  if (!selected || !driver) {
    // モバイル: 地図を塞がないよう、未選択時は一覧を出さない
    // （車両はマーカーから選べる）
    if (isMobile) return null

    const movingCount = positions.filter((p) => p.status === 'moving').length
    const incidentCount = attentionIds.size

    return (
      <Box
        component='section'
        aria-label='ドライバー一覧'
        sx={{
          position: 'absolute',
          top: 12,
          right: 12,
          zIndex: MONITOR_LAYER.panel,
          width: 300,
          maxHeight: 'calc(100% - 100px)',
          display: 'flex',
          flexDirection: 'column',
          ...floatingPanelSx,
        }}>
        <Box
          sx={{
            px: 4,
            py: 3,
            borderBottom: 1,
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 2,
          }}>
          <Typography component='h2' sx={{ fontWeight: 700, fontSize: 14 }}>
            ドライバー {positions.length}名
          </Typography>
          <Typography
            sx={{
              fontSize: 13,
              color: 'text.secondary',
              fontVariantNumeric: 'tabular-nums',
            }}>
            走行中 {movingCount}
            {incidentCount > 0 && `・要対応 ${incidentCount}`}
          </Typography>
        </Box>
        <Box
          component='ul'
          sx={{ listStyle: 'none', m: 0, p: 0, overflow: 'auto' }}>
          {sorted.map((dp) => {
            const d = DRIVER_MAP.get(dp.driverId)
            const s = dp.shipmentId ? shipmentMap.get(dp.shipmentId) : null
            const dest = s ? findHub(s.destinationHub) : null
            const needsAttention = attentionIds.has(dp.driverId)
            const eta = dp.status === 'moving' ? formatEta(dp.eta) : null
            return (
              <Box
                component='li'
                key={dp.driverId}
                sx={{
                  borderBottom: 1,
                  borderColor: 'divider',
                  '&:last-of-type': { borderBottom: 0 },
                }}>
                <Box
                  component='button'
                  type='button'
                  aria-label={`${d?.name ?? dp.driverId} — ${DRIVER_STATUS_META[dp.status].label}${needsAttention ? '・インシデント対応待ち' : ''}`}
                  onClick={() => selectDriver(dp.driverId)}
                  sx={{
                    ...BUTTON_RESET_SX,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                    px: 4,
                    py: 2.5,
                    cursor: 'pointer',
                    transition: motionOf(['background-color'], 'micro'),
                    '&:hover': { bgcolor: 'action.hover' },
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                      outlineOffset: -2,
                    },
                  }}>
                  {/* 縁の色は地図のマーカーと同じ。行と車両を目で対応づける */}
                  <VehicleTile
                    vehicle={d?.vehicle ?? ''}
                    accent={DRIVER_STATUS_COLOR[dp.status]}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 700 }} noWrap>
                      {d?.name ?? dp.driverId}
                    </Typography>
                    <Typography
                      sx={{ fontSize: 13, color: 'text.secondary' }}
                      noWrap>
                      {d?.vehicle}
                      {dest && ` → ${dest.city}`}
                    </Typography>
                    {dp.status === 'moving' && (
                      <Box sx={{ mt: 1.5 }}>
                        <Meter
                          value={Math.round(dp.routeProgress * 100)}
                          label='区間の進捗'
                        />
                      </Box>
                    )}
                  </Box>
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: 1,
                      flexShrink: 0,
                    }}>
                    <StatusBadge {...DRIVER_STATUS_META[dp.status]} />
                    {needsAttention ? (
                      <Typography
                        sx={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: 'error.textContrast',
                        }}>
                        対応待ち
                      </Typography>
                    ) : (
                      eta && (
                        <Typography
                          sx={{
                            fontSize: 12,
                            color: 'text.secondary',
                            fontVariantNumeric: 'tabular-nums',
                          }}>
                          {eta}
                        </Typography>
                      )
                    )}
                  </Box>
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>
    )
  }

  // 選択中ドライバー詳細
  const originHub = shipment ? findHub(shipment.originHub) : null
  const destHub = shipment ? findHub(shipment.destinationHub) : null
  const openIncident = incidents.find(
    (i) => i.driverId === driver.id && !i.resolved
  )
  const progress = Math.round(selected.routeProgress * 100)
  const eta = formatEta(selected.eta)
  const hoursLevel = drivingHoursLevel(driver.totalDrivingHours)
  // 出荷準備の画面と同じ算出。届け終えた分は減る
  const load = driverLoad(driver, shipments, SHIPMENTS)
  const rate = loadRate({
    currentLoadWeight: load,
    maxLoadWeight: driver.maxLoadWeight,
  })

  return (
    <Box
      component='section'
      aria-label={`${driver.name} の詳細`}
      sx={{
        position: 'absolute',
        zIndex: MONITOR_LAYER.panel,
        ...floatingPanelEmphasizedSx,
        overflowY: 'auto',
        // モバイル: 下からスライドアップ
        ...(isMobile
          ? {
              // 狭い幅ではコントロールバーが 2 段になる
              bottom: 124,
              left: 12,
              right: 12,
              top: 'auto',
              width: 'auto',
              maxHeight: '55%',
              animation: reducedMotion ? 'none' : 'slideUp 0.25s ease',
              '@keyframes slideUp': {
                from: { opacity: 0, transform: 'translateY(24px)' },
                to: { opacity: 1, transform: 'translateY(0)' },
              },
            }
          : {
              top: 12,
              right: 12,
              width: 320,
              maxHeight: 'calc(100% - 100px)',
            }),
      }}>
      {/* ヘッダー */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 2,
          px: 4,
          py: 3,
          borderBottom: 1,
          borderColor: 'divider',
        }}>
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 3, minWidth: 0 }}>
          <VehicleTile
            vehicle={driver.vehicle}
            accent={DRIVER_STATUS_COLOR[selected.status]}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography component='h2' sx={{ fontWeight: 700, fontSize: 15 }}>
              {driver.name}
            </Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              {driver.vehicle}・{driver.licensePlate}
            </Typography>
          </Box>
        </Box>
        <IconButton
          onClick={() => selectDriver(null)}
          tooltip='一覧に戻る'
          size='small'>
          <CloseIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Box>

      <Box sx={{ px: 4, py: 3 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            mb: 2,
          }}>
          <StatusBadge {...DRIVER_STATUS_META[selected.status]} />
          {eta && selected.status === 'moving' && (
            <Typography
              sx={{
                fontSize: 14,
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
              }}>
              {eta}
            </Typography>
          )}
        </Box>

        {/* 例外があれば、詳細より先に次の一手を出す */}
        {openIncident && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 3,
              p: 3,
              mb: 3,
              borderRadius: 2,
              bgcolor: 'error.lighter',
            }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: 'error.textContrast',
                }}>
                {INCIDENT_LABELS[openIncident.type]}
              </Typography>
              <Typography sx={{ fontSize: 13, color: 'text.primary' }}>
                {openIncident.title}
              </Typography>
            </Box>
            <Button size='sm' onClick={() => selectIncident(openIncident.id)}>
              対応する
            </Button>
          </Box>
        )}

        {/* 区間と進捗 */}
        {shipment && (
          <Box sx={{ mb: 2 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                gap: 2,
                mb: 1.5,
              }}>
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                {originHub?.city ?? shipment.originHub} →{' '}
                {destHub?.city ?? shipment.destinationHub}
              </Typography>
              <Typography
                sx={{
                  fontSize: 13,
                  color: 'text.secondary',
                  fontVariantNumeric: 'tabular-nums',
                }}>
                {progress}%
              </Typography>
            </Box>
            <Meter value={progress} label='区間の進捗' marker />
          </Box>
        )}

        <Box
          component='dl'
          sx={{
            m: 0,
            '& > div + div': { borderTop: 1, borderColor: 'divider' },
          }}>
          <DetailRow label='速度' icon={<SpeedIcon />}>
            {Math.round(selected.speed)} km/h
          </DetailRow>
          <DetailRow label='積載' icon={<ScaleIcon />}>
            {load.toLocaleString()} / {driver.maxLoadWeight.toLocaleString()}{' '}
            kg（{rate}%）
            <Box sx={{ mt: 1, width: 140, ml: 'auto' }}>
              <Meter
                value={rate}
                label='積載率'
                tone={rate > 100 ? 'error' : 'neutral'}
              />
            </Box>
          </DetailRow>
          <DetailRow label='本日の運転' icon={<ScheduleIcon />}>
            {driver.totalDrivingHours.toFixed(1)} 時間
            {hoursLevel !== 'ok' && (
              <Box component='span' sx={{ ml: 2 }}>
                <StatusBadge
                  plain
                  label={hoursLevel === 'over' ? '上限超過' : '上限間近'}
                  tone={hoursLevel === 'over' ? 'error' : 'warning'}
                />
              </Box>
            )}
          </DetailRow>
          <DetailRow label='連絡先' icon={<PhoneIcon />}>
            {driver.phone}
          </DetailRow>
        </Box>

        {/* 積荷 */}
        {shipment && (
          <Box
            sx={{
              mt: 3,
              p: 3,
              borderRadius: 2,
              border: 1,
              borderColor: 'divider',
            }}>
            {/* 荷物の状態は出さない。車両の状態（上のバッジ）と食い違って見える */}
            <Box
              component='button'
              type='button'
              aria-label={`${shipment.trackingNo} の詳細を開く`}
              onClick={() => openShipment(shipment.id)}
              sx={{ ...LINK_BUTTON_SX, fontSize: 13, mb: 1 }}>
              {shipment.trackingNo}
            </Box>
            <Typography sx={{ fontSize: 14 }}>{shipment.contents}</Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 1 }}>
              {shipment.weight.toLocaleString()} kg・
              {shipment.sender.company} → {shipment.receiver.company}
            </Typography>
          </Box>
        )}
      </Box>
    </Box>
  )
}
