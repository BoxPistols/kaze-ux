/**
 * 配送結果フェーズ — 未解決の例外 → 実績 → ドライバー → 荷物の順に読む
 */
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import DescriptionIcon from '@mui/icons-material/Description'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import EventAvailableIcon from '@mui/icons-material/EventAvailable'
import FileDownloadIcon from '@mui/icons-material/FileDownload'
import NoteAddIcon from '@mui/icons-material/NoteAdd'
import PaymentsIcon from '@mui/icons-material/Payments'
import ReplayIcon from '@mui/icons-material/Replay'
import ScheduleIcon from '@mui/icons-material/Schedule'
import StarIcon from '@mui/icons-material/Star'
import { Box, Grid, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { CustomTextField } from '@/components/Form/CustomTextField'
import { Columns3D, type ColumnsCellRef } from '@/components/spatial/columns'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { ICON_SIZE } from '@/components/ui/icon'
import { IconButton } from '@/components/ui/icon-button'
import { StatCard } from '@/components/ui/stat-card'
import { PageHeader } from '@/components/ui/text/pageHeader'
import { motionOf, sceneEnterSx } from '@/themes/motion'

import { DATA_TABLE_SX } from './dataTableSx'
import { Panel } from './Panel'
import { LINK_BUTTON_SX } from './ShipmentTable'
import { StatusBadge } from './StatusBadge'
import { VehicleTile } from './VehicleTile'

import {
  DELAY_REASON_LABELS,
  DRIVERS,
  HANDOVER_LABELS,
  SHIPMENTS,
} from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import { useSimulation, INCIDENT_LABELS } from '~/data/simulation'
import { downloadCsv, toCsv } from '~/utils/csv'
import { formatDuration, summarizeIncidents } from '~/utils/dispatch'
import { formatCurrency, formatShortTime } from '~/utils/format'
import {
  INCIDENT_SEVERITY,
  incidentAgeSeconds,
  rankIncidents,
} from '~/utils/incidentPriority'
import { odCellLabel, odMatrix, shipmentsInCell } from '~/utils/odMatrix'
import {
  deliveredInRun,
  deliveredOnTime,
  delayBreakdown,
  lateWithoutReason,
  onTimeRate,
} from '~/utils/shipment'
import {
  DRIVER_STATUS_META,
  INCIDENT_STATE_META,
  SEVERITY_META,
  SHIPMENT_STATUS_META,
} from '~/utils/statusMeta'

// メモ用の型
interface ShipmentNote {
  shipmentId: string
  note: string
}

const DRIVER_NAME = new Map(DRIVERS.map((d) => [d.id, d.name]))

/** 数値カードの右上に置く絵 */
const STAT_ICON_SX = { fontSize: ICON_SIZE.feature, color: 'text.secondary' }

export const CompleteView = () => {
  const deliveryCount = useSimulation((s) => s.deliveryCount)
  const shipments = useShipments((s) => s.shipments)
  const openShipment = useShipments((s) => s.open)
  const resetShipments = useShipments((s) => s.reset)
  const incidents = useSimulation((s) => s.incidents)
  const elapsedSeconds = useSimulation((s) => s.elapsedSeconds)
  const positions = useSimulation((s) => s.positions)
  const reset = useSimulation((s) => s.reset)
  const setViewMode = useSimulation((s) => s.setViewMode)
  const selectIncident = useSimulation((s) => s.selectIncident)

  const [resetDialogOpen, setResetDialogOpen] = useState(false)
  const [noteDialogOpen, setNoteDialogOpen] = useState(false)
  const [noteTarget, setNoteTarget] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')
  const [notes, setNotes] = useState<ShipmentNote[]>([])
  const [invoiced, setInvoiced] = useState<Set<string>>(new Set())
  // OD 行列で選んだ区間。荷物別の実績をこの区間に絞る
  const [odCell, setOdCell] = useState<ColumnsCellRef | null>(null)

  const od = useMemo(() => odMatrix(shipments), [shipments])
  const shownShipments = shipmentsInCell(shipments, od, odCell)
  const odLabel = odCell ? odCellLabel(od, odCell) : null

  const incidentSummary = summarizeIncidents(incidents)
  const openIncidents = rankIncidents(incidents)
  const resolvedIncidents = incidents.filter((i) => i.resolved)
  const totalRevenue = shipments.reduce((sum, s) => sum + s.cost, 0)
  const totalWeight = shipments.reduce((sum, s) => sum + s.weight, 0)
  const onTime = onTimeRate(shipments)
  const deliveredCount = shipments.filter((s) => s.deliveredAt).length
  const onTimeCount = shipments.filter(
    (s) => deliveredOnTime(s) === true
  ).length
  // 遅れて届いたのに理由が未記入の荷物。振り返りで原因を数えられない
  const unexplained = lateWithoutReason(shipments)
  const delays = delayBreakdown(shipments)
  const lateCount = delays.reduce((sum, row) => sum + row.count, 0)
  const maxDelay = Math.max(1, ...delays.map((row) => row.count))
  const elapsed = formatDuration(elapsedSeconds)
  const hasRun = elapsedSeconds > 0

  const handleAddNote = () => {
    if (!noteTarget || !noteText.trim()) return
    setNotes((prev) => [
      ...prev,
      { shipmentId: noteTarget, note: noteText.trim() },
    ])
    toast.success('メモを追加しました')
    setNoteDialogOpen(false)
    setNoteText('')
    setNoteTarget(null)
  }

  const handleInvoice = (id: string) => {
    setInvoiced((prev) => new Set([...prev, id]))
    toast.success('請求書を発行しました')
  }

  const handleExportCSV = () => {
    const csv = toCsv(
      [
        '追跡番号',
        '内容',
        '荷主',
        '届け先',
        '重量(kg)',
        '金額(円)',
        '状態',
        '納期',
        '配達日',
        '遅延理由',
        '受け渡し',
        '受取人',
      ],
      shipments.map((s) => [
        s.trackingNo,
        s.contents,
        s.sender.company,
        s.receiver.company,
        s.weight,
        s.cost,
        SHIPMENT_STATUS_META[s.status].label,
        s.estimatedDelivery.slice(0, 10),
        s.deliveredAt?.slice(0, 10) ?? '',
        s.delayReason ? DELAY_REASON_LABELS[s.delayReason] : '',
        s.proof ? HANDOVER_LABELS[s.proof.method] : '',
        s.proof?.receivedBy ?? '',
      ])
    )
    downloadCsv('kaze-logistics-shipments.csv', csv)
    toast.success(`${shipments.length}件を CSV に出力しました`)
  }

  /** 監視画面へ移り、そのインシデントの対応パネルを開く */
  const handleOpenIncident = (id: string) => {
    setViewMode('monitor')
    selectIncident(id)
  }

  return (
    <Box
      component='main'
      sx={{ flex: 1, overflow: 'auto', bgcolor: 'background.default' }}>
      <Box
        sx={{
          maxWidth: 1120,
          mx: 'auto',
          px: { xs: 4, md: 8 },
          py: 8,
          ...sceneEnterSx,
        }}>
        <PageHeader
          title='配送結果'
          subtitle={
            hasRun
              ? `稼働 ${elapsed} 時点の実績`
              : 'まだ配送を開始していません。出荷準備から開始してください'
          }
          actions={
            <>
              <Button variant='outline' size='sm' onClick={handleExportCSV}>
                <FileDownloadIcon
                  sx={{ fontSize: 16, mr: 1 }}
                  aria-hidden='true'
                />
                CSV 出力
              </Button>
              <Button
                variant='outline'
                size='sm'
                onClick={() => setResetDialogOpen(true)}>
                <ReplayIcon sx={{ fontSize: 16, mr: 1 }} aria-hidden='true' />
                最初からやり直す
              </Button>
            </>
          }
        />

        {/* ── KPI: 数値は本文色。色を使うのは「未解決が残っている」ときだけ ── */}
        <Grid container spacing={4} sx={{ mb: 6 }}>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard
              label='この運行の配達'
              icon={<CheckCircleIcon sx={STAT_ICON_SX} />}
              value={deliveryCount}
              unit='件'
              caption={
                deliveryCount > 0
                  ? `1件あたり平均 ${formatDuration(elapsedSeconds / deliveryCount)}`
                  : 'この運行で完了した配達はまだありません'
              }
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard
              label='要対応'
              icon={<ErrorOutlineIcon sx={STAT_ICON_SX} />}
              value={incidentSummary.open}
              unit='件'
              caption={
                incidentSummary.resolutionRate === null
                  ? 'インシデントの発生なし'
                  : `インシデント ${incidentSummary.total}件中 ${incidentSummary.resolved}件を解決`
              }
              accentColor={
                incidentSummary.open > 0 ? 'error.textContrast' : undefined
              }
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard
              label='納期遵守率'
              icon={<EventAvailableIcon sx={STAT_ICON_SX} />}
              value={onTime ?? '—'}
              unit={onTime === null ? undefined : '%'}
              caption={
                onTime === null
                  ? '配達済みの荷物はまだありません'
                  : `累計の配達済み ${deliveredCount}件中 ${onTimeCount}件が納期内`
              }
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard
              label='取扱金額'
              icon={<PaymentsIcon sx={STAT_ICON_SX} />}
              value={formatCurrency(totalRevenue)}
              caption={`${shipments.length}件・${totalWeight.toLocaleString()} kg`}
            />
          </Grid>
        </Grid>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {/* ── 未解決のインシデント（残っているときだけ最上段に出す） ── */}
          {openIncidents.length > 0 && (
            <Panel
              title='未解決のインシデント'
              meta={`${openIncidents.length}件・重大度順`}
              flush>
              <Box component='ul' sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {openIncidents.map((inc) => (
                  <Box
                    component='li'
                    key={inc.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      columnGap: 4,
                      rowGap: 2,
                      px: 5,
                      py: 3,
                      borderTop: 1,
                      borderColor: 'divider',
                    }}>
                    <StatusBadge
                      {...SEVERITY_META[INCIDENT_SEVERITY[inc.type]]}
                    />
                    <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
                      <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                        {INCIDENT_LABELS[inc.type]} —{' '}
                        {DRIVER_NAME.get(inc.driverId) ?? '担当不明'}
                      </Typography>
                      <Typography
                        sx={{ fontSize: 13, color: 'text.secondary' }}>
                        {inc.title}・発生から{' '}
                        <Box
                          component='span'
                          sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatShortTime(
                            incidentAgeSeconds(inc, elapsedSeconds)
                          )}
                        </Box>
                      </Typography>
                    </Box>
                    <Button
                      variant='outline'
                      size='sm'
                      onClick={() => handleOpenIncident(inc.id)}>
                      対応する
                    </Button>
                  </Box>
                ))}
              </Box>
            </Panel>
          )}

          {/* ── 遅れの理由の内訳。1 件ずつでなく傾向で見る ── */}
          {delays.length > 0 && (
            <Panel
              title='遅れの理由'
              meta={`${lateCount}件`}
              description='遅れて届いた荷物を理由ごとに数えています'>
              <Box
                component='ul'
                sx={{ listStyle: 'none', m: 0, px: 5, pb: 4, pt: 0 }}>
                {delays.map((row) => (
                  <Box
                    component='li'
                    key={row.reason ?? 'unexplained'}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: {
                        xs: 'minmax(0, 1fr) max-content',
                        sm: '160px minmax(0, 1fr) max-content',
                      },
                      alignItems: 'center',
                      columnGap: 3,
                      rowGap: 1,
                      py: 1.5,
                      fontSize: 14,
                    }}>
                    <Box
                      component='span'
                      sx={{
                        color: row.reason ? 'text.primary' : 'text.secondary',
                      }}>
                      {row.reason ? DELAY_REASON_LABELS[row.reason] : '未記入'}
                    </Box>
                    {/* 棒の長さは最多の理由を 100% とした割合。数字は右に必ず添える */}
                    <Box
                      aria-hidden='true'
                      sx={{
                        gridColumn: { xs: '1 / -1', sm: 'auto' },
                        gridRow: { xs: 2, sm: 'auto' },
                        height: 8,
                        borderRadius: 1,
                        bgcolor: 'action.hover',
                        overflow: 'hidden',
                      }}>
                      <Box
                        sx={{
                          height: '100%',
                          width: `${(row.count / maxDelay) * 100}%`,
                          borderRadius: 1,
                          bgcolor: row.reason
                            ? 'warning.main'
                            : 'text.disabled',
                          transition: motionOf(['width'], 'scene', 'enter'),
                        }}
                      />
                    </Box>
                    <Box
                      component='span'
                      sx={{
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                        textAlign: 'right',
                      }}>
                      {row.count}件
                    </Box>
                  </Box>
                ))}
              </Box>
            </Panel>
          )}

          {/* ── 遅れて届いたのに理由が未記入の荷物 ── */}
          {unexplained.length > 0 && (
            <Panel
              title='遅れの理由が未記入'
              meta={`${unexplained.length}件`}
              flush>
              <Box component='ul' sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {unexplained.map((s) => (
                  <Box
                    component='li'
                    key={s.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3,
                      px: 5,
                      py: 3,
                      borderTop: 1,
                      borderColor: 'divider',
                    }}>
                    <StatusBadge
                      label='遅延'
                      tone='warning'
                      icon={<ScheduleIcon />}
                    />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontSize: 14, fontWeight: 700 }} noWrap>
                        {s.trackingNo}
                      </Typography>
                      <Typography
                        sx={{ fontSize: 13, color: 'text.secondary' }}
                        noWrap>
                        {s.contents}
                      </Typography>
                    </Box>
                    <Button
                      variant='outline'
                      size='sm'
                      onClick={() => openShipment(s.id)}>
                      理由を記録
                    </Button>
                  </Box>
                ))}
              </Box>
            </Panel>
          )}

          {/* ── ドライバー別実績 ── */}
          <Panel title='ドライバー別実績' meta={`${DRIVERS.length}名`} flush>
            {/* 列を潰さず、狭い画面では表ごと横に送る */}
            <Box sx={{ overflowX: 'auto' }}>
              <Box component='table' sx={{ ...DATA_TABLE_SX, minWidth: 640 }}>
                <thead>
                  <tr>
                    <th scope='col'>ドライバー</th>
                    <th scope='col'>車両</th>
                    <th scope='col' className='num'>
                      本日の配達
                    </th>
                    <th scope='col' className='num'>
                      評価
                    </th>
                    <th scope='col' className='num'>
                      インシデント
                    </th>
                    <th scope='col'>現在の状態</th>
                  </tr>
                </thead>
                <tbody>
                  {DRIVERS.map((d) => {
                    const dp = positions.find((p) => p.driverId === d.id)
                    const count = incidents.filter(
                      (i) => i.driverId === d.id
                    ).length
                    const open = incidents.filter(
                      (i) => i.driverId === d.id && !i.resolved
                    ).length
                    // 運行前の実績に、この運行で届けた分を足す（上の「この運行の配達」と揃う）
                    const inRun = deliveredInRun(d.id, shipments, SHIPMENTS)
                    return (
                      <tr key={d.id}>
                        <td>
                          <Box component='span' sx={{ fontWeight: 700 }}>
                            {d.name}
                          </Box>
                          <span className='sub'>{d.licensePlate}</span>
                        </td>
                        <td className='nowrap'>
                          <Box
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 2.5,
                            }}>
                            <VehicleTile vehicle={d.vehicle} />
                            {d.vehicle}
                          </Box>
                        </td>
                        <td className='num'>
                          {d.deliveriesToday + inRun}件
                          {inRun > 0 && (
                            <span className='sub'>この運行で {inRun}件</span>
                          )}
                        </td>
                        <td className='num nowrap'>
                          <StarIcon
                            aria-hidden='true'
                            sx={{
                              fontSize: 14,
                              color: 'text.secondary',
                              verticalAlign: '-2px',
                              mr: 0.5,
                            }}
                          />
                          {d.rating.toFixed(1)}
                        </td>
                        <td className='num nowrap'>
                          {count === 0 ? (
                            <Box component='span' color='text.secondary'>
                              なし
                            </Box>
                          ) : open > 0 ? (
                            <Box
                              component='span'
                              sx={{
                                color: 'error.textContrast',
                                fontWeight: 700,
                              }}>
                              {count}件（未解決 {open}）
                            </Box>
                          ) : (
                            `${count}件`
                          )}
                        </td>
                        <td>
                          {dp ? (
                            <StatusBadge {...DRIVER_STATUS_META[dp.status]} />
                          ) : (
                            <StatusBadge label='不明' tone='neutral' />
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Box>
            </Box>
          </Panel>

          {/* ── 対応済みのインシデント ── */}
          {resolvedIncidents.length > 0 && (
            <Panel
              title='対応済みのインシデント'
              meta={`${resolvedIncidents.length}件`}
              flush>
              <Box sx={{ overflowX: 'auto' }}>
                <Box component='table' sx={{ ...DATA_TABLE_SX, minWidth: 640 }}>
                  <thead>
                    <tr>
                      <th scope='col'>種別</th>
                      <th scope='col'>ドライバー</th>
                      <th scope='col'>内容</th>
                      <th scope='col'>対応</th>
                      <th scope='col'>状態</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resolvedIncidents.map((inc) => (
                      <tr key={inc.id}>
                        <td className='nowrap'>
                          <Box component='span' sx={{ fontWeight: 700 }}>
                            {INCIDENT_LABELS[inc.type]}
                          </Box>
                        </td>
                        <td className='nowrap'>
                          {DRIVER_NAME.get(inc.driverId) ?? '担当不明'}
                        </td>
                        <td>{inc.title}</td>
                        <td>{inc.resolution}</td>
                        <td>
                          <StatusBadge {...INCIDENT_STATE_META.resolved} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Box>
              </Box>
            </Panel>
          )}

          {/* ── 区間別の荷物（OD 行列）。選んだ区間で下の荷物一覧を絞る ── */}
          {od.total > 0 && (
            <Panel
              title='区間別の荷物'
              meta={`${od.total}件`}
              description='発地と着地の組み合わせごとの件数です。区間を選ぶと、荷物別の実績をその区間に絞ります'>
              <Box sx={{ px: 5, pb: 5 }}>
                <Columns3D
                  title='発地 × 着地の荷物の件数'
                  titleComponent='h3'
                  rows={od.rows}
                  columns={od.columns}
                  values={od.values}
                  unit='件'
                  viewId='sky-kaze-od-matrix'
                  selectedCell={odCell}
                  onSelectCell={setOdCell}
                />
              </Box>
            </Panel>
          )}

          {/* ── 荷物別の実績 ── */}
          <Panel
            title='荷物別の実績'
            meta={
              odLabel
                ? `${odLabel}・${shownShipments.length}件 / 全 ${shipments.length}件`
                : `${shipments.length}件`
            }
            action={
              odCell ? (
                <Button
                  variant='ghost'
                  size='sm'
                  onClick={() => setOdCell(null)}>
                  絞り込みを解除
                </Button>
              ) : undefined
            }
            flush>
            <Box sx={{ overflowX: 'auto' }}>
              <Box component='table' sx={{ ...DATA_TABLE_SX, minWidth: 760 }}>
                <thead>
                  <tr>
                    <th scope='col'>追跡番号</th>
                    <th scope='col'>内容・荷主</th>
                    <th scope='col' className='num'>
                      金額
                    </th>
                    <th scope='col'>状態</th>
                    <th scope='col'>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {shownShipments.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <Box component='span' sx={{ color: 'text.secondary' }}>
                          この区間の荷物はありません
                        </Box>
                      </td>
                    </tr>
                  )}
                  {shownShipments.map((s) => {
                    const note = notes.find((n) => n.shipmentId === s.id)
                    const isInvoiced = invoiced.has(s.id)
                    return (
                      <tr key={s.id}>
                        <td>
                          <Box
                            component='button'
                            type='button'
                            aria-label={`${s.trackingNo} の詳細を開く`}
                            onClick={() => openShipment(s.id)}
                            sx={LINK_BUTTON_SX}>
                            {s.trackingNo}
                          </Box>
                        </td>
                        <td>
                          {s.contents}
                          <span className='sub'>
                            {s.sender.company} → {s.receiver.company}
                          </span>
                          {note && (
                            <Box
                              component='span'
                              className='sub'
                              sx={{ mt: 1 }}>
                              メモ: {note.note}
                            </Box>
                          )}
                        </td>
                        <td className='num nowrap'>{formatCurrency(s.cost)}</td>
                        <td>
                          <StatusBadge {...SHIPMENT_STATUS_META[s.status]} />
                        </td>
                        <td className='nowrap'>
                          <IconButton
                            tooltip='メモを追加'
                            size='small'
                            onClick={() => {
                              setNoteTarget(s.id)
                              setNoteDialogOpen(true)
                            }}>
                            <NoteAddIcon sx={{ fontSize: 18 }} />
                          </IconButton>
                          <IconButton
                            tooltip={
                              isInvoiced ? '請求書は発行済み' : '請求書を発行'
                            }
                            size='small'
                            disabled={isInvoiced}
                            onClick={() => handleInvoice(s.id)}>
                            <DescriptionIcon sx={{ fontSize: 18 }} />
                          </IconButton>
                          {isInvoiced && (
                            <Box
                              component='span'
                              sx={{
                                ml: 1,
                                fontSize: 12,
                                color: 'text.secondary',
                              }}>
                              発行済み
                            </Box>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Box>
            </Box>
          </Panel>
        </Box>
      </Box>

      {/* ── ダイアログ ── */}
      <FormDialog
        open={noteDialogOpen}
        title='配送メモを追加'
        description={`${noteTarget ? (shipments.find((s) => s.id === noteTarget)?.trackingNo ?? '') : ''} にメモを追加します`}
        onSubmit={handleAddNote}
        onCancel={() => {
          setNoteDialogOpen(false)
          setNoteText('')
        }}
        submitText='追加'
        submitDisabled={!noteText.trim()}>
        {/* placeholder はラベルの代わりにならない（フォーカスすると消え、
            支援技術にも名前として渡らない）。DS の CustomTextField は
            ラベルを必須にしているので、ここで明示する */}
        <CustomTextField
          label='メモ'
          autoFocus
          fullWidth
          multiline
          rows={3}
          placeholder='配送に関するメモを入力...'
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          sx={{ mt: 1 }}
        />
      </FormDialog>

      <ConfirmDialog
        open={resetDialogOpen}
        onCancel={() => setResetDialogOpen(false)}
        onConfirm={() => {
          reset()
          resetShipments()
          setResetDialogOpen(false)
        }}
        title='最初からやり直しますか？'
        description='配達実績とインシデントの記録を消して、出荷準備に戻ります。'
        confirmText='やり直す'
      />
    </Box>
  )
}
