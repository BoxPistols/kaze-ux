/**
 * 状態表現の単一ソース
 *
 * 画面ごとに「走行中は橙の塗り」「incident は生の enum」とばらけていたので、
 * 表示名とトーンをここへ集める。トーンは意味（正常・注意・異常・情報・中立）
 * だけを持ち、実際の色は StatusBadge がテーマのトークンから引く
 */
import type { Driver, Shipment, ShipmentStatus } from '~/data/logistics'
import type {
  DriverStatus,
  IncidentType,
  LogEventType,
} from '~/data/simulation'
import type { DutyStatus } from '~/utils/departure'
import type { IncidentSeverity } from '~/utils/incidentPriority'

export type Tone = 'success' | 'warning' | 'error' | 'info' | 'neutral'

export interface StatusMeta {
  label: string
  tone: Tone
}

/** 監視中の車両の状態（シミュレーション側） */
export const DRIVER_STATUS_META: Record<DriverStatus, StatusMeta> = {
  moving: { label: '走行中', tone: 'info' },
  loading: { label: '積込中', tone: 'info' },
  delivering: { label: '荷下ろし中', tone: 'success' },
  idle: { label: '待機', tone: 'neutral' },
  incident: { label: '要対応', tone: 'error' },
  break: { label: '休憩中', tone: 'neutral' },
  off_duty: { label: '勤務外', tone: 'neutral' },
}

/** 出発前の勤務状況（台帳側） */
export const ROSTER_STATUS_META: Record<Driver['status'], StatusMeta> = {
  available: { label: '出発可', tone: 'success' },
  on_route: { label: '配送中', tone: 'info' },
  break: { label: '休憩中', tone: 'neutral' },
  off_duty: { label: '勤務外', tone: 'neutral' },
}

/** 出発前の車両の状況（荷物の割当から決めたもの） */
export const DUTY_STATUS_META: Record<DutyStatus, StatusMeta> = {
  on_route: { label: '運行中', tone: 'info' },
  ready: { label: '出発待ち', tone: 'warning' },
  free: { label: '空き', tone: 'success' },
  break: { label: '休憩中', tone: 'neutral' },
  off_duty: { label: '勤務外', tone: 'neutral' },
}

export const SHIPMENT_STATUS_META: Record<ShipmentStatus, StatusMeta> = {
  awaiting_pickup: { label: '集荷待ち', tone: 'warning' },
  picked_up: { label: '集荷済み', tone: 'info' },
  sorting: { label: '仕分け中', tone: 'info' },
  in_transit: { label: '輸送中', tone: 'info' },
  at_hub: { label: '拠点到着', tone: 'info' },
  out_for_delivery: { label: '配達中', tone: 'info' },
  delivered: { label: '配達完了', tone: 'success' },
  returned: { label: '返送', tone: 'neutral' },
  cancelled: { label: 'キャンセル', tone: 'error' },
}

/** 優先度は状態ではなく分類。当日便だけを目立たせ、標準は沈める */
export const PRIORITY_META: Record<Shipment['priority'], StatusMeta> = {
  same_day: { label: '当日', tone: 'error' },
  express: { label: '速達', tone: 'warning' },
  standard: { label: '標準', tone: 'neutral' },
}

export const SEVERITY_META: Record<IncidentSeverity, StatusMeta> = {
  critical: { label: '緊急', tone: 'error' },
  high: { label: '高', tone: 'warning' },
  medium: { label: '中', tone: 'neutral' },
}

export const INCIDENT_STATE_META = {
  open: { label: '未解決', tone: 'error' },
  resolved: { label: '解決済み', tone: 'success' },
} as const satisfies Record<string, StatusMeta>

/** イベントログの種別。記号は色が見えなくても種別が分かるように添える */
export const LOG_TYPE_META: Record<
  LogEventType,
  StatusMeta & { symbol: string }
> = {
  delivery_complete: { label: '配達完了', tone: 'success', symbol: '✓' },
  incident_occurred: { label: 'インシデント発生', tone: 'error', symbol: '!' },
  incident_resolved: { label: 'インシデント解決', tone: 'info', symbol: '→' },
  job_assigned: { label: '配車', tone: 'neutral', symbol: '+' },
  driver_departed: { label: '出発', tone: 'neutral', symbol: '▸' },
}

/** インシデントで「次に何が起きるか」。対応を選ぶ前の判断材料 */
export const INCIDENT_IMPACT: Record<IncidentType, string> = {
  breakdown: '車両が停止中。対応するまで配送は再開しません',
  accident_ahead: '前方が通行止め。対応するまで配送は再開しません',
  customer_absent: '荷物を渡せていません。再配達か持ち戻りを決めてください',
  traffic_jam: '到着が遅れます。迂回か待機を決めてください',
  weather: '到着が遅れます。運行を続けるか判断してください',
}

/** トーン → テーマトークン。面と文字は対で決める */
export const TONE_SX: Record<Tone, { bgcolor: string; color: string }> = {
  success: { bgcolor: 'success.lighter', color: 'success.textContrast' },
  warning: { bgcolor: 'warning.lighter', color: 'warning.textContrast' },
  error: { bgcolor: 'error.lighter', color: 'error.textContrast' },
  info: { bgcolor: 'info.lighter', color: 'info.textContrast' },
  neutral: { bgcolor: 'action.hover', color: 'text.secondary' },
}
