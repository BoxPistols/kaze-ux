/**
 * お荷物の追跡 — 受け取る人が開くページ
 *
 * 運行管理の画面とは読み手が違う。答えるのは「いつ届くか」「いまどこか」
 * の 2 つだけで、担当ドライバー・料金・社内の状態名は出さない。
 * 伝票の番号を知っていれば誰でも開けるページなので、住所も市区までにする
 */
import BlockIcon from '@mui/icons-material/Block'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonChecked'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import ScheduleIcon from '@mui/icons-material/Schedule'
import SearchOffIcon from '@mui/icons-material/SearchOff'
import UndoIcon from '@mui/icons-material/Undo'
import { Box, Typography } from '@mui/material'
import { useEffect, useState, type FormEvent } from 'react'

import { CustomTextField } from '@/components/Form/CustomTextField'
import { Button } from '@/components/ui/Button'
import { ICON_SIZE } from '@/components/ui/icon'
import { STATUS_TONE_SX, type StatusTone } from '@/components/ui/status-badge'
import { motionOf, sceneEnterSx } from '@/themes/motion'

import { IDENTIFIER_SX } from './dataTableSx'
import { JourneyScene } from './JourneyScene'
import { Panel } from './Panel'

import type { SvgIconComponent } from '@mui/icons-material'
import type { HandoverMethod, Shipment } from '~/data/logistics'

import { liveProgressOf, useLiveProgress } from '~/data/liveProgress'
import { useShipments } from '~/data/shipmentStore'
import { useSimulation } from '~/data/simulation'
import { HANDOVER_ICON } from '~/utils/iconMeta'
import {
  formatDayTime,
  hubCity,
  localDay,
  routeStage,
  type ShipmentMilestone,
} from '~/utils/shipment'
import { PRIORITY_META } from '~/utils/statusMeta'
import {
  HANDOVER_CHOICES,
  canChooseHandover,
  consigneeMilestones,
  findByTrackingNo,
  trackingHash,
  trackingHeadline,
  trackingProgress,
} from '~/utils/tracking'

const HEADLINE_ICON: Record<StatusTone, SvgIconComponent> = {
  success: CheckCircleIcon,
  info: LocalShippingIcon,
  warning: ErrorOutlineIcon,
  error: ErrorOutlineIcon,
  neutral: ScheduleIcon,
}

const HANDOVER_LEGEND =
  'お届けの前なら、いつでも選び直せます。選んだ内容はドライバーに伝わります。'
const HANDOVER_SAVED = '受け取り方法をドライバーに伝えました。'
const HANDOVER_DEFAULT = '選ばない場合は、対面でお渡しします。'

const DISCLAIMER =
  'お届けの日時は交通や天候で前後することがあります。お急ぎのときは、追跡番号を添えて発送元へお問い合わせください。'

/** 試しに開ける番号をいくつ並べるか */
const SAMPLE_COUNT = 3

export interface TrackingViewProps {
  /** 開いている追跡番号。空なら検索だけの入口 */
  trackingNo: string
}

export const TrackingView = ({ trackingNo }: TrackingViewProps) => {
  const shipments = useShipments((s) => s.shipments)
  const [query, setQuery] = useState(trackingNo)
  // 戻る・進むで番号が変わったら、入力欄も合わせる
  useEffect(() => setQuery(trackingNo), [trackingNo])

  const shipment = trackingNo
    ? findByTrackingNo(shipments, trackingNo)
    : undefined

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const next = query.trim()
    if (next) window.location.hash = trackingHash(next)
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'background.default',
      }}>
      <Box
        component='header'
        sx={{
          height: 56,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          px: { xs: 4, sm: 6 },
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}>
        <LocalShippingIcon
          aria-hidden='true'
          sx={{ fontSize: ICON_SIZE.control, color: 'primary.main' }}
        />
        <Typography sx={{ fontSize: 15, fontWeight: 700 }}>
          KazeLogistics
        </Typography>
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
          お荷物の追跡
        </Typography>
      </Box>

      <Box
        component='main'
        sx={{
          width: '100%',
          maxWidth: 720,
          mx: 'auto',
          px: { xs: 4, sm: 6 },
          py: { xs: 5, sm: 8 },
          display: 'flex',
          flexDirection: 'column',
          gap: { xs: 4, sm: 5 },
        }}>
        <Box
          component='form'
          role='search'
          onSubmit={handleSubmit}
          sx={{ display: 'flex', alignItems: 'flex-end', gap: 2 }}>
          <CustomTextField
            label='追跡番号'
            placeholder='例: KL-20260318-0001'
            fullWidth
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            inputProps={{ autoCapitalize: 'characters', spellCheck: false }}
          />
          <Button type='submit' disabled={!query.trim()}>
            調べる
          </Button>
        </Box>

        {shipment ? (
          // 番号が変わるたびに現れ直す（別の荷物だと分かる）
          <TrackingResult key={shipment.id} shipment={shipment} />
        ) : trackingNo ? (
          <NotFound trackingNo={trackingNo} />
        ) : (
          <Entrance samples={shipments.slice(0, SAMPLE_COUNT)} />
        )}
      </Box>
    </Box>
  )
}

