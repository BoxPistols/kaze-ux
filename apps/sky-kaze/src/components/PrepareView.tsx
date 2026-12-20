/**
 * 出荷準備フェーズ — 荷物と配車 → ドライバー確認 → 出発前点検（車両ごと）→ 配送開始
 *
 * 「次に何をすれば出発できるか」を画面下の固定バーが常に答える
 */
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import EventAvailableIcon from '@mui/icons-material/EventAvailable'
import FactCheckIcon from '@mui/icons-material/FactCheck'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import {
  Box,
  Grid,
  Step,
  StepLabel,
  Stepper,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import {
  ContainerView3D,
  type ContainerPosition,
} from '@/components/spatial/container'
import { Button } from '@/components/ui/Button'
import { FormDialog } from '@/components/ui/dialog'
import { ICON_SIZE } from '@/components/ui/icon'
import { StatCard } from '@/components/ui/stat-card'
import { PageHeader } from '@/components/ui/text/pageHeader'
import { motionOf, sceneEnterSx } from '@/themes/motion'

import { DATA_TABLE_SX } from './dataTableSx'
import { Panel } from './Panel'
import { ShipmentTable } from './ShipmentTable'
import { StatusBadge } from './StatusBadge'
import { VehicleTile } from './VehicleTile'

import type { Shipment } from '~/data/logistics'

import { SHIPMENTS, DRIVERS, HUBS } from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import { useSimulation } from '~/data/simulation'
import {
  DEPARTURE_CHECKS,
  type Departure,
  cargoCautions,
  checkKey,
  checkedCount,
  departures,
  dutyStatus,
  isCleared,
  pendingDepartures,
  type DepartureCheck,
} from '~/utils/departure'
import {
  drivingHoursLevel,
  loadRate,
  urgentPendingShipments,
} from '~/utils/dispatch'
import { CAUTION_ICON, DEPARTURE_CHECK_ICON } from '~/utils/iconMeta'
import {
  UNPLACED_REASON_LABELS,
  planLoad,
  vehicleBayOf,
} from '~/utils/loadPlan'
import {
  driverLoad,
  hubCity,
  localDay,
  shipmentStage,
  unassignedShipments,
} from '~/utils/shipment'
import { DUTY_STATUS_META } from '~/utils/statusMeta'

/** 数値カードの右上に置く絵。対象を表す寸法で、文字より沈めた色 */
const STAT_ICON_SX = { fontSize: ICON_SIZE.feature, color: 'text.secondary' }

const STEP_LABELS = ['荷物と配車', 'ドライバー確認', '出発前点検']

/** 各ステップで担当が確かめること。区画見出しの横に置く */
const STEP_INSTRUCTIONS = [
  '納期の近い順に並びます。追跡番号から詳細を開き、担当を割り当てます',
  '出発する車両と積載の余裕、運転時間を確認します',
  '走らせる車両を 1 台ずつ確かめます。全車両の点検が済むと配送を開始できます',
]

/** CustomSelect は MenuItem の children ではなく options 配列を受け取る */
const HUB_OPTIONS = HUBS.map((h) => ({
  value: h.code,
  label: `${h.code} — ${h.name}`,
}))

const PRIORITY_OPTIONS = [
  { value: 'standard', label: '標準' },
  { value: 'express', label: '速達' },
  { value: 'same_day', label: '当日' },
]

const EMPTY_NEW_SHIPMENT = {
  contents: '',
  senderCompany: '',
  receiverCompany: '',
  receiverPhone: '',
  originHub: '',
  destinationHub: '',
  weight: '',
  priority: 'standard' as 'standard' | 'express' | 'same_day',
  specialInstructions: '',
}

const DRIVING_HOURS_NOTE = {
  ok: null,
  warning: '上限が近い',
  over: '上限超過',
} as const

export const PrepareView = () => {
  const theme = useTheme()
  const isNarrow = useMediaQuery(theme.breakpoints.down('sm'))
  const setViewMode = useSimulation((s) => s.setViewMode)
  const play = useSimulation((s) => s.play)
  const shipments = useShipments((s) => s.shipments)
  const addShipment = useShipments((s) => s.add)
  const openShipment = useShipments((s) => s.open)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [activeStep, setActiveStep] = useState(0)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [newShipment, setNewShipment] = useState(EMPTY_NEW_SHIPMENT)

  const toggleCheck = (driverId: string, checkId: DepartureCheck['id']) => {
    const key = checkKey(driverId, checkId)
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  /** その車両の点検をまとめて済みにする。済んでいれば外す */
  const toggleVehicle = (driverId: string) => {
    setChecked((prev) => {
      const next = new Set(prev)
      const clear = isCleared(driverId, prev)
      for (const c of DEPARTURE_CHECKS) {
        const key = checkKey(driverId, c.id)
        if (clear) next.delete(key)
        else next.add(key)
      }
      return next
    })
  }

  // 走らせる車両（荷物を持つ車両）と、点検の進み具合
  const departing = departures(DRIVERS, shipments, localDay(new Date()))
  const notCleared = pendingDepartures(departing, checked)
  const clearedCount = departing.length - notCleared.length
  const allChecked = departing.length > 0 && notCleared.length === 0

  const weightValue = Number(newShipment.weight)
  const sameHub =
    newShipment.originHub !== '' &&
    newShipment.originHub === newShipment.destinationHub
  const canSubmitShipment =
    newShipment.contents.trim() !== '' &&
    newShipment.originHub !== '' &&
    newShipment.destinationHub !== '' &&
    !sameHub &&
    Number.isFinite(weightValue) &&
    weightValue > 0

  const handleAddShipment = () => {
    if (!canSubmitShipment) {
      toast.error('内容物・拠点・重量を入力してください')
      return
    }
    const added = addShipment({ ...newShipment, weight: weightValue })
    setAddDialogOpen(false)
    setNewShipment(EMPTY_NEW_SHIPMENT)
    // 追加した荷物をそのまま開く。続けて担当を割り当てられる
    openShipment(added.id)
    toast.success(
      `${added.trackingNo} を追加しました。担当を割り当ててください`
    )
  }

  const pendingShipments = shipments.filter(
    (s) => shipmentStage(s) === 'pending'
  )
  const activeShipments = shipments.filter((s) => shipmentStage(s) === 'moving')
  const unassigned = unassignedShipments(shipments)
  const freeDrivers = DRIVERS.filter((d) => dutyStatus(d, shipments) === 'free')
  const openCount = pendingShipments.length + activeShipments.length
  const urgent = urgentPendingShipments(shipments)

  const isLastStep = activeStep === STEP_LABELS.length - 1
  // 荷物が 1 件も無ければ先へ進めない。点検は最後にまとめて止める
  const canGoNext = activeStep !== 0 || openCount > 0

  const handleStart = () => {
    if (!allChecked) return
    play()
    setViewMode('monitor')
  }

  return (
    <Box
      component='main'
      sx={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'background.default',
      }}>
      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
        <Box
          sx={{
            maxWidth: 1120,
            mx: 'auto',
            px: { xs: 4, md: 8 },
            py: 8,
            ...sceneEnterSx,
          }}>
          <PageHeader
            title='出荷準備'
            subtitle='配車・ドライバー・車両ごとの出発前点検を済ませてから配送を開始します'
            actions={
              <Button
                variant='outline'
                size='sm'
                onClick={() => setAddDialogOpen(true)}>
                荷物を追加
              </Button>
            }
          />

          {/* ── 準備状況。数値は本文色で置き、色は例外にだけ使う ── */}
          <Grid container spacing={4} sx={{ mb: 6 }}>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label='出荷待ち'
                icon={<Inventory2Icon sx={STAT_ICON_SX} />}
                value={pendingShipments.length}
                unit='件'
                caption={
                  urgent.length > 0
                    ? `うち当日便 ${urgent.length}件が集荷待ち`
                    : '当日便の集荷待ちなし'
                }
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label='輸送中'
                icon={<LocalShippingIcon sx={STAT_ICON_SX} />}
                value={activeShipments.length}
                unit='件'
                caption={`全 ${shipments.length}件中`}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label='空き車両'
                icon={<EventAvailableIcon sx={STAT_ICON_SX} />}
                value={freeDrivers.length}
                unit='台'
                caption={`出発する車両 ${departing.length}台`}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label='出発前点検'
                icon={<FactCheckIcon sx={STAT_ICON_SX} />}
                value={`${clearedCount}/${departing.length}`}
                unit='台'
                caption={
                  departing.length === 0
                    ? '出発する車両なし'
                    : allChecked
                      ? '全車両の点検済み'
                      : `残り ${notCleared.length}台`
                }
                progress={{ value: clearedCount, max: departing.length || 1 }}
              />
            </Grid>
          </Grid>

          {/* ── 例外: 出発までに片付けること ── */}
          {(urgent.length > 0 || unassigned.length > 0) && (
            <Box
              role='status'
              sx={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 3,
                px: 4,
                py: 3,
                mb: 6,
                borderRadius: 2,
                bgcolor: 'warning.lighter',
                color: 'warning.textContrast',
              }}>
              <WarningAmberIcon
                aria-hidden='true'
                sx={{ fontSize: 20, mt: 0.5, flexShrink: 0 }}
              />
              <Box sx={{ fontSize: 14, color: 'text.primary', minWidth: 0 }}>
                {urgent.length > 0 && (
                  <Typography sx={{ fontSize: 14 }}>
                    <Box component='span' sx={{ fontWeight: 700 }}>
                      当日便 {urgent.length}件がまだ集荷待ちです。
                    </Box>{' '}
                    {urgent.map((s) => s.trackingNo).join('、')}{' '}
                    を先に手配してください。
                  </Typography>
                )}
                {unassigned.length > 0 && (
                  <Typography sx={{ fontSize: 14 }}>
                    <Box component='span' sx={{ fontWeight: 700 }}>
                      担当が決まっていない荷物が {unassigned.length}件あります。
                    </Box>{' '}
                    一覧の「割り当てる」からドライバーを選んでください。
                  </Typography>
                )}
              </Box>
            </Box>
          )}

          {/* ── ステッパー ── */}
          {/* 狭い幅ではラベルを丸の下へ置く。横並びのままだと 2〜3 文字で折り返す */}
          <Stepper
            activeStep={activeStep}
            alternativeLabel={isNarrow}
            sx={{
              mb: 6,
              // 狭い幅で「ドライバー確認」が 2 行に割れないよう一段小さくする
              '& .MuiStepLabel-label': { fontSize: { xs: 13, sm: 15 } },
            }}>
            {STEP_LABELS.map((label, idx) => (
              <Step key={label} completed={idx < activeStep}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {/* ── Step 1: 荷物確認 ── */}
          {activeStep === 0 && (
            <Panel
              title='出荷予定の荷物'
              meta={`全 ${shipments.length}件`}
              description={STEP_INSTRUCTIONS[0]}
              flush>
              <ShipmentTable />
            </Panel>
          )}

          {/* ── Step 2: ドライバー確認 ── */}
          {activeStep === 1 && (
            <Panel
              title='ドライバー'
              meta={`出発 ${departing.length}台・空き ${freeDrivers.length}台`}
              description={STEP_INSTRUCTIONS[1]}
              flush>
              <Box sx={{ overflowX: 'auto' }}>
                <Box component='table' sx={{ ...DATA_TABLE_SX, minWidth: 860 }}>
                  <thead>
                    <tr>
                      <th scope='col'>ドライバー</th>
                      <th scope='col'>車両</th>
                      <th scope='col'>担当荷物</th>
                      <th scope='col'>積載</th>
                      <th scope='col' className='num'>
                        本日の運転
                      </th>
                      <th scope='col'>状態</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DRIVERS.map((d) => {
                      const load = driverLoad(d, shipments, SHIPMENTS)
                      const rate = loadRate({
                        currentLoadWeight: load,
                        maxLoadWeight: d.maxLoadWeight,
                      })
                      const hoursNote =
                        DRIVING_HOURS_NOTE[
                          drivingHoursLevel(d.totalDrivingHours)
                        ]
                      const cargo =
                        departing.find((x) => x.driver.id === d.id)
                          ?.shipments ?? []
                      return (
                        <tr key={d.id}>
                          <td>
                            <Box component='span' sx={{ fontWeight: 700 }}>
                              {d.name}
                            </Box>
                            <span className='sub'>{d.phone}</span>
                          </td>
                          <td>
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 2.5,
                              }}>
                              <VehicleTile vehicle={d.vehicle} />
                              <Box>
                                {d.vehicle}
                                <span className='sub'>{d.licensePlate}</span>
                              </Box>
                            </Box>
                          </td>
                          <td>
                            {cargo.length > 0 ? (
                              <>
                                {cargo.length}件
                                <span className='sub'>
                                  まず {hubCity(cargo[0].destinationHub)} へ
                                </span>
                              </>
                            ) : (
                              <Box
                                component='span'
                                sx={{ color: 'text.secondary' }}>
                                なし
                              </Box>
                            )}
                          </td>
                          <td>
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 2,
                                minWidth: 150,
                              }}>
                              <Box
                                role='progressbar'
                                aria-label={`${d.name} の積載率`}
                                aria-valuenow={rate}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                sx={{
                                  flex: 1,
                                  height: 6,
                                  borderRadius: 3,
                                  bgcolor: 'action.hover',
                                  overflow: 'hidden',
                                }}>
                                <Box
                                  sx={{
                                    width: `${Math.min(rate, 100)}%`,
                                    height: '100%',
                                    bgcolor: 'text.secondary',
                                  }}
                                />
                              </Box>
                              <Box
                                component='span'
                                sx={{
                                  width: 40,
                                  textAlign: 'right',
                                  fontVariantNumeric: 'tabular-nums',
                                }}>
                                {rate}%
                              </Box>
                            </Box>
                            <span className='sub'>
                              {load.toLocaleString()} /{' '}
                              {d.maxLoadWeight.toLocaleString()} kg
                            </span>
                          </td>
                          <td className='num nowrap'>
                            {d.totalDrivingHours.toFixed(1)} 時間
                            {hoursNote && (
                              <Box
                                component='span'
                                className='sub'
                                sx={{
                                  color: 'warning.textContrast',
                                  fontWeight: 700,
                                }}>
                                {hoursNote}
                              </Box>
                            )}
                          </td>
                          <td>
                            <StatusBadge
                              {...DUTY_STATUS_META[dutyStatus(d, shipments)]}
                            />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </Box>
              </Box>
            </Panel>
          )}

          {/* ── Step 2: 積み付け計画（出発する車両ごと） ── */}
          {activeStep === 1 && (
            <LoadPlanPanel departing={departing} shipments={shipments} />
          )}

          {/* ── Step 3: 出発前点検（車両ごと） ── */}
          {activeStep === 2 && (
            <Panel
              title='出発前点検'
              meta={`${clearedCount}/${departing.length}台`}
              description={STEP_INSTRUCTIONS[2]}
              flush>
              {departing.length === 0 && (
                <Box
                  sx={{
                    px: 5,
                    py: 8,
                    borderTop: 1,
                    borderColor: 'divider',
                    textAlign: 'center',
                  }}>
                  <Typography sx={{ fontWeight: 700, mb: 1 }}>
                    走らせる車両がありません
                  </Typography>
                  <Typography
                    sx={{ fontSize: 14, color: 'text.secondary', mb: 4 }}>
                    荷物をドライバーに割り当てると、その車両の点検がここに並びます
                  </Typography>
                  <Button variant='outline' onClick={() => setActiveStep(0)}>
                    荷物と配車へ戻る
                  </Button>
                </Box>
              )}
              {departing.map(({ driver, shipments: cargo }) => {
                const done = checkedCount(driver.id, checked)
                const cleared = done === DEPARTURE_CHECKS.length
                const cautions = cargoCautions(cargo)
                const weight = cargo.reduce((sum, c) => sum + c.weight, 0)
                return (
                  <Box
                    key={driver.id}
                    role='group'
                    aria-label={`${driver.name} の出発前点検`}
                    sx={{ borderTop: 1, borderColor: 'divider' }}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        columnGap: 3,
                        rowGap: 1,
                        px: 5,
                        pt: 4,
                        pb: 2,
                      }}>
                      <VehicleTile vehicle={driver.vehicle} />
                      <Box sx={{ minWidth: 0, flex: '1 1 240px' }}>
                        <Typography
                          component='h3'
                          sx={{ fontSize: 15, fontWeight: 700 }}>
                          {driver.name}
                          <Box
                            component='span'
                            sx={{
                              ml: 2,
                              fontSize: 13,
                              fontWeight: 400,
                              color: 'text.secondary',
                            }}>
                            {driver.vehicle}・{driver.licensePlate}
                          </Box>
                        </Typography>
                        <Typography
                          sx={{ fontSize: 13, color: 'text.secondary' }}>
                          {`荷物 ${cargo.length}件・${weight.toLocaleString()} kg・まず ${hubCity(cargo[0].destinationHub)} へ`}
                        </Typography>
                        {cautions.length > 0 && (
                          <Box
                            component='ul'
                            aria-label='積荷の注意'
                            sx={{
                              listStyle: 'none',
                              m: 0,
                              mt: 1.5,
                              p: 0,
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: 1.5,
                            }}>
                            {cautions.map((c) => {
                              const CautionIcon = CAUTION_ICON[c]
                              return (
                                <li key={c}>
                                  <StatusBadge
                                    label={c}
                                    tone='warning'
                                    icon={<CautionIcon />}
                                  />
                                </li>
                              )
                            })}
                          </Box>
                        )}
                      </Box>
                      <StatusBadge
                        label={
                          cleared
                            ? '点検済み'
                            : `${done}/${DEPARTURE_CHECKS.length}`
                        }
                        tone={cleared ? 'success' : 'neutral'}
                      />
                      <Button
                        variant='ghost'
                        size='sm'
                        onClick={() => toggleVehicle(driver.id)}
                        aria-label={
                          cleared
                            ? `${driver.name} の点検をすべて外す`
                            : `${driver.name} の点検をすべて済みにする`
                        }>
                        {cleared ? 'すべて外す' : 'すべて済みにする'}
                      </Button>
                    </Box>
                    {DEPARTURE_CHECKS.map((item) => {
                      const checkedItem = checked.has(
                        checkKey(driver.id, item.id)
                      )
                      const ItemIcon = DEPARTURE_CHECK_ICON[item.id]
                      return (
                        <Box
                          key={item.id}
                          onClick={() => toggleCheck(driver.id, item.id)}
                          role='checkbox'
                          aria-checked={checkedItem}
                          aria-label={`${driver.name}: ${item.label}`}
                          tabIndex={0}
                          onKeyDown={(e: React.KeyboardEvent) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              // Space でページが送られるのを止める
                              e.preventDefault()
                              toggleCheck(driver.id, item.id)
                            }
                          }}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 3,
                            px: 5,
                            py: 2.5,
                            minHeight: 44,
                            cursor: 'pointer',
                            transition: motionOf(['background-color'], 'short'),
                            '&:hover': { bgcolor: 'action.hover' },
                            '&:focus-visible': {
                              outline: '2px solid',
                              outlineColor: 'primary.main',
                              outlineOffset: -2,
                            },
                          }}>
                          {checkedItem ? (
                            <CheckCircleIcon
                              aria-hidden='true'
                              sx={{
                                fontSize: 22,
                                color: 'success.textContrast',
                              }}
                            />
                          ) : (
                            <RadioButtonUncheckedIcon
                              aria-hidden='true'
                              sx={{ fontSize: 22, color: 'text.secondary' }}
                            />
                          )}
                          <ItemIcon
                            aria-hidden='true'
                            sx={{
                              fontSize: ICON_SIZE.control,
                              color: 'text.secondary',
                              flexShrink: 0,
                            }}
                          />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              sx={{
                                fontSize: 14,
                                color: checkedItem
                                  ? 'text.secondary'
                                  : 'text.primary',
                              }}>
                              {item.label}
                            </Typography>
                            <Typography
                              sx={{ fontSize: 12, color: 'text.secondary' }}>
                              {item.note}
                            </Typography>
                          </Box>
                          {checkedItem && (
                            <Typography
                              sx={{
                                ml: 'auto',
                                fontSize: 12,
                                color: 'text.secondary',
                                flexShrink: 0,
                              }}>
                              確認済み
                            </Typography>
                          )}
                        </Box>
                      )
                    })}
                  </Box>
                )
              })}
            </Panel>
          )}
        </Box>
      </Box>

      {/* ── 固定の操作バー。スクロール位置に関わらず次の一手を出す ── */}
      <Box
        sx={{
          flexShrink: 0,
          borderTop: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}>
        <Box
          sx={{
            maxWidth: 1120,
            mx: 'auto',
            px: { xs: 4, md: 8 },
            py: 3,
            display: 'flex',
            alignItems: 'center',
            gap: 3,
          }}>
          <Button
            variant='outline'
            onClick={() => setActiveStep((prev) => Math.max(prev - 1, 0))}
            disabled={activeStep === 0}>
            戻る
          </Button>
          <Typography
            aria-live='polite'
            sx={{
              flex: 1,
              minWidth: 0,
              textAlign: 'right',
              fontSize: 13,
              color: 'text.secondary',
            }}>
            {isLastStep
              ? departing.length === 0
                ? '走らせる車両がありません'
                : allChecked
                  ? `${departing.length}台の準備が整いました`
                  : `点検があと ${notCleared.length}台残っています（${notCleared
                      .map((d) => d.driver.name)
                      .join('、')}）`
              : `ステップ ${activeStep + 1} / ${STEP_LABELS.length}`}
          </Typography>
          {isLastStep ? (
            <Button onClick={handleStart} disabled={!allChecked}>
              配送を開始
            </Button>
          ) : (
            <Button
              onClick={() =>
                setActiveStep((prev) =>
                  Math.min(prev + 1, STEP_LABELS.length - 1)
                )
              }
              disabled={!canGoNext}>
              次へ
            </Button>
          )}
        </Box>
      </Box>

      {/* 新規配送追加ダイアログ */}
      <FormDialog
        open={addDialogOpen}
        title='新規配送を追加'
        description='配送する荷物の情報を入力してください'
        onSubmit={handleAddShipment}
        onCancel={() => setAddDialogOpen(false)}
        submitText='追加する'
        maxWidth='sm'
        submitDisabled={!canSubmitShipment}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, mt: 1 }}>
          <CustomTextField
            label='内容物'
            placeholder='例: 電子部品 型番ABC-1234 500個'
            fullWidth
            required
            value={newShipment.contents}
            onChange={(e) =>
              setNewShipment((p) => ({ ...p, contents: e.target.value }))
            }
          />
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            <CustomTextField
              label='送り主（会社名）'
              placeholder='例: 田中電機株式会社'
              value={newShipment.senderCompany}
              onChange={(e) =>
                setNewShipment((p) => ({ ...p, senderCompany: e.target.value }))
              }
            />
            <CustomTextField
              label='届け先（会社名）'
              placeholder='例: 鈴木自動車部品'
              value={newShipment.receiverCompany}
              onChange={(e) =>
                setNewShipment((p) => ({
                  ...p,
                  receiverCompany: e.target.value,
                }))
              }
            />
          </Box>
          <CustomTextField
            label='届け先の電話番号'
            placeholder='例: 052-3456-7890'
            helperText='受け取る方が追跡ページで受け取り方法を変えるときの確認（下4桁）に使います'
            fullWidth
            value={newShipment.receiverPhone}
            onChange={(e) =>
              setNewShipment((p) => ({ ...p, receiverPhone: e.target.value }))
            }
            inputProps={{ inputMode: 'tel', autoComplete: 'off' }}
          />
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            <CustomSelect
              label='出発拠点'
              required
              value={newShipment.originHub}
              options={HUB_OPTIONS}
              onChange={(_, value) =>
                setNewShipment((p) => ({ ...p, originHub: String(value) }))
              }
            />
            <CustomSelect
              label='到着拠点'
              required
              error={sameHub}
              helperText={
                sameHub ? '出発拠点と別の拠点を選んでください' : undefined
              }
              value={newShipment.destinationHub}
              options={HUB_OPTIONS}
              onChange={(_, value) =>
                setNewShipment((p) => ({ ...p, destinationHub: String(value) }))
              }
            />
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            <CustomTextField
              label='重量 (kg)'
              required
              type='number'
              placeholder='例: 500'
              value={newShipment.weight}
              // フォーカス中のホイールで値が勝手に変わるのを止める
              onWheel={(e) => (e.target as HTMLElement).blur()}
              onChange={(e) =>
                setNewShipment((p) => ({ ...p, weight: e.target.value }))
              }
            />
            <CustomSelect
              label='優先度'
              value={newShipment.priority}
              options={PRIORITY_OPTIONS}
              onChange={(_, value) =>
                setNewShipment((p) => ({
                  ...p,
                  priority: value as 'standard' | 'express' | 'same_day',
                }))
              }
            />
          </Box>
          <CustomTextField
            label='特記事項'
            placeholder='例: 冷蔵必須、天地無用、時間指定あり'
            multiline
            rows={2}
            fullWidth
            value={newShipment.specialInstructions}
            onChange={(e) =>
              setNewShipment((p) => ({
                ...p,
                specialInstructions: e.target.value,
              }))
            }
          />
        </Box>
      </FormDialog>
    </Box>
  )
}

