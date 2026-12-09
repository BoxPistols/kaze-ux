/**
 * 配車担当が画面から読み取る値の算出
 *
 * 表示側で都度計算すると、画面ごとに「解決率 0%」のような読み筋の
 * 違う数字が生まれる。判断に使う値はここで一度だけ決める
 */
import type { Driver, Shipment } from '~/data/logistics'
import type { DriverPosition, DriverStatus, Incident } from '~/data/simulation'

/** 一覧の並び順。対応が要る車両を上に、動かせない車両を下に置く */
const DISPATCH_ORDER: Record<DriverStatus, number> = {
  incident: 0,
  moving: 1,
  delivering: 2,
  loading: 3,
  idle: 4,
  break: 5,
  off_duty: 6,
}

/**
 * 監視パネルの並び順。
 * 同じ状態の中では、到着が近い車両（次に手が空く車両）を先にする
 */
export const sortForDispatch = (
  positions: DriverPosition[],
  /**
   * 未解決のインシデントを抱えるドライバー。渋滞のように走りながら
   * 発生するものは状態が「走行中」のままなので、状態とは別に渡す
   */
  attentionDriverIds: ReadonlySet<string> = new Set()
): DriverPosition[] => {
  const rank = (p: DriverPosition) =>
    attentionDriverIds.has(p.driverId) ? 0 : DISPATCH_ORDER[p.status]
  return [...positions].sort(
    (a, b) => rank(a) - rank(b) || (a.eta ?? Infinity) - (b.eta ?? Infinity)
  )
}

/** 積載率（%）。最大積載量が 0 の台帳不備でも NaN を出さない */
export const loadRate = (
  driver: Pick<Driver, 'currentLoadWeight' | 'maxLoadWeight'>
): number =>
  driver.maxLoadWeight > 0
    ? Math.round((driver.currentLoadWeight / driver.maxLoadWeight) * 100)
    : 0

/** 連続運転の目安。改善基準告示の 1 日の運転時間（2 日平均 9 時間）に寄せる */
export const DRIVING_HOURS_WARNING = 7
export const DRIVING_HOURS_LIMIT = 9

export type DrivingHoursLevel = 'ok' | 'warning' | 'over'

export const drivingHoursLevel = (hours: number): DrivingHoursLevel =>
  hours >= DRIVING_HOURS_LIMIT
    ? 'over'
    : hours >= DRIVING_HOURS_WARNING
      ? 'warning'
      : 'ok'

/** 出発前に担当が先に片付けるべき荷物: 当日便なのにまだ集荷できていないもの */
export const urgentPendingShipments = (shipments: Shipment[]): Shipment[] =>
  shipments.filter(
    (s) => s.priority === 'same_day' && s.status === 'awaiting_pickup'
  )

export interface IncidentSummary {
  total: number
  open: number
  resolved: number
  /** 発生が無いときは null。「解決率 0%」と「発生なし」を同じ数字にしない */
  resolutionRate: number | null
}

export const summarizeIncidents = (incidents: Incident[]): IncidentSummary => {
  const resolved = incidents.filter((i) => i.resolved).length
  return {
    total: incidents.length,
    open: incidents.length - resolved,
    resolved,
    resolutionRate:
      incidents.length > 0
        ? Math.round((resolved / incidents.length) * 100)
        : null,
  }
}

/** 稼働時間の表記。「2分」「1時間5分」 */
export const formatDuration = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  if (h > 0) return `${h}時間${m}分`
  if (m > 0) return `${m}分`
  return `${total}秒`
}

/** 到着までの残り。「あと 1:05」「まもなく到着」。未確定は null */
export const formatEta = (seconds: number | null): string | null => {
  if (seconds === null) return null
  if (seconds <= 0) return 'まもなく到着'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `あと ${m}:${String(s).padStart(2, '0')}`
}
