/**
 * 荷受人向けの追跡ページのための計算。
 *
 * 運行管理の画面は「誰が運ぶか・間に合うか」を答えるが、受け取る人が
 * 知りたいのは「いつ届くか・いまどこか」だけ。社内の言葉（仕分け中、
 * 拠点到着）を受け取る人の言葉に言い換え、担当者名や料金は出さない
 */
import type { StatusTone } from '@/components/ui/status-badge'

import {
  DELAY_REASON_LABELS,
  type HandoverMethod,
  type Shipment,
  type ShipmentStatus,
} from '~/data/logistics'
import {
  deliveryRisk,
  formatDay,
  formatDayTime,
  hubCity,
  shipmentMilestones,
  type ShipmentMilestone,
} from '~/utils/shipment'

// ── 追跡ページの場所 ──────────────────────────────

const TRACK_HASH_PREFIX = '#/track'

/** 追跡ページの場所。番号を渡さなければ検索だけの入口 */
export const trackingHash = (trackingNo?: string): string =>
  trackingNo
    ? `${TRACK_HASH_PREFIX}/${encodeURIComponent(trackingNo)}`
    : TRACK_HASH_PREFIX

/**
 * hash から追跡番号を読む。
 * 追跡ページでなければ null、番号なしの入口なら空文字
 */
export const parseTrackingHash = (hash: string): string | null => {
  if (hash !== TRACK_HASH_PREFIX && !hash.startsWith(`${TRACK_HASH_PREFIX}/`))
    return null
  const raw = hash.slice(TRACK_HASH_PREFIX.length + 1)
  try {
    return decodeURIComponent(raw).trim()
  } catch {
    // 壊れた % 表記。番号なしの入口として開く
    return ''
  }
}

/** 入力のゆれ（空白・ハイフン・小文字・全角）を吸収した照合用の形 */
const normalizeTrackingNo = (input: string): string =>
  input
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[\s\-‐－ー]/g, '')

/** 追跡番号で荷物を探す。伝票の表記どおりでなくても見つける */
export const findByTrackingNo = (
  shipments: Shipment[],
  input: string
): Shipment | undefined => {
  const key = normalizeTrackingNo(input)
  if (!key) return undefined
  return shipments.find((s) => normalizeTrackingNo(s.trackingNo) === key)
}

// ── 道のり ────────────────────────────────────────

/** 発地を 0、届け先を 1 とした道のり上の位置 */
const PROGRESS_OF_STATUS: Record<ShipmentStatus, number> = {
  awaiting_pickup: 0,
  picked_up: 0.14,
  sorting: 0.26,
  in_transit: 0.52,
  at_hub: 0.72,
  out_for_delivery: 0.84,
  delivered: 1,
  // 届かずに終わった荷物は発地側に置く（届いたように見せない）
  returned: 0,
  cancelled: 0,
}

/** 走っている間に車が動く範囲。発地と届け先の印に重ならない所で止める */
const LIVE_RANGE = { from: 0.18, to: 0.86 }

/**
 * 図の上での進み具合（0〜1）。
 * 輸送中で、走行の進み具合（0〜1）が分かるときはそれに合わせて動かす。
 * 分からないときは、状態ごとの決まった位置に置く
 */
export const trackingProgress = (
  s: Pick<Shipment, 'status'>,
  liveProgress?: number | null
): number => {
  const live =
    (s.status === 'in_transit' || s.status === 'out_for_delivery') &&
    typeof liveProgress === 'number' &&
    Number.isFinite(liveProgress)
  if (!live) return PROGRESS_OF_STATUS[s.status]
  const t = Math.min(1, Math.max(0, liveProgress))
  return LIVE_RANGE.from + (LIVE_RANGE.to - LIVE_RANGE.from) * t
}

// ── 見出し ────────────────────────────────────────

export interface TrackingHeadline {
  /** いちばん大きく出す 1 文。「いつ届くか」に答える */
  title: string
  /** 補足。いまどこにあるか、遅れているならその理由 */
  detail: string
  tone: StatusTone
}

/** 「いまどこか」を受け取る人の言葉で */
const whereabouts = (s: Shipment): string => {
  const origin = hubCity(s.originHub)
  const destination = hubCity(s.destinationHub)
  switch (s.status) {
    case 'awaiting_pickup':
      return `${origin}で発送の準備をしています`
    case 'picked_up':
    case 'sorting':
      return `${origin}でお預かりしました`
    case 'in_transit':
      return `${origin}から${destination}へ運んでいます`
    case 'at_hub':
      return `${hubCity(s.currentHub)}の営業所に着きました`
    case 'out_for_delivery':
      return 'お届け先へ向かっています'
    default:
      return ''
  }
}

/** どう渡したかを、受け取る人の言葉で */
const HANDOVER_SENTENCE: Record<HandoverMethod, string> = {
  in_person: '対面でお渡ししました',
  locker: '宅配ボックスにお届けしました',
  doorstep: '玄関先にお届けしました（置き配）',
}

/**
 * 届けた荷物の補足。受け取りの記録があれば「いつ・どう渡したか」まで答える
 * （身に覚えのない配達完了を、受け取る人が自分で確かめられる）。
 * 受け取った人の名前は出さない。番号を知っていれば誰でも開けるページのため
 */
