/**
 * 荷物の一覧 — 探す・絞る・詳細を開く
 *
 * 並びは「先に手を付ける順」に固定する。担当は列の見出しで並べ替える
 * より、上から読んで例外を拾うほうが速い
 */
import SearchIcon from '@mui/icons-material/Search'
import { Box, InputAdornment, Typography } from '@mui/material'
import { useMemo, useState } from 'react'

import { CustomTextField } from '@/components/Form/CustomTextField'
import { Button } from '@/components/ui/Button'
import { ICON_SIZE } from '@/components/ui/icon'
import { touchTargetSx } from '@/themes/touchTarget'

import { DATA_TABLE_SX, IDENTIFIER_SX } from './dataTableSx'
import { RouteLine } from './RouteLine'
import { StatusBadge } from './StatusBadge'

import { DRIVERS, HANDOVER_LABELS, type Shipment } from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import { HANDOVER_ICON } from '~/utils/iconMeta'
import {
  deliveryRisk,
  filterShipments,
  formatDay,
  localDay,
  hubCity,
  routeStage,
  shipmentStage,
  sortByUrgency,
  unassignedShipments,
  type ShipmentFilter,
} from '~/utils/shipment'
import { PRIORITY_META, SHIPMENT_STATUS_META } from '~/utils/statusMeta'
import { notableHandoverRequest } from '~/utils/tracking'

const DRIVER_NAME = new Map(DRIVERS.map((d) => [d.id, d.name]))
const SEARCH_WIDTH = 280

type Stage = ShipmentFilter['stage']

const STAGES: { value: Stage; label: string }[] = [
  { value: 'open', label: '未完了' },
  { value: 'pending', label: '出荷待ち' },
  { value: 'moving', label: '輸送中' },
  { value: 'closed', label: '完了' },
]

const INITIAL_FILTER: ShipmentFilter = {
  query: '',
  stage: 'open',
  unassignedOnly: false,
}

/** 追跡番号をリンクに見せるボタン。行全体ではなく、ここが押せる場所 */
export const LINK_BUTTON_SX = {
  ...IDENTIFIER_SX,
  // 指で操作する端末では、押せる範囲を縦に 44px まで広げる
  ...touchTargetSx,
  appearance: 'none',
  font: 'inherit',
  fontWeight: 700,
  color: 'primary.main',
  bgcolor: 'transparent',
  border: 0,
  p: 0,
  // 押せる高さを確保する（行の高さは変えない）
  minHeight: 24,
  cursor: 'pointer',
  // 押せることを色だけに頼らず、下線でも示す
  textDecoration: 'underline',
  textUnderlineOffset: 3,
  textDecorationThickness: 1,
  '&:hover': { textDecorationThickness: 2 },
  '&:focus-visible': {
    outline: '2px solid',
    outlineColor: 'primary.main',
    outlineOffset: 2,
    borderRadius: 1,
  },
} as const

const countByStage = (shipments: Shipment[], stage: Stage): number =>
  stage === 'open'
    ? shipments.filter((s) => shipmentStage(s) !== 'closed').length
    : shipments.filter((s) => shipmentStage(s) === stage).length

/** 受け取る人が選んだ受け取り方法。詳細を開かなくても一覧で気づけるようにする */
const HandoverNote = ({ shipment }: { shipment: Shipment }) => {
  const method = notableHandoverRequest(shipment)
  if (!method) return null
  const Icon = HANDOVER_ICON[method]
  return (
    <Box
      component='span'
      className='sub'
      sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
      <Icon aria-hidden='true' sx={{ fontSize: ICON_SIZE.inline }} />
      受け取りの希望: {HANDOVER_LABELS[method]}
    </Box>
  )
}