// ── 見つかった荷物 ────────────────────────────────

/**
 * この荷物の走行の進み具合（0〜1）。車に載っていなければ null。
 * 運行管理のタブが動いていればその値、無ければこのタブの
 * 止まったままの値（運行管理の地図の最初の位置と同じ）を使う
 */
const useShipmentLiveProgress = (shipmentId: string): number | null => {
  const remote = useLiveProgress((s) => s.remote?.[shipmentId]?.progress)
  const remoteKnown = useLiveProgress((s) => s.remote !== null)
  const positions = useSimulation((s) => s.positions)
  if (remoteKnown) return remote ?? null
  return liveProgressOf(positions)[shipmentId]?.progress ?? null
}

const TrackingResult = ({ shipment }: { shipment: Shipment }) => {
  const headline = trackingHeadline(shipment, localDay(new Date()))
  // 届かずに終わった荷物は、運行管理の画面と同じ絵（戻る矢印・取消）で示す
  const unfulfilled =
    shipment.status === 'returned'
      ? UndoIcon
      : shipment.status === 'cancelled'
        ? BlockIcon
        : null
  const HeadlineIcon = unfulfilled ?? HEADLINE_ICON[headline.tone]
  const origin = hubCity(shipment.originHub)
  const destination = hubCity(shipment.destinationHub)
  const milestones = consigneeMilestones(shipment)
  const liveProgress = useShipmentLiveProgress(shipment.id)

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: { xs: 4, sm: 5 },
        ...sceneEnterSx,
      }}>
      {/* いちばん知りたいこと: いつ届くか */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 3 }}>
        <Box
          aria-hidden='true'
          sx={{
            width: 44,
            height: 44,
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
            borderRadius: '50%',
            ...STATUS_TONE_SX[headline.tone],
          }}>
          <HeadlineIcon sx={{ fontSize: ICON_SIZE.feature }} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            component='h1'
            sx={{
              fontSize: { xs: '1.5rem', sm: '1.75rem' },
              fontWeight: 700,
              lineHeight: 1.35,
            }}>
            {headline.title}
          </Typography>
          {headline.detail && (
            <Typography sx={{ fontSize: 14, color: 'text.secondary', mt: 1 }}>
              {headline.detail}
            </Typography>
          )}
        </Box>
      </Box>

      <JourneyScene
        origin={origin}
        destination={destination}
        progress={trackingProgress(shipment, liveProgress)}
        stage={routeStage(shipment)}
        label={`${origin}から${destination}までの道のり。${headline.title}`}
      />

      <Panel title='これまでの動き'>
        <Box
          component='ol'
          sx={{ listStyle: 'none', m: 0, px: 5, pb: 4, pt: 0 }}>
          {milestones.map((step, i) => (
            <MilestoneRow
              key={step.label}
              step={step}
              last={i === milestones.length - 1}
              EndIcon={
                i === milestones.length - 1
                  ? (unfulfilled ?? undefined)
                  : undefined
              }
            />
          ))}
        </Box>
      </Panel>

      {canChooseHandover(shipment) && <HandoverChoice shipment={shipment} />}

      <Panel title='お荷物について'>
        <Box
          component='dl'
          sx={{
            m: 0,
            px: 5,
            pb: 4,
            display: 'grid',
            gridTemplateColumns: 'max-content minmax(0, 1fr)',
            columnGap: 5,
            rowGap: 2,
            fontSize: 14,
            '& dt': { color: 'text.secondary' },
            '& dd': { m: 0, overflowWrap: 'anywhere' },
          }}>
          <dt>追跡番号</dt>
          <Box component='dd' sx={IDENTIFIER_SX}>
            {shipment.trackingNo}
          </Box>
          <dt>品名</dt>
          <dd>{shipment.contents}</dd>
          <dt>発送元</dt>
          <dd>
            {shipment.sender.company}（{origin}）
          </dd>
          <dt>お届け先</dt>
          <dd>
            {shipment.receiver.company}（{destination}）
          </dd>
          <dt>便</dt>
          <dd>{PRIORITY_META[shipment.priority].label}</dd>
        </Box>
      </Panel>

      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
        {DISCLAIMER}
      </Typography>
    </Box>
  )
}