const deliveredDetail = (s: Shipment): string => {
  if (s.proof)
    return `${formatDayTime(s.proof.at)} に${HANDOVER_SENTENCE[s.proof.method]}`
  return s.deliveredAt ? `${formatDayTime(s.deliveredAt)} に配達` : ''
}

export const trackingHeadline = (
  s: Shipment,
  today: string
): TrackingHeadline => {
  if (s.status === 'cancelled')
    return {
      title: 'このお荷物は取り消されました',
      detail: 'ご不明な点は発送元へお問い合わせください',
      tone: 'neutral',
    }
  if (s.status === 'returned')
    return {
      title: '発送元へお返ししました',
      detail: 'お届けできなかったため、発送元へ返送しています',
      tone: 'neutral',
    }
  if (s.status === 'delivered')
    return {
      title: 'お届けしました',
      detail: deliveredDetail(s),
      tone: 'success',
    }

  const where = whereabouts(s)
  const risk = deliveryRisk(s, today)
  if (risk === 'late')
    return {
      title: 'お届けが遅れています',
      detail: s.delayReason
        ? `${DELAY_REASON_LABELS[s.delayReason]}のため遅れています。${where}`
        : `ご迷惑をおかけしています。${where}`,
      tone: 'warning',
    }
  if (risk === 'due_today')
    return {
      title:
        s.status === 'out_for_delivery'
          ? '本日お届けします'
          : '本日お届けの予定です',
      detail: where,
      tone: 'info',
    }
  return {
    title: `${formatDay(s.estimatedDelivery)} にお届けの予定です`,
    detail: where,
    tone: 'info',
  }
}

// ── 節目 ──────────────────────────────────────────

/**
 * 節目の呼び名を受け取る人の言葉に。並びは shipmentMilestones と同じ。
 * 済んだことは過去形、いまは進行形、これからは名詞で書き分ける
 * （まだ預かっていない荷物に「お預かりしました」と出さない）
 */
const CONSIGNEE_STEPS: Record<ShipmentMilestone['state'], string>[] = [
  {
    done: 'ご依頼を受け付けました',
    current: 'ご依頼を受け付けました',
    upcoming: '受付',
  },
  {
    done: 'お荷物をお預かりしました',
    current: 'お預かりの準備をしています',
    upcoming: 'お預かり',
  },
  { done: '輸送しました', current: '輸送しています', upcoming: '輸送' },
  { done: '配達に出ました', current: '配達に出ています', upcoming: '配達' },
]

const lastStepLabel = (s: Pick<Shipment, 'status'>): string =>
  s.status === 'returned'
    ? '発送元へお返ししました'
    : s.status === 'cancelled'
      ? '取り消されました'
      : s.status === 'delivered'
        ? 'お届けしました'
        : 'お届け'

/** 受付からお届けまでの節目（受け取る人向けの文言） */
export const consigneeMilestones = (s: Shipment): ShipmentMilestone[] => {
  const steps = shipmentMilestones(s).map((step, i) => ({
    ...step,
    label:
      i < CONSIGNEE_STEPS.length
        ? CONSIGNEE_STEPS[i][step.state]
        : lastStepLabel(s),
  }))
  if (s.status !== 'returned' && s.status !== 'cancelled') {
    // 受け取りの記録があれば、お届けの節目は日付だけでなく時刻まで出す
    const proof = s.proof
    if (!proof) return steps
    return steps.map((step, i) =>
      i === steps.length - 1 ? { ...step, at: proof.at, planned: false } : step
    )
  }
  // 届かずに終わった荷物は、どこまで進んだかの記録が無い。
  // 確かなこと（受付、預かった実績、終わり方）だけを残す
  const last = steps.length - 1
  return steps
    .map((step, i) =>
      // 終わり方の節目に、届くはずだった日を「予定」として残さない
      i === last ? { ...step, at: null, planned: false } : step
    )
    .filter(
      (_, i) => i === 0 || i === last || (i === 1 && s.actualPickup !== null)
    )
}

// ── 受け取り方法 ──────────────────────────────────
/** 受け取る人に見せる選択肢。運行管理の呼び名より、する事が分かる言い方にする */
export const HANDOVER_CHOICES: {
  method: HandoverMethod
  label: string
  detail: string
}[] = [
  {
    method: 'in_person',
    label: '対面で受け取る',
    detail: 'ドライバーが直接お渡しします',
  },
  {
    method: 'locker',
    label: '宅配ボックスに入れてもらう',
    detail: '不在でも受け取れます',
  },
  {
    method: 'doorstep',
    label: '玄関前に置いてもらう',
    detail: '不在でも受け取れます。盗難・雨の補償はありません',
  },
]

/** まだ届けていない荷物だけ、受け取り方法を選べる */
export const canChooseHandover = (s: Pick<Shipment, 'status'>): boolean =>
  s.status !== 'delivered' &&
  s.status !== 'returned' &&
  s.status !== 'cancelled'

/**
 * 運行管理の一覧で知らせる受け取りの希望。
 * 対面は既定なので知らせない（全行に付くと、変えた荷物が埋もれる）。
 * 届け終えた荷物も知らせない（記録のほうを見る）
 */
export const notableHandoverRequest = (
  s: Pick<Shipment, 'status' | 'handoverRequest'>
): HandoverMethod | null =>
  s.handoverRequest && s.handoverRequest !== 'in_person' && canChooseHandover(s)
    ? s.handoverRequest
    : null
