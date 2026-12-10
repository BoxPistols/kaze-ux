import BlockIcon from '@mui/icons-material/Block'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import EditNoteIcon from '@mui/icons-material/EditNote'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import HandshakeIcon from '@mui/icons-material/Handshake'
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty'
import LinkIcon from '@mui/icons-material/Link'
import LinkOffIcon from '@mui/icons-material/LinkOff'
import PauseCircleIcon from '@mui/icons-material/PauseCircle'
import PersonAddIcon from '@mui/icons-material/PersonAdd'
import PersonOffIcon from '@mui/icons-material/PersonOff'
import PersonSearchIcon from '@mui/icons-material/PersonSearch'
import PlayCircleIcon from '@mui/icons-material/PlayCircle'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import RateReviewIcon from '@mui/icons-material/RateReview'
import ScheduleIcon from '@mui/icons-material/Schedule'
import SyncProblemIcon from '@mui/icons-material/SyncProblem'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import { createElement, type ReactElement } from 'react'

import type { StatusTone } from '@/components/ui/status-badge'

import type { SvgIconComponent } from '@mui/icons-material'
import type { ContactStatus } from '~/data/contacts'
import type { IntegrationStatus } from '~/data/integrations'
import type { InvoiceStatus } from '~/data/invoices'
import type { ProjectPriority, ProjectStatus, Task } from '~/data/projects'
import type { ProjectHealth } from '~/utils/projectHealth'

export type Tone = StatusTone

export type StatusMeta = {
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

// 絵の対応表。再生 = 進行中 / チェック = 済んだ / 一時停止 = 止めている /
// 鉛筆 = 下書き / 禁止 = 取り消し / 三角 = 注意 / 丸に ! = 異常

// 状態の表示名と色の対応はここだけに置く。画面ごとに持つと、同じ
// 「on-hold」が一覧では橙、詳細では灰、という食い違いが出る

export const PROJECT_STATUS_META: Record<ProjectStatus, StatusMeta> = {
  active: { label: 'Active', tone: 'info', icon: icon(PlayCircleIcon) },
  draft: { label: 'Draft', tone: 'neutral', icon: icon(EditNoteIcon) },
  completed: {
    label: 'Completed',
    tone: 'success',
    icon: icon(CheckCircleIcon),
  },
  'on-hold': { label: 'On hold', tone: 'warning', icon: icon(PauseCircleIcon) },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: icon(BlockIcon) },
}

export const PROJECT_HEALTH_META: Record<ProjectHealth, StatusMeta> = {
  'on-track': {
    label: 'On track',
    tone: 'success',
    icon: icon(TrendingUpIcon),
  },
  'at-risk': {
    label: 'At risk',
    tone: 'warning',
    icon: icon(WarningAmberIcon),
  },
  'off-track': {
    label: 'Off track',
    tone: 'error',
    icon: icon(ErrorOutlineIcon),
  },
}

export const PRIORITY_META: Record<ProjectPriority, StatusMeta> = {
  critical: { label: 'Critical', tone: 'error' },
  high: { label: 'High', tone: 'warning' },
  medium: { label: 'Medium', tone: 'neutral' },
  low: { label: 'Low', tone: 'neutral' },
}

export const INVOICE_STATUS_META: Record<InvoiceStatus, StatusMeta> = {
  paid: { label: 'Paid', tone: 'success', icon: icon(CheckCircleIcon) },
  pending: {
    label: 'Awaiting payment',
    tone: 'info',
    icon: icon(ScheduleIcon),
  },
  overdue: { label: 'Overdue', tone: 'error', icon: icon(ErrorOutlineIcon) },
  draft: { label: 'Draft', tone: 'neutral', icon: icon(EditNoteIcon) },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: icon(BlockIcon) },
}

export const CONTACT_STATUS_META: Record<ContactStatus, StatusMeta> = {
  active: { label: 'Customer', tone: 'success', icon: icon(HandshakeIcon) },
  lead: { label: 'Lead', tone: 'info', icon: icon(PersonAddIcon) },
  prospect: {
    label: 'Prospect',
    tone: 'warning',
    icon: icon(PersonSearchIcon),
  },
  inactive: { label: 'Inactive', tone: 'neutral', icon: icon(PersonOffIcon) },
}

export const TASK_STATUS_META: Record<Task['status'], StatusMeta> = {
  todo: {
    label: 'To do',
    tone: 'neutral',
    icon: icon(RadioButtonUncheckedIcon),
  },
  'in-progress': {
    label: 'In progress',
    tone: 'info',
    icon: icon(PlayCircleIcon),
  },
  review: { label: 'In review', tone: 'warning', icon: icon(RateReviewIcon) },
  done: { label: 'Done', tone: 'success', icon: icon(CheckCircleIcon) },
}

/** 外部サービスとの連携。鎖 = つながっている / 切れた鎖 = 未接続 */
export const INTEGRATION_STATUS_META: Record<IntegrationStatus, StatusMeta> = {
  connected: { label: 'Connected', tone: 'success', icon: icon(LinkIcon) },
  disconnected: {
    label: 'Not connected',
    tone: 'neutral',
    icon: icon(LinkOffIcon),
  },
  error: { label: 'Sync failed', tone: 'error', icon: icon(SyncProblemIcon) },
  pending: {
    label: 'Pending',
    tone: 'warning',
    icon: icon(HourglassEmptyIcon),
  },
}
