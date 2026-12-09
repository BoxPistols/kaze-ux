import type { ContactStatus } from '~/data/contacts'
import type { InvoiceStatus } from '~/data/invoices'
import type { ProjectPriority, ProjectStatus, Task } from '~/data/projects'
import type { ProjectHealth } from '~/utils/projectHealth'

export type Tone = 'success' | 'warning' | 'error' | 'info' | 'neutral'

export type StatusMeta = { label: string; tone: Tone }

// 状態の表示名と色の対応はここだけに置く。画面ごとに持つと、同じ
// 「on-hold」が一覧では橙、詳細では灰、という食い違いが出る

export const PROJECT_STATUS_META: Record<ProjectStatus, StatusMeta> = {
  active: { label: 'Active', tone: 'info' },
  draft: { label: 'Draft', tone: 'neutral' },
  completed: { label: 'Completed', tone: 'success' },
  'on-hold': { label: 'On hold', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const PROJECT_HEALTH_META: Record<ProjectHealth, StatusMeta> = {
  'on-track': { label: 'On track', tone: 'success' },
  'at-risk': { label: 'At risk', tone: 'warning' },
  'off-track': { label: 'Off track', tone: 'error' },
}

export const PRIORITY_META: Record<ProjectPriority, StatusMeta> = {
  critical: { label: 'Critical', tone: 'error' },
  high: { label: 'High', tone: 'warning' },
  medium: { label: 'Medium', tone: 'neutral' },
  low: { label: 'Low', tone: 'neutral' },
}

export const INVOICE_STATUS_META: Record<InvoiceStatus, StatusMeta> = {
  paid: { label: 'Paid', tone: 'success' },
  pending: { label: 'Awaiting payment', tone: 'info' },
  overdue: { label: 'Overdue', tone: 'error' },
  draft: { label: 'Draft', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const CONTACT_STATUS_META: Record<ContactStatus, StatusMeta> = {
  active: { label: 'Customer', tone: 'success' },
  lead: { label: 'Lead', tone: 'info' },
  prospect: { label: 'Prospect', tone: 'warning' },
  inactive: { label: 'Inactive', tone: 'neutral' },
}

export const TASK_STATUS_META: Record<Task['status'], StatusMeta> = {
  todo: { label: 'To do', tone: 'neutral' },
  'in-progress': { label: 'In progress', tone: 'info' },
  review: { label: 'In review', tone: 'warning' },
  done: { label: 'Done', tone: 'success' },
}
