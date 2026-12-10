/**
 * 荷物の読み取りと配車の判定
 *
 * 一覧・詳細・実績の 3 画面が同じ判定を使う。画面ごとに計算すると
 * 「遅延」や「積める / 積めない」の答えが画面で食い違う
 */
import { DRIVING_HOURS_LIMIT } from './dispatch'

import {
  findHub,
  type DelayReason,
  type Driver,
  type Shipment,
  type ShipmentStatus,
} from '~/data/logistics'

/** 拠点コードを人が読める地名にする。未登録のコードはそのまま返す */
export const hubCity = (code: string): string => findHub(code)?.city ?? code

/** 「東京 → 名古屋」。コードは現場の符丁なので、主表示は地名にする */
export const routeLabel = (
  s: Pick<Shipment, 'originHub' | 'destinationHub'>
): string => `${hubCity(s.originHub)} → ${hubCity(s.destinationHub)}`

/** もう運ばない状態。積載や遅延の計算から外す */
const CLOSED_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  'delivered',
  'returned',
  'cancelled',
])

export const isClosed = (s: Pick<Shipment, 'status'>): boolean =>
  CLOSED_STATUSES.has(s.status)

/** 担当を付け替えてよい状態。走り出した荷物は画面から動かさない */
const REASSIGNABLE_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  'awaiting_pickup',
  'sorting',
  'at_hub',
])

export const isReassignable = (s: Pick<Shipment, 'status'>): boolean =>
  REASSIGNABLE_STATUSES.has(s.status)

/** 出荷準備で扱う荷物の区分 */
export type ShipmentStage = 'pending' | 'moving' | 'closed'

export const shipmentStage = (s: Pick<Shipment, 'status'>): ShipmentStage => {
  if (isClosed(s)) return 'closed'
  return ['awaiting_pickup', 'picked_up', 'sorting'].includes(s.status)
    ? 'pending'
    : 'moving'
}

/**
 * 経路図に出す状況。段階に加えて、届かずに終わった荷物を分ける。
 * 返送・取消は「完了」だが、着地には届いていない
 */
export type RouteStage = ShipmentStage | 'returned' | 'cancelled'

export const routeStage = (s: Pick<Shipment, 'status'>): RouteStage =>
  s.status === 'returned' || s.status === 'cancelled'
    ? s.status
    : shipmentStage(s)

// ── 納期 ──────────────────────────────────────────

export type DeliveryRisk = 'late' | 'due_today' | 'on_track' | 'done'

const toDay = (iso: string): string => iso.slice(0, 10)