/**
 * 受け取り方法を選ぶ。選んだ内容はその場で台帳に入り、
 * 運行管理の画面（別のタブ）にも伝わる。
 *
 * 見た目はカードだが、中身は本物のラジオボタン。矢印キーで選べて、
 * 読み上げでも「3 つのうち 1 つを選ぶ」と伝わる
 */
const HandoverChoice = ({ shipment }: { shipment: Shipment }) => {
  const requestHandover = useShipments((s) => s.requestHandover)
  const selected: HandoverMethod = shipment.handoverRequest ?? 'in_person'
  const groupName = `handover-${shipment.id}`

  return (
    <Panel title='受け取り方法'>
      <Box
        component='fieldset'
        sx={{ m: 0, px: 5, pb: 4, border: 0, minWidth: 0 }}>
        <Box
          component='legend'
          sx={{ p: 0, mb: 3, fontSize: 14, color: 'text.secondary' }}>
          {HANDOVER_LEGEND}
        </Box>
        <Box
          sx={{
            // 横に 3 つ並べると 1 枚が狭く、説明文が数文字ごとに折り返す。
            // どの幅でも縦に並べる
            display: 'grid',
            gap: 2,
          }}>
          {HANDOVER_CHOICES.map((choice) => {
            const Icon = HANDOVER_ICON[choice.method]
            const checked = choice.method === selected
            return (
              <Box
                component='label'
                key={choice.method}
                sx={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 2.5,
                  p: 3,
                  borderRadius: 2,
                  border: 1,
                  borderColor: checked ? 'primary.main' : 'divider',
                  // 選んだ印は枠の色だけに頼らない。内側の線で太くし、
                  // 下でチェックの絵も出す
                  boxShadow: (theme) =>
                    checked
                      ? `inset 0 0 0 1px ${theme.palette.primary.main}`
                      : 'none',
                  cursor: 'pointer',
                  transition: motionOf(
                    ['border-color', 'box-shadow'],
                    'micro',
                    'standard'
                  ),
                  '&:hover': { borderColor: 'primary.main' },
                  '&:has(input:focus-visible)': {
                    outline: 2,
                    outlineColor: 'primary.main',
                    outlineOffset: 2,
                  },
                }}>
                <Box
                  component='input'
                  type='radio'
                  name={groupName}
                  value={choice.method}
                  checked={checked}
                  onChange={() => requestHandover(shipment.id, choice.method)}
                  sx={{
                    // 見えなくするが、キーボードと読み上げには残す
                    position: 'absolute',
                    opacity: 0,
                    width: 1,
                    height: 1,
                    m: 0,
                    inset: 0,
                    cursor: 'pointer',
                  }}
                />
                <Icon
                  aria-hidden='true'
                  sx={{
                    fontSize: ICON_SIZE.feature,
                    color: checked ? 'primary.main' : 'text.secondary',
                    flexShrink: 0,
                  }}
                />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                    {choice.label}
                  </Typography>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    {choice.detail}
                  </Typography>
                </Box>
                {checked ? (
                  <RadioButtonCheckedIcon
                    aria-hidden='true'
                    sx={{
                      fontSize: ICON_SIZE.control,
                      color: 'primary.main',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <RadioButtonUncheckedIcon
                    aria-hidden='true'
                    sx={{
                      fontSize: ICON_SIZE.control,
                      color: 'text.disabled',
                      flexShrink: 0,
                    }}
                  />
                )}
              </Box>
            )
          })}
        </Box>
        {/* 選び直した結果を、読み上げにも伝える */}
        <Typography
          role='status'
          sx={{ mt: 3, fontSize: 13, color: 'text.secondary' }}>
          {shipment.handoverRequest ? HANDOVER_SAVED : HANDOVER_DEFAULT}
        </Typography>
      </Box>
    </Panel>
  )
}

const MilestoneRow = ({
  step,
  last,
  EndIcon,
}: {
  step: ShipmentMilestone
  last: boolean
  /** 届かずに終わったときの印。済みのチェック（届いた印）の代わりに出す */
  EndIcon?: SvgIconComponent
}) => {
  const done = step.state === 'done'
  const current = step.state === 'current'
  return (
    <Box
      component='li'
      aria-current={current ? 'step' : undefined}
      sx={{ display: 'flex', gap: 3, minHeight: last ? 0 : 52 }}>
      {/* 印と、次の節目へつなぐ線 */}
      <Box
        aria-hidden='true'
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: ICON_SIZE.control,
          flexShrink: 0,
        }}>
        {EndIcon ? (
          <EndIcon
            sx={{ fontSize: ICON_SIZE.control, color: 'text.secondary' }}
          />
        ) : done ? (
          <CheckCircleIcon
            sx={{ fontSize: ICON_SIZE.control, color: 'success.textContrast' }}
          />
        ) : current ? (
          <RadioButtonCheckedIcon
            sx={{ fontSize: ICON_SIZE.control, color: 'primary.main' }}
          />
        ) : (
          <RadioButtonUncheckedIcon
            sx={{ fontSize: ICON_SIZE.control, color: 'text.disabled' }}
          />
        )}
        {!last && (
          <Box
            sx={{
              flex: 1,
              width: 2,
              my: 1,
              borderRadius: 1,
              bgcolor: done ? 'success.textContrast' : 'divider',
            }}
          />
        )}
      </Box>
      <Box sx={{ minWidth: 0, pb: last ? 0 : 3 }}>
        <Typography
          sx={{
            fontSize: 14,
            fontWeight: current ? 700 : 400,
            color: done || current ? 'text.primary' : 'text.secondary',
          }}>
          {step.label}
          {current && (
            <Box component='span' sx={{ color: 'text.secondary', ml: 2 }}>
              いまここ
            </Box>
          )}
        </Typography>
        {step.at && (
          <Typography
            sx={{
              fontSize: 13,
              color: 'text.secondary',
              fontVariantNumeric: 'tabular-nums',
            }}>
            {formatDayTime(step.at)}
            {step.planned ? ' の予定' : ''}
          </Typography>
        )}
      </Box>
    </Box>
  )
}

