/**
 * 状態表現の単一ソース
 *
 * 画面ごとに「走行中は橙の塗り」「incident は生の enum」とばらけていたので、
 * 表示名とトーンをここへ集める。トーンは意味（正常・注意・異常・情報・中立）
 * だけを持ち、実際の色は StatusBadge がテーマのトークンから引く
 */
import AltRouteIcon from '@mui/icons-material/AltRoute'
import AssignmentReturnIcon from '@mui/icons-material/AssignmentReturn'
import BoltIcon from '@mui/icons-material/Bolt'
import CancelIcon from '@mui/icons-material/Cancel'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CoffeeIcon from '@mui/icons-material/Coffee'
import DepartureBoardIcon from '@mui/icons-material/DepartureBoard'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import EventAvailableIcon from '@mui/icons-material/EventAvailable'
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import MoveToInboxIcon from '@mui/icons-material/MoveToInbox'
import NightsStayIcon from '@mui/icons-material/NightsStay'
import PlaceIcon from '@mui/icons-material/Place'
import SpeedIcon from '@mui/icons-material/Speed'
import TaskAltIcon from '@mui/icons-material/TaskAlt'
import WarehouseIcon from '@mui/icons-material/Warehouse'
import { createElement, type ReactElement } from 'react'

import { STATUS_TONE_SX, type StatusTone } from '@/components/ui/status-badge'

import type { SvgIconComponent } from '@mui/icons-material'
import type { Driver, Shipment, ShipmentStatus } from '~/data/logistics'
import type {
  DriverStatus,
  IncidentType,
  LogEventType,
} from '~/data/simulation'
import type { DutyStatus } from '~/utils/departure'
import type { IncidentSeverity } from '~/utils/incidentPriority'

export type Tone = StatusTone

export interface StatusMeta {
  label: string
  tone: Tone
  /**
   * 状態を表す絵。同じ状態には画面をまたいで同じ絵を使うため、
   * 画面側では選ばずここに置く（絵と意味を 1 対 1 にする）
   */
  icon?: ReactElement
}

const icon = (Component: SvgIconComponent): ReactElement =>
  createElement(Component)

// 絵の対応表。車 = 走っている / 箱 = まだ動いていない荷物 / 倉庫 = 拠点 /
// チェック = 済んだ / カップ = 休憩 / 月 = 勤務外

/** 監視中の車両の状態（シミュレーション側） */
export const DRIVER_STATUS_META: Record<DriverStatus, StatusMeta> = {
  moving: { label: '走行中', tone: 'info', icon: icon(LocalShippingIcon) },
  loading: { label: '積込中', tone: 'info', icon: icon(MoveToInboxIcon) },
  delivering: { label: '荷下ろし中', tone: 'success', icon: icon(PlaceIcon) },
  idle: { label: '待機', tone: 'neutral', icon: icon(HourglassEmptyIcon) },
  incident: { label: '要対応', tone: 'error', icon: icon(ErrorOutlineIcon) },
  break: { label: '休憩中', tone: 'neutral', icon: icon(CoffeeIcon) },
  off_duty: { label: '勤務外', tone: 'neutral', icon: icon(NightsStayIcon) },
}

/** 出発前の勤務状況（台帳側） */
export const ROSTER_STATUS_META: Record<Driver['status'], StatusMeta> = {
  available: {
    label: '出発可',
    tone: 'success',
    icon: icon(EventAvailableIcon),
  },
  on_route: { label: '配送中', tone: 'info', icon: icon(LocalShippingIcon) },
  break: { label: '休憩中', tone: 'neutral', icon: icon(CoffeeIcon) },
  off_duty: { label: '勤務外', tone: 'neutral', icon: icon(NightsStayIcon) },
}