/** 端末の現地日付（YYYY-MM-DD）。toISOString は UTC なので使わない */
export const localDay = (d: Date): string => {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/** 納期に対する今の位置。日付の文字列比較で決める（時刻は約束していない） */
export const deliveryRisk = (
  s: Pick<Shipment, 'status' | 'estimatedDelivery'>,
  today: string
): DeliveryRisk => {
  if (isClosed(s)) return 'done'
  const due = toDay(s.estimatedDelivery)
  if (due < today) return 'late'
  if (due === today) return 'due_today'
  return 'on_track'
}

/** 納期どおりに届いたか。未配達・納期不明は null */
export const deliveredOnTime = (
  s: Pick<Shipment, 'deliveredAt' | 'estimatedDelivery'>
): boolean | null => {
  if (!s.deliveredAt) return null
  return toDay(s.deliveredAt) <= toDay(s.estimatedDelivery)
}

const DAY_MS = 24 * 60 * 60 * 1000

/** 配達の記録。届け終えていなければ null */
export const deliveryRecord = (
  s: Pick<Shipment, 'deliveredAt' | 'estimatedDelivery'>
): { deliveredDay: string; daysLate: number } | null => {
  if (!s.deliveredAt) return null
  const deliveredDay = toDay(s.deliveredAt)
  // 日付どうしの差。UTC の 0 時で揃え、夏時間や時刻の影響を受けない
  const diff =
    (Date.parse(`${deliveredDay}T00:00:00Z`) -
      Date.parse(`${toDay(s.estimatedDelivery)}T00:00:00Z`)) /
    DAY_MS
  return { deliveredDay, daysLate: Math.max(0, Math.round(diff)) }
}

/** 遅れて届いたのに、理由がまだ書かれていない荷物 */
export const lateWithoutReason = (shipments: Shipment[]): Shipment[] =>
  shipments.filter((s) => deliveredOnTime(s) === false && !s.delayReason)

export interface DelayBreakdownRow {
  /** 理由。null は未記入 */
  reason: DelayReason | null
  count: number
}

/**
 * 遅れて届いた荷物を理由ごとに数える。多い順、未記入は最後。
 * 「何が原因で遅れるのか」を 1 件ずつでなく傾向で見るための集計
 */
export const delayBreakdown = (shipments: Shipment[]): DelayBreakdownRow[] => {
  const late = shipments.filter((s) => deliveredOnTime(s) === false)
  const counts = new Map<DelayReason, number>()
  for (const s of late)
    if (s.delayReason)
      counts.set(s.delayReason, (counts.get(s.delayReason) ?? 0) + 1)
  const rows: DelayBreakdownRow[] = [...counts]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
  const unexplained = late.filter((s) => !s.delayReason).length
  return unexplained > 0
    ? [...rows, { reason: null, count: unexplained }]
    : rows
}

/** 納期遵守率（%）。配達済みが無ければ null（0% と区別する） */
export const onTimeRate = (shipments: Shipment[]): number | null => {
  const results = shipments
    .map(deliveredOnTime)
    .filter((r): r is boolean => r !== null)
  if (results.length === 0) return null
  return Math.round((results.filter(Boolean).length / results.length) * 100)
}

/** 「12/10」。年は一覧では要らない */
export const formatDay = (iso: string): string => {
  const [, m, d] = toDay(iso).split('-')
  return `${Number(m)}/${Number(d)}`
}

/** 「12/10 09:15」。時刻を持たない値は日付だけ返す */
export const formatDayTime = (iso: string): string => {
  if (iso.length <= 10) return formatDay(iso)
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return formatDay(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`
}

// ── 進み具合 ──────────────────────────────────────

export interface ShipmentMilestone {
  label: string
  /** 実績の日時。まだなら予定、予定も無ければ null */
  at: string | null
  /** at が実績か予定か */
  planned: boolean
  state: 'done' | 'current' | 'upcoming'
}

const STEP_OF_STATUS: Record<ShipmentStatus, number> = {
  awaiting_pickup: 1,
  picked_up: 2,
  sorting: 2,
  in_transit: 2,
  at_hub: 2,
  out_for_delivery: 3,
  delivered: 4,
  returned: 4,
  cancelled: 4,
}

/** 受付から配達完了までの節目。詳細の進捗表示に使う */
export const shipmentMilestones = (s: Shipment): ShipmentMilestone[] => {
  const current = STEP_OF_STATUS[s.status]
  const steps: Omit<ShipmentMilestone, 'state'>[] = [
    { label: '受付', at: s.createdAt, planned: false },
    {
      label: '集荷',
      at: s.actualPickup ?? s.scheduledPickup,
      planned: !s.actualPickup,
    },
    { label: '輸送', at: null, planned: true },
    { label: '配達', at: null, planned: true },
    {
      label:
        s.status === 'returned'
          ? '返送'
          : s.status === 'cancelled'
            ? 'キャンセル'
            : '配達完了',
      at: s.deliveredAt ?? s.estimatedDelivery,
      planned: !s.deliveredAt,
    },
  ]
  // 運び終えた荷物に「いまここ」は無い。最後の節目まで済みにする
  const closed = isClosed(s)
  return steps.map((step, i) => ({
    ...step,
    state:
      i < current || closed ? 'done' : i === current ? 'current' : 'upcoming',
  }))
}

// ── 配車 ──────────────────────────────────────────

const assignedWeight = (driverId: string, shipments: Shipment[]): number =>
  shipments
    .filter((s) => s.driver === driverId && !isClosed(s))
    .reduce((sum, s) => sum + s.weight, 0)

/**
 * いま積んでいる重さ（kg）。
 *
 * 台帳の積載量（画面に出ていない混載分を含む）を起点に、この画面で
 * 付け替えた分だけ増減させる。`initial` は付け替える前の荷物一覧
 */
export const driverLoad = (
  driver: Pick<Driver, 'id' | 'currentLoadWeight'>,
  shipments: Shipment[],
  initial: Shipment[]
): number =>
  Math.max(
    0,
    driver.currentLoadWeight +
      assignedWeight(driver.id, shipments) -
      assignedWeight(driver.id, initial)
  )

/**
 * この運行でその車両が届け終えた件数。
 * `initial`（運行開始前の一覧）で既に配達済みだった荷物は数えない
 */
export const deliveredInRun = (
  driverId: string,
  shipments: Shipment[],
  initial: Shipment[]
): number => {
  const before = new Set(
    initial.filter((s) => s.status === 'delivered').map((s) => s.id)
  )
  return shipments.filter(
    (s) =>
      s.driver === driverId && s.status === 'delivered' && !before.has(s.id)
  ).length
}

export type AssignBlock = 'off_duty' | 'hours' | 'overweight'

export const ASSIGN_BLOCK_LABEL: Record<AssignBlock, string> = {
  off_duty: '勤務外',
  hours: '運転時間が上限',
  overweight: '積載超過',
}

export interface AssignCheck {
  ok: boolean
  block: AssignBlock | null
  /** 割り当てた後に残る積載の余裕（kg）。超過なら負 */
  remaining: number
}

/**
 * このドライバーに積めるか。
 * すでに本人が担当している荷物は、重さを二重に数えない
 */
export const checkAssign = (
  driver: Driver,
  shipment: Shipment,
  shipments: Shipment[],
  initial: Shipment[]
): AssignCheck => {
  const others = shipments.filter((s) => s.id !== shipment.id)
  const remaining =
    driver.maxLoadWeight - driverLoad(driver, others, initial) - shipment.weight
  const block: AssignBlock | null =
    driver.status === 'off_duty'
      ? 'off_duty'
      : driver.totalDrivingHours >= DRIVING_HOURS_LIMIT
        ? 'hours'
        : remaining < 0
          ? 'overweight'
          : null
  return { ok: block === null, block, remaining }
}

/** まだ担当が決まっていない、これから運ぶ荷物 */
export const unassignedShipments = (shipments: Shipment[]): Shipment[] =>
  shipments.filter((s) => !s.driver && !isClosed(s))

// ── 絞り込み ──────────────────────────────────────

export interface ShipmentFilter {
  query: string
  /** open は「まだ運び終えていない」（出荷待ち + 輸送中） */
  stage: ShipmentStage | 'open' | 'all'
  /** 担当が未定の荷物だけ */
  unassignedOnly: boolean
}

export const EMPTY_SHIPMENT_FILTER: ShipmentFilter = {
  query: '',
  stage: 'all',
  unassignedOnly: false,
}

const matchesStage = (s: Shipment, stage: ShipmentFilter['stage']): boolean => {
  if (stage === 'all') return true
  const actual = shipmentStage(s)
  return stage === 'open' ? actual !== 'closed' : actual === stage
}

/** 追跡番号・内容・荷主・届け先・地名を、大文字小文字を区別せずに探す */
export const filterShipments = (
  shipments: Shipment[],
  filter: ShipmentFilter
): Shipment[] => {
  const q = filter.query.trim().toLowerCase()
  return shipments.filter((s) => {
    if (!matchesStage(s, filter.stage)) return false
    if (filter.unassignedOnly && s.driver) return false
    if (!q) return true
    return [
      s.trackingNo,
      s.contents,
      s.sender.company,
      s.receiver.company,
      hubCity(s.originHub),
      hubCity(s.destinationHub),
      s.originHub,
      s.destinationHub,
    ].some((v) => v.toLowerCase().includes(q))
  })
}

const RISK_RANK: Record<DeliveryRisk, number> = {
  late: 0,
  due_today: 1,
  on_track: 2,
  done: 3,
}

const PRIORITY_RANK: Record<Shipment['priority'], number> = {
  same_day: 0,
  express: 1,
  standard: 2,
}

/**
 * 先に手を付ける順。納期を過ぎたもの → 本日納期 → 優先度 → 納期の近い順。
 * 同じ条件なら元の並び（新しく追加したものが上）を保つ
 */
export const sortByUrgency = (
  shipments: Shipment[],
  today: string
): Shipment[] =>
  [...shipments].sort(
    (a, b) =>
      RISK_RANK[deliveryRisk(a, today)] - RISK_RANK[deliveryRisk(b, today)] ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      toDay(a.estimatedDelivery).localeCompare(toDay(b.estimatedDelivery))
  )

/**
 * その車両が次に運ぶ荷物。すでに積んでいる荷物（輸送中）を先に届け、
 * 残りは納期の厳しい順に取りに行く。無ければ null
 */
export const nextShipmentFor = (
  driverId: string,
  shipments: Shipment[],
  today: string
): Shipment | null => {
  const mine = shipments.filter((s) => s.driver === driverId && !isClosed(s))
  const onBoard = mine.filter((s) => shipmentStage(s) === 'moving')
  return sortByUrgency(onBoard.length > 0 ? onBoard : mine, today)[0] ?? null
}

// ── 料金の見積り ──────────────────────────────────

const EARTH_RADIUS_KM = 6371
const BASE_FEE = 8000
const FEE_PER_KM = 30
const FEE_PER_KG = 20
const PRIORITY_SURCHARGE: Record<Shipment['priority'], number> = {
  standard: 0,
  express: 5000,
  same_day: 12000,
}

/** 拠点間の直線距離（km）。未登録の拠点は 0 */
export const hubDistanceKm = (from: string, to: string): number => {
  const a = findHub(from)
  const b = findHub(to)
  if (!a || !b) return 0
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLng = rad(b.longitude - a.longitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(dLng / 2) ** 2
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h)))
}

export interface FeeEstimate {
  baseFee: number
  distanceFee: number
  weightFee: number
  surcharge: number
  totalFee: number
}

/** 受付時の概算。距離は直線なので、確定料金ではなく見積りとして扱う */
export const estimateFee = (input: {
  originHub: string
  destinationHub: string
  weight: number
  priority: Shipment['priority']
}): FeeEstimate => {
  const distanceFee =
    hubDistanceKm(input.originHub, input.destinationHub) * FEE_PER_KM
  const weightFee = Math.round(Math.max(0, input.weight) * FEE_PER_KG)
  const surcharge = PRIORITY_SURCHARGE[input.priority]
  return {
    baseFee: BASE_FEE,
    distanceFee,
    weightFee,
    surcharge,
    totalFee: BASE_FEE + distanceFee + weightFee + surcharge,
  }
}
