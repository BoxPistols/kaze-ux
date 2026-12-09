import dayjs from 'dayjs'

import type { Project, Task } from '~/data/projects'

export type ProjectHealth = 'on-track' | 'at-risk' | 'off-track'

/** 予定進捗との差（ポイント）がこれ以上なら注意／遅延とみなす */
const AT_RISK_GAP = 12
const OFF_TRACK_GAP = 30

/** 期間のうち今日までに過ぎた割合（0〜100）。開始前は 0、終了後は 100 */
export const expectedProgress = (
  project: Pick<Project, 'startDate' | 'dueDate'>,
  now: dayjs.Dayjs = dayjs()
): number => {
  const start = dayjs(project.startDate)
  const elapsed = now.startOf('day').diff(start, 'day')
  // 開始前の判定を先に置く。開始日と期限が同じ案件が、始まる前から 100 にならない
  if (elapsed < 0) return 0
  const total = dayjs(project.dueDate).diff(start, 'day')
  if (total <= 0) return 100
  return Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)))
}

/**
 * 進行中の案件が予定どおりか。
 *
 * 進捗率だけを見せても、35% が順調なのか遅れているのかは期間と
 * 突き合わせないと分からない。経過した期間に対する遅れで判定する。
 * 進行中でない案件（下書き・保留・完了・中止）には健全性を付けない。
 */
export const getProjectHealth = (
  project: Pick<Project, 'status' | 'startDate' | 'dueDate' | 'progress'>,
  now: dayjs.Dayjs = dayjs()
): ProjectHealth | null => {
  if (project.status !== 'active') return null
  if (project.progress >= 100) return 'on-track'
  if (dayjs(project.dueDate).isBefore(now.startOf('day'))) return 'off-track'
  const gap = expectedProgress(project, now) - project.progress
  if (gap >= OFF_TRACK_GAP) return 'off-track'
  if (gap >= AT_RISK_GAP) return 'at-risk'
  return 'on-track'
}

export type OpenTask = Task & { projectId: string; projectName: string }

/** 進行中の案件に残っている未完了タスク */
export const getOpenTasks = (projects: Project[]): OpenTask[] =>
  projects
    .filter((p) => p.status === 'active')
    .flatMap((p) =>
      p.tasks
        .filter((t) => t.status !== 'done')
        .map((t) => ({ ...t, projectId: p.id, projectName: p.name }))
    )

export const isTaskOverdue = (task: Task, now: dayjs.Dayjs = dayjs()) =>
  task.status !== 'done' && dayjs(task.dueDate).isBefore(now.startOf('day'))
