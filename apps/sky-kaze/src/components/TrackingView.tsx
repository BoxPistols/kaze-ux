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
import { JourneyScene, type JourneyStage } from '@/components/spatial/journey'
import { Button } from '@/components/ui/Button'
import { ChoiceCardGroup } from '@/components/ui/choice-card'
import { ICON_SIZE } from '@/components/ui/icon'
import { STATUS_TONE_SX, type StatusTone } from '@/components/ui/status-badge'
import { sceneEnterSx } from '@/themes/motion'

import { IDENTIFIER_SX } from './dataTableSx'
import { Panel } from './Panel'

import type { SvgIconComponent } from '@mui/icons-material'
import type { HandoverMethod, Shipment } from '~/data/logistics'

import {
  LIVE_INTERVAL_MS,
  liveProgressOf,
  useLiveProgress,
} from '~/data/liveProgress'
import { useShipments } from '~/data/shipmentStore'
import { useSimulation } from '~/data/simulation'
import { HANDOVER_ICON } from '~/utils/iconMeta'
import {
  RECEIVER_CHECK_MAX_ATTEMPTS,
  hasReceiverPhone,
  isReceiverVerified,
  matchesReceiverPhone,
  phoneLast4,
  receiverAttemptsOf,
  recordReceiverMismatch,
  rememberReceiverVerified,
} from '~/utils/receiverCheck'
import {
  formatDayTime,
  hubCity,
  localDay,
  routeStage,
  type RouteStage,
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

/** 運行の段階を、DS の道のりの段階へ写す */
const JOURNEY_STAGE: Record<RouteStage, JourneyStage> = {
  pending: 'waiting',
  moving: 'moving',
  closed: 'arrived',
  returned: 'returned',
  cancelled: 'stopped',
}

const HANDOVER_OPTIONS = HANDOVER_CHOICES.map((choice) => {
  const Icon = HANDOVER_ICON[choice.method]
  return {
    value: choice.method,
    label: choice.label,
    description: choice.detail,
    icon: <Icon />,
  }
})

const HANDOVER_LEGEND =
  'お届けの前なら、いつでも選び直せます。選んだ内容はドライバーに伝わります。'
const HANDOVER_SAVED = '受け取り方法をドライバーに伝えました。'
const HANDOVER_DEFAULT = '選ばない場合は、対面でお渡しします。'

const RECEIVER_CHECK_LEAD =
  '受け取り方法を変えるには、お届け先の電話番号の下4桁を入力してください。ご本人以外による変更を防ぐためです。'
const RECEIVER_CHECK_LABEL = 'お届け先の電話番号（下4桁）'
const RECEIVER_CHECK_MISMATCH = '番号が一致しません。もう一度お確かめください。'
const RECEIVER_CHECK_LOCKED =
  '確認できませんでした。受け取り方法の変更は、追跡番号を添えて発送元へお問い合わせください。'
const RECEIVER_CHECK_UNAVAILABLE =
  'お届け先の電話番号が登録されていないため、この画面からは変更できません。追跡番号を添えて発送元へお問い合わせください。'
/** デモでは届け先の番号を知る手段が無いので、答えを添える（本番では出さない） */
const SHOWS_DEMO_ANSWER = true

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

      {/* 条件がそろう端末（tier medium 以上・画面内・idle）でだけ WebGL で描く。
          それ以外は DS の SVG の図のまま */}
      <JourneyScene
        carrier='truck'
        allowWebGL
        originLabel={origin}
        destinationLabel={destination}
        progress={trackingProgress(shipment, liveProgress)}
        stage={JOURNEY_STAGE[routeStage(shipment)]}
        stepMs={LIVE_INTERVAL_MS}
        ariaLabel={`${origin}から${destination}までの道のり。${headline.title}`}
        viewId='sky-kaze-tracking-journey'
        titleComponent='h2'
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
 * 運行管理の画面（別のタブ）にも伝わる
 */
const HandoverChoice = ({ shipment }: { shipment: Shipment }) => {
  const requestHandover = useShipments((s) => s.requestHandover)
  const [verified, setVerified] = useState(() =>
    isReceiverVerified(shipment.id)
  )

  if (!verified) {
    return (
      <Panel title='受け取り方法'>
        <ReceiverCheck
          shipment={shipment}
          onVerified={() => {
            rememberReceiverVerified(shipment.id)
            setVerified(true)
          }}
        />
      </Panel>
    )
  }

  return (
    <Panel title='受け取り方法'>
      <ChoiceCardGroup<HandoverMethod>
        legend={HANDOVER_LEGEND}
        name={`handover-${shipment.id}`}
        options={HANDOVER_OPTIONS}
        value={shipment.handoverRequest ?? 'in_person'}
        onChange={(method) => requestHandover(shipment.id, method)}
        status={shipment.handoverRequest ? HANDOVER_SAVED : HANDOVER_DEFAULT}
        sx={{ px: 5, pb: 4 }}
      />
    </Panel>
  )
}

/**
 * 受け取り方法を変える前の確認。いまの指定は見せるが、
 * 変えられるのは届け先の電話番号の下 4 桁を答えた人だけ
 */
const ReceiverCheck = ({
  shipment,
  onVerified,
}: {
  shipment: Shipment
  onVerified: () => void
}) => {
  const [value, setValue] = useState('')
  // 別の荷物を見て戻っても数え直さない（タブの中で持ち越す）
  const [attempts, setAttempts] = useState(() =>
    receiverAttemptsOf(shipment.id)
  )
  const [mismatch, setMismatch] = useState(false)
  const locked = attempts >= RECEIVER_CHECK_MAX_ATTEMPTS
  const current = HANDOVER_CHOICES.find(
    (c) => c.method === (shipment.handoverRequest ?? 'in_person')
  )

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (locked) return
    if (matchesReceiverPhone(shipment, value)) {
      onVerified()
      return
    }
    // 保存は副作用なので、state の更新関数の外で 1 回だけ行う
    const recorded = recordReceiverMismatch(shipment.id)
    setAttempts((n) => Math.max(n + 1, recorded))
    setMismatch(true)
  }

  return (
    <Box
      sx={{
        px: 5,
        pb: 4,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 3,
      }}>
      <Typography sx={{ fontSize: 14 }}>
        <Box component='span' sx={{ color: 'text.secondary' }}>
          現在の指定:{' '}
        </Box>
        <Box component='span' sx={{ fontWeight: 700 }}>
          {current?.label}
        </Box>
      </Typography>
      {!hasReceiverPhone(shipment) ? (
        // 照合する番号が無い荷物で入力欄を出すと、何を入れても通らない行き止まりになる
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          {RECEIVER_CHECK_UNAVAILABLE}
        </Typography>
      ) : locked ? (
        <Typography role='alert' sx={{ fontSize: 14 }}>
          {RECEIVER_CHECK_LOCKED}
        </Typography>
      ) : (
        <>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            {RECEIVER_CHECK_LEAD}
          </Typography>
          <Box
            component='form'
            onSubmit={handleSubmit}
            sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
            <CustomTextField
              label={RECEIVER_CHECK_LABEL}
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
                setMismatch(false)
              }}
              error={mismatch}
              helperText={mismatch ? RECEIVER_CHECK_MISMATCH : undefined}
              // 文字数では縛らない（「78-90」のような区切り入りも受け付け、数字 4 桁かは照合側で見る）
              inputProps={{
                inputMode: 'numeric',
                autoComplete: 'off',
              }}
              sx={{ flex: 1, minWidth: 0, maxWidth: 240 }}
            />
            {/* ラベルの高さぶん下げて、入力欄と下端を揃える */}
            <Box sx={{ mt: '28px' }}>
              <Button type='submit' disabled={!value.trim()}>
                確認する
              </Button>
            </Box>
          </Box>
          {SHOWS_DEMO_ANSWER && (
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              デモのため答えを表示しています:{' '}
              {phoneLast4(shipment.receiver.phone)}
            </Typography>
          )}
        </>
      )}
    </Box>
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
