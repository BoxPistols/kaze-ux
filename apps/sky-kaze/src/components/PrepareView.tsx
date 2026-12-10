/**
 * 出荷準備フェーズ — 荷物確認 → 出発前点検 → ドライバー確認 → 配送開始
 *
 * 「次に何をすれば出発できるか」を画面下の固定バーが常に答える
 */
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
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
import { useState } from 'react'
import { toast } from 'sonner'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { Button } from '@/components/ui/Button'
import { FormDialog } from '@/components/ui/dialog'
import { StatCard } from '@/components/ui/stat-card'
import { PageHeader } from '@/components/ui/text/pageHeader'
import { motionOf } from '@/themes/motion'

import { DATA_TABLE_SX } from './dataTableSx'
import { Panel } from './Panel'
import { ShipmentTable } from './ShipmentTable'
import { StatusBadge } from './StatusBadge'

import { SHIPMENTS, DRIVERS, HUBS } from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import { useSimulation } from '~/data/simulation'
import {
  drivingHoursLevel,
  loadRate,
  urgentPendingShipments,
} from '~/utils/dispatch'
import {
  driverLoad,
  shipmentStage,
  unassignedShipments,
} from '~/utils/shipment'
import { ROSTER_STATUS_META } from '~/utils/statusMeta'

interface CheckItem {
  id: string
  label: string
  category: string
}

const CHECKLIST: CheckItem[] = [
  { id: 'c1', label: '全荷物のバーコードスキャン完了', category: '荷物' },
  { id: 'c2', label: '冷蔵・冷凍品の温度確認', category: '荷物' },
  { id: 'c3', label: '割れ物注意ラベル貼付', category: '荷物' },
  { id: 'c4', label: '送り状・納品書の印刷', category: '伝票' },
  { id: 'c5', label: '配送ルート表の確認', category: '伝票' },
  { id: 'c6', label: '車両燃料チェック', category: '車両' },
  { id: 'c7', label: 'タイヤ・ブレーキ点検', category: '車両' },
  { id: 'c8', label: 'ドライバーのアルコール検査', category: '車両' },
]

const STEP_LABELS = ['荷物確認', '出発前点検', 'ドライバー確認']

/** 各ステップで担当が確かめること。区画見出しの横に置く */
const STEP_INSTRUCTIONS = [
  '納期の近い順に並びます。追跡番号から詳細を開き、担当を割り当てます',
  `全${CHECKLIST.length}項目を確認すると配送を開始できます`,
  '出発できるドライバーと積載の余裕を確認します',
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

  const toggleCheck = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allChecked = checked.size === CHECKLIST.length
  const remainingChecks = CHECKLIST.length - checked.size

  const toggleAllChecks = () => {
    setChecked(allChecked ? new Set() : new Set(CHECKLIST.map((c) => c.id)))
  }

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
  const availableDrivers = DRIVERS.filter((d) => d.status === 'available')
  const categories = [...new Set(CHECKLIST.map((c) => c.category))]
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
        <Box sx={{ maxWidth: 1120, mx: 'auto', px: { xs: 4, md: 8 }, py: 8 }}>
          <PageHeader
            title='出荷準備'
            subtitle='荷物・出発前点検・ドライバーを確認してから配送を開始します'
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
                value={`${pendingShipments.length}件`}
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
                value={`${activeShipments.length}件`}
                caption={`全 ${shipments.length}件中`}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label='待機ドライバー'
                value={`${availableDrivers.length}名`}
                caption={`全 ${DRIVERS.length}名中`}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label='出発前点検'
                value={`${checked.size}/${CHECKLIST.length}`}
                caption={
                  allChecked ? 'すべて確認済み' : `残り ${remainingChecks}項目`
                }
                progress={{ value: checked.size, max: CHECKLIST.length }}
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

          {/* ── Step 2: 出発前点検 ── */}
          {activeStep === 1 && (
            <Panel
              title='出発前チェックリスト'
              meta={`${checked.size}/${CHECKLIST.length}`}
              description={STEP_INSTRUCTIONS[1]}
              action={
                <Button variant='ghost' size='sm' onClick={toggleAllChecks}>
                  {allChecked ? 'すべて外す' : 'すべて確認済みにする'}
                </Button>
              }
              flush>
              {categories.map((cat) => {
                const items = CHECKLIST.filter((c) => c.category === cat)
                const doneCount = items.filter((c) => checked.has(c.id)).length
                return (
                  <Box
                    key={cat}
                    role='group'
                    aria-label={cat}
                    sx={{ borderTop: 1, borderColor: 'divider' }}>
                    <Typography
                      sx={{
                        px: 5,
                        pt: 3,
                        pb: 1,
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'text.secondary',
                      }}>
                      {cat}（{doneCount}/{items.length}）
                    </Typography>
                    {items.map((item) => {
                      const done = checked.has(item.id)
                      return (
                        <Box
                          key={item.id}
                          onClick={() => toggleCheck(item.id)}
                          role='checkbox'
                          aria-checked={done}
                          tabIndex={0}
                          onKeyDown={(e: React.KeyboardEvent) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              // Space でページが送られるのを止める
                              e.preventDefault()
                              toggleCheck(item.id)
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
                          {done ? (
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
                          <Typography
                            sx={{
                              fontSize: 14,
                              color: done ? 'text.secondary' : 'text.primary',
                            }}>
                            {item.label}
                          </Typography>
                          {done && (
                            <Typography
                              sx={{
                                ml: 'auto',
                                fontSize: 12,
                                color: 'text.secondary',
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

          {/* ── Step 3: ドライバー確認 ── */}
          {activeStep === 2 && (
            <Panel
              title='ドライバー'
              meta={`出発可 ${availableDrivers.length}名`}
              description={STEP_INSTRUCTIONS[2]}
              flush>
              <Box sx={{ overflowX: 'auto' }}>
                <Box component='table' sx={{ ...DATA_TABLE_SX, minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th scope='col'>ドライバー</th>
                      <th scope='col'>車両</th>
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
                      return (
                        <tr key={d.id}>
                          <td>
                            <Box component='span' sx={{ fontWeight: 700 }}>
                              {d.name}
                            </Box>
                            <span className='sub'>{d.phone}</span>
                          </td>
                          <td>
                            {d.vehicle}
                            <span className='sub'>{d.licensePlate}</span>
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
                            <StatusBadge {...ROSTER_STATUS_META[d.status]} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </Box>
              </Box>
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
              ? allChecked
                ? '準備が整いました'
                : `出発前点検があと ${remainingChecks}項目残っています`
              : `ステップ ${activeStep + 1} / ${STEP_LABELS.length}`}
          </Typography>
          {isLastStep && !allChecked && (
            <Button variant='outline' onClick={() => setActiveStep(1)}>
              点検に戻る
            </Button>
          )}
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