/** 出発前の車両の状況（荷物の割当から決めたもの） */
export const DUTY_STATUS_META: Record<DutyStatus, StatusMeta> = {
  on_route: { label: '運行中', tone: 'info', icon: icon(LocalShippingIcon) },
  ready: { label: '出発待ち', tone: 'warning', icon: icon(DepartureBoardIcon) },
  free: { label: '空き', tone: 'success', icon: icon(EventAvailableIcon) },
  break: { label: '休憩中', tone: 'neutral', icon: icon(CoffeeIcon) },
  off_duty: { label: '勤務外', tone: 'neutral', icon: icon(NightsStayIcon) },
}

export const SHIPMENT_STATUS_META: Record<ShipmentStatus, StatusMeta> = {
  awaiting_pickup: {
    label: '集荷待ち',
    tone: 'warning',
    icon: icon(Inventory2Icon),
  },
  picked_up: { label: '集荷済み', tone: 'info', icon: icon(MoveToInboxIcon) },
  sorting: { label: '仕分け中', tone: 'info', icon: icon(AltRouteIcon) },
  in_transit: { label: '輸送中', tone: 'info', icon: icon(LocalShippingIcon) },
  at_hub: { label: '拠点到着', tone: 'info', icon: icon(WarehouseIcon) },
  out_for_delivery: { label: '配達中', tone: 'info', icon: icon(PlaceIcon) },
  delivered: {
    label: '配達完了',
    tone: 'success',
    icon: icon(CheckCircleIcon),
  },
  returned: {
    label: '返送',
    tone: 'neutral',
    icon: icon(AssignmentReturnIcon),
  },
  cancelled: { label: 'キャンセル', tone: 'error', icon: icon(CancelIcon) },
}

/** 優先度は状態ではなく分類。当日便だけを目立たせ、標準は沈める */
export const PRIORITY_META: Record<Shipment['priority'], StatusMeta> = {
  same_day: { label: '当日', tone: 'error', icon: icon(BoltIcon) },
  express: { label: '速達', tone: 'warning', icon: icon(SpeedIcon) },
  standard: { label: '標準', tone: 'neutral' },
}

export const SEVERITY_META: Record<IncidentSeverity, StatusMeta> = {
  critical: { label: '緊急', tone: 'error' },
  high: { label: '高', tone: 'warning' },
  medium: { label: '中', tone: 'neutral' },
}

export const INCIDENT_STATE_META = {
  open: { label: '未解決', tone: 'error', icon: icon(ErrorOutlineIcon) },
  resolved: { label: '解決済み', tone: 'success', icon: icon(TaskAltIcon) },
} as const satisfies Record<string, StatusMeta>

/** イベントログの種別。記号は色が見えなくても種別が分かるように添える */
export const LOG_TYPE_META: Record<
  LogEventType,
  StatusMeta & { symbol: string }
> = {
  delivery_complete: {
    label: '配達完了',
    tone: 'success',
    symbol: '✓',
    icon: icon(CheckCircleIcon),
  },
  incident_occurred: {
    label: 'インシデント発生',
    tone: 'error',
    symbol: '!',
    icon: icon(ErrorOutlineIcon),
  },
  incident_resolved: {
    label: 'インシデント解決',
    tone: 'info',
    symbol: '→',
    icon: icon(TaskAltIcon),
  },
  job_assigned: {
    label: '配車',
    tone: 'neutral',
    symbol: '+',
    icon: icon(Inventory2Icon),
  },
  driver_departed: {
    label: '出発',
    tone: 'neutral',
    symbol: '▸',
    icon: icon(LocalShippingIcon),
  },
}

/** インシデントで「次に何が起きるか」。対応を選ぶ前の判断材料 */
export const INCIDENT_IMPACT: Record<IncidentType, string> = {
  breakdown: '車両が停止中。対応するまで配送は再開しません',
  accident_ahead: '前方が通行止め。対応するまで配送は再開しません',
  customer_absent: '荷物を渡せていません。再配達か持ち戻りを決めてください',
  traffic_jam: '到着が遅れます。迂回か待機を決めてください',
  weather: '到着が遅れます。運行を続けるか判断してください',
}

/** トーン → テーマトークン。DS の定義をそのまま使う */
export const TONE_SX = STATUS_TONE_SX