// ── 見つからない・入口 ────────────────────────────

const NotFound = ({ trackingNo }: { trackingNo: string }) => (
  <Box
    role='status'
    sx={{ display: 'flex', alignItems: 'flex-start', gap: 3, ...sceneEnterSx }}>
    <SearchOffIcon
      aria-hidden='true'
      sx={{ fontSize: ICON_SIZE.feature, color: 'text.secondary', mt: 0.5 }}
    />
    <Box sx={{ minWidth: 0 }}>
      <Typography component='h1' sx={{ fontSize: 18, fontWeight: 700 }}>
        この番号のお荷物は見つかりませんでした
      </Typography>
      <Typography
        sx={{
          fontSize: 14,
          color: 'text.secondary',
          mt: 1,
          overflowWrap: 'anywhere',
        }}>
        {`「${trackingNo}」をお調べしました。伝票の番号をもう一度お確かめください。発送から反映まで、少し時間がかかることがあります。`}
      </Typography>
    </Box>
  </Box>
)

const Entrance = ({ samples }: { samples: Shipment[] }) => (
  <Box sx={sceneEnterSx}>
    <Typography component='h1' sx={{ fontSize: 18, fontWeight: 700 }}>
      お荷物がいまどこにあるかを調べます
    </Typography>
    <Typography sx={{ fontSize: 14, color: 'text.secondary', mt: 1 }}>
      伝票やお知らせに書かれた、KL- から始まる番号を入れてください。
    </Typography>
    {samples.length > 0 && (
      <Box sx={{ mt: 5 }}>
        <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 2 }}>
          デモ用の番号
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          {samples.map((s) => (
            <Button
              key={s.id}
              variant='outline'
              size='sm'
              onClick={() => {
                window.location.hash = trackingHash(s.trackingNo)
              }}>
              {s.trackingNo}
            </Button>
          ))}
        </Box>
      </Box>
    )}
  </Box>
)