export const ShipmentTable = () => {
  const shipments = useShipments((s) => s.shipments)
  const open = useShipments((s) => s.open)
  const [filter, setFilter] = useState<ShipmentFilter>(INITIAL_FILTER)

  const today = localDay(new Date())
  const rows = useMemo(
    () => sortByUrgency(filterShipments(shipments, filter), today),
    [shipments, filter, today]
  )
  const unassignedCount = unassignedShipments(shipments).length
  const isFiltered =
    filter.query !== '' || filter.unassignedOnly || filter.stage !== 'open'

  return (
    <>
      {/* ── 探す・絞る ── */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: 2,
          px: 5,
          pb: 3,
        }}>
        <Box sx={{ width: { xs: '100%', sm: SEARCH_WIDTH } }}>
          <CustomTextField
            label='荷物を探す'
            size='small'
            type='search'
            placeholder='追跡番号・内容・荷主・地名'
            value={filter.query}
            onChange={(e) =>
              setFilter((f) => ({ ...f, query: e.target.value }))
            }
            InputProps={{
              startAdornment: (
                <InputAdornment position='start'>
                  <SearchIcon aria-hidden='true' sx={{ fontSize: 18 }} />
                </InputAdornment>
              ),
            }}
          />
        </Box>
        <Box
          role='group'
          aria-label='区分で絞る'
          sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {STAGES.map((stage) => {
            const selected = filter.stage === stage.value
            return (
              <Button
                key={stage.value}
                size='sm'
                variant={selected ? 'default' : 'outline'}
                aria-pressed={selected}
                onClick={() =>
                  setFilter((f) => ({ ...f, stage: stage.value }))
                }>
                {stage.label} {countByStage(shipments, stage.value)}
              </Button>
            )
          })}
        </Box>
        <Button
          size='sm'
          variant={filter.unassignedOnly ? 'default' : 'outline'}
          aria-pressed={filter.unassignedOnly}
          onClick={() =>
            setFilter((f) => ({ ...f, unassignedOnly: !f.unassignedOnly }))
          }>
          未割当のみ {unassignedCount}
        </Button>
      </Box>

      {/* 絞り込みの結果を読み上げに伝える */}
      <Typography
        role='status'
        sx={{
          px: 5,
          pb: 2,
          fontSize: 13,
          color: 'text.secondary',
          fontVariantNumeric: 'tabular-nums',
        }}>
        {rows.length}件を表示（先に手を付ける順）
      </Typography>

      {rows.length === 0 ? (
        <Box
          sx={{
            px: 5,
            py: 8,
            textAlign: 'center',
            borderTop: 1,
            borderColor: 'divider',
          }}>
          <Typography sx={{ fontSize: 14, fontWeight: 700, mb: 1 }}>
            条件に合う荷物はありません
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 3 }}>
            探す言葉を短くするか、絞り込みを外してください
          </Typography>
          {isFiltered && (
            <Button
              size='sm'
              variant='outline'
              onClick={() => setFilter(INITIAL_FILTER)}>
              絞り込みを外す
            </Button>
          )}
        </Box>
      ) : (
        // 列を潰さず、狭い画面では表ごと横に送る
        <Box sx={{ overflowX: 'auto', borderTop: 1, borderColor: 'divider' }}>
          <Box component='table' sx={{ ...DATA_TABLE_SX, minWidth: 960 }}>
            <thead>
              <tr>
                <th scope='col'>追跡番号</th>
                <th scope='col'>優先度</th>
                <th scope='col'>内容・荷主</th>
                <th scope='col'>ルート・納期</th>
                <th scope='col' className='num'>
                  重量
                </th>
                <th scope='col'>担当</th>
                <th scope='col'>状態</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const risk = deliveryRisk(s, today)
                const driverName = s.driver ? DRIVER_NAME.get(s.driver) : null
                return (
                  <tr key={s.id}>
                    <td>
                      <Box
                        component='button'
                        type='button'
                        aria-label={`${s.trackingNo} の詳細を開く`}
                        onClick={() => open(s.id)}
                        sx={LINK_BUTTON_SX}>
                        {s.trackingNo}
                      </Box>
                    </td>
                    <td>
                      <StatusBadge
                        {...PRIORITY_META[s.priority]}
                        plain={!PRIORITY_META[s.priority].icon}
                      />
                    </td>
                    <td>
                      {s.contents}
                      <span className='sub'>
                        {s.sender.company} → {s.receiver.company}
                      </span>
                      <HandoverNote shipment={s} />
                    </td>
                    <td className='nowrap'>
                      <RouteLine
                        origin={hubCity(s.originHub)}
                        destination={hubCity(s.destinationHub)}
                        stage={routeStage(s)}
                      />
                      <Box
                        component='span'
                        className='sub'
                        sx={
                          risk === 'late'
                            ? { color: 'error.textContrast', fontWeight: 700 }
                            : risk === 'due_today'
                              ? {
                                  color: 'warning.textContrast',
                                  fontWeight: 700,
                                }
                              : undefined
                        }>
                        納期 {formatDay(s.estimatedDelivery)}
                        {risk === 'late' && '・超過'}
                        {risk === 'due_today' && '・本日'}
                      </Box>
                    </td>
                    <td className='num nowrap'>
                      {s.weight.toLocaleString()} kg
                    </td>
                    <td className='nowrap'>
                      {driverName ??
                        (risk === 'done' ? (
                          <Box
                            component='span'
                            sx={{ color: 'text.secondary' }}>
                            記録なし
                          </Box>
                        ) : (
                          <Button
                            size='sm'
                            variant='outline'
                            aria-label={`${s.trackingNo} に担当を割り当てる`}
                            onClick={() => open(s.id)}>
                            割り当てる
                          </Button>
                        ))}
                    </td>
                    <td>
                      <StatusBadge {...SHIPMENT_STATUS_META[s.status]} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </Box>
        </Box>
      )}
    </>
  )
}