// ── 積み付け計画 ──────────────────────────────────

const LOAD_PLAN_NOTE =
  '荷台の内寸は車格からの推定値、荷物の寸法は伝票の値です。重い順に奥から詰めた見積もりで、実際の積み方は現場で決めてください。動かした位置はこの画面の中だけに残ります'

/** 車両ごとに動かした位置。計画の上書きで、台帳には書き戻さない */
type LoadOverrides = Record<string, Record<string, ContainerPosition>>

/**
 * 出発する車両の積み付けを、伝票の寸法と車格から見積もって見せる。
 * 出発前の車両は荷物を動かして積み方を試せる（結果は state にだけ持つ）
 */
const LoadPlanPanel = ({
  departing,
  shipments,
}: {
  departing: Departure[]
  shipments: Shipment[]
}) => {
  const [driverId, setDriverId] = useState<string | null>(null)
  const [overrides, setOverrides] = useState<LoadOverrides>({})

  // 選んだ車両が出発しなくなったら、先頭の車両に戻す
  const current =
    departing.find((d) => d.driver.id === driverId) ?? departing[0] ?? null
  const driver = current?.driver ?? null
  const bay = driver ? vehicleBayOf(driver.vehicle) : null

  const plan = useMemo(() => {
    if (!current || !bay) return null
    return planLoad(
      current.shipments.map((s) => ({
        id: s.id,
        label: s.trackingNo,
        dimensions: s.dimensions,
        weight: s.weight,
      })),
      {
        bay,
        maxLoadWeight: current.driver.maxLoadWeight,
        // 配車表の「積載」と同じ値で積載率を出す
        loadWeight: driverLoad(current.driver, shipments, SHIPMENTS),
      }
    )
  }, [current, bay, shipments])

  if (!current || !driver) {
    return (
      <Panel title='積み付け計画' sx={{ mt: 6 }}>
        <Typography
          sx={{ px: 5, pb: 4, fontSize: 14, color: 'text.secondary' }}>
          荷物を持つ車両がありません。荷物を割り当てると、車両ごとの積み付けを見積もります
        </Typography>
      </Panel>
    )
  }

  const moved = overrides[driver.id] ?? {}
  const items = (plan?.placed ?? []).map((item) =>
    moved[item.id] ? { ...item, position: moved[item.id] } : item
  )
  // 走り出した車両の荷台は動かせない
  const editable = dutyStatus(driver, shipments) !== 'on_route'
  const driverOptions = departing.map((d) => ({
    value: d.driver.id,
    label: `${d.driver.name}（${d.driver.vehicle}・${d.shipments.length}件）`,
  }))

  return (
    <Panel
      title='積み付け計画'
      meta={
        plan ? `重さ ${plan.weightRate}%・容積 ${plan.volumeRate}%` : undefined
      }
      description='出発する車両ごとに、荷台へどう積むかを見積もります'
      action={
        Object.keys(moved).length > 0 ? (
          <Button
            variant='ghost'
            size='sm'
            onClick={() =>
              setOverrides((prev) =>
                Object.fromEntries(
                  Object.entries(prev).filter(([id]) => id !== driver.id)
                )
              )
            }>
            見積もりに戻す
          </Button>
        ) : undefined
      }
      sx={{ mt: 6 }}>
      <Box
        sx={{
          px: 5,
          pb: 5,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}>
        <Box sx={{ maxWidth: 360 }}>
          <CustomSelect
            label='車両'
            value={driver.id}
            options={driverOptions}
            onChange={(_, value) => setDriverId(String(value))}
          />
        </Box>
        {plan && bay ? (
          <ContainerView3D
            key={driver.id}
            title={`${driver.name}の荷台（${driver.vehicle}）`}
            titleComponent='h3'
            bay={bay}
            items={items}
            editable={editable}
            onMove={(id, position) =>
              setOverrides((prev) => ({
                ...prev,
                [driver.id]: { ...prev[driver.id], [id]: position },
              }))
            }
            viewId='sky-kaze-load-plan'
            estimateNote={LOAD_PLAN_NOTE}
          />
        ) : (
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            {driver.vehicle} の荷台の寸法が分からないため、見積もれません
          </Typography>
        )}
        {plan && plan.unplaced.length > 0 && (
          <Box role='group' aria-label='載せきれない荷物'>
            <Typography
              component='h4'
              sx={{ fontSize: 14, fontWeight: 700, mb: 2 }}>
              載せきれない荷物 {plan.unplaced.length}件
            </Typography>
            <Box
              component='ul'
              sx={{
                listStyle: 'none',
                m: 0,
                p: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}>
              {plan.unplaced.map((u) => (
                <Box
                  component='li'
                  key={u.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 2,
                    fontSize: 14,
                  }}>
                  <StatusBadge
                    label={UNPLACED_REASON_LABELS[u.reason]}
                    tone='warning'
                    icon={<WarningAmberIcon />}
                  />
                  <span>{u.label}</span>
                  <Box component='span' sx={{ color: 'text.secondary' }}>
                    {u.weight.toLocaleString()} kg
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    </Panel>
  )
}
