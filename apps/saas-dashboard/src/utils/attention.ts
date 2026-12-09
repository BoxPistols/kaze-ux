import dayjs from 'dayjs'

import { formatCurrency, formatRelativeDay } from './format'
import { getOpenTasks, getProjectHealth, isTaskOverdue } from './projectHealth'
import { getDaysOverdue } from './receivables'

import type { Invoice } from '~/data/invoices'
import type { Project } from '~/data/projects'

export type AttentionItem = {
  id: string
  kind: 'invoice' | 'project' | 'task'
  severity: 'critical' | 'warning'
  title: string
  detail: string
  href: string
}

/** 並べ替えにだけ使う。放置された日数（期限からの経過。期限前は負） */
type Ranked = AttentionItem & { neglectedDays: number }

const daysPast = (date: string, now: dayjs.Dayjs) =>
  now.startOf('day').diff(dayjs(date), 'day')

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`

/**
 * 今日、手を打つべきものを重い順に並べる。
 *
 * ダッシュボードを開いた人が最初に知りたいのは合計値ではなく
 * 「何が詰まっているか」。延滞した請求、遅れている案件、期限を
 * 過ぎたタスクを 1 本の列にまとめ、深刻なものを上に置く。
 * 同じ深刻度の中では、放置された期間が長いものが先。
 */
export const getAttentionItems = (
  projects: Project[],
  invoices: Invoice[],
  now: dayjs.Dayjs = dayjs()
): AttentionItem[] => {
  const overdueInvoices = invoices
    .map((invoice) => ({ invoice, days: getDaysOverdue(invoice, now) }))
    .filter(({ days }) => days > 0)
    .map(({ invoice, days }): Ranked => ({
      neglectedDays: days,
      id: `invoice-${invoice.id}`,
      kind: 'invoice',
      severity: 'critical',
      title: `${invoice.client} · ${formatCurrency(invoice.amount)}`,
      detail: `${invoice.number} · ${plural(days, 'day')} overdue`,
      href: '/invoices',
    }))

  const troubledProjects = projects
    .map((project) => ({ project, health: getProjectHealth(project, now) }))
    .filter(({ health }) => health === 'off-track' || health === 'at-risk')
    .map(({ project, health }): Ranked => ({
      neglectedDays: daysPast(project.dueDate, now),
      id: `project-${project.id}`,
      kind: 'project',
      severity: health === 'off-track' ? 'critical' : 'warning',
      title: project.name,
      detail: `${health === 'off-track' ? 'Off track' : 'At risk'} · ${project.progress}% done, due ${formatRelativeDay(project.dueDate, now)}`,
      href: `/projects/${project.id}`,
    }))

  const overdueTasks = getOpenTasks(projects)
    .filter((task) => isTaskOverdue(task, now))
    .map((task): Ranked => ({
      neglectedDays: daysPast(task.dueDate, now),
      id: `task-${task.id}`,
      kind: 'task',
      severity: 'warning',
      title: task.title,
      detail: `${task.projectName} · due ${formatRelativeDay(task.dueDate, now)}`,
      href: `/projects/${task.projectId}`,
    }))

  // 深刻度が同じなら、請求・案件・タスクの別なく放置が長い順に並べる
  return [...overdueInvoices, ...troubledProjects, ...overdueTasks]
    .sort(
      (a, b) =>
        Number(b.severity === 'critical') - Number(a.severity === 'critical') ||
        b.neglectedDays - a.neglectedDays
    )
    .map(({ neglectedDays: _neglectedDays, ...item }) => item)
}
