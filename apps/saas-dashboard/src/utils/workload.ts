import dayjs from 'dayjs'

import { getOpenTasks, isTaskOverdue, type OpenTask } from './projectHealth'

import type { Project } from '~/data/projects'

/** 負荷の行列で見る週の数（今週から） */
export const WORKLOAD_WEEKS = 6

/** 行列の行になる人。name は案件の assignee と突き合わせる名前 */
export type WorkloadMember = { id: string; name: string }

export type WorkloadWeek = {
  /** 週の初日（月曜、YYYY-MM-DD） */
  start: string
  /** 列の見出し（例: 'Mar 24'） */
  label: string
}

export type WorkloadMatrix = {
  members: WorkloadMember[]
  weeks: WorkloadWeek[]
  /** values[人][週] = その週が期限の未完了タスク数 */
  values: number[][]
  /** tasks[人][週] = 数えたタスク（セルを選んだときの一覧） */
  tasks: OpenTask[][][]
  /** 人ごとの、期限を過ぎた未完了タスク数（今週の列に含めて数えている） */
  overdue: number[]
}

/** その日を含む週の月曜（時刻は 0 時） */
export const weekStartOf = (date: dayjs.Dayjs) => {
  const day = date.startOf('day')
  // day(): 日曜 0〜土曜 6。月曜からの日数にそろえる
  return day.subtract((day.day() + 6) % 7, 'day')
}

/**
 * 担当者 × 週の未完了タスク数。
 *
 * - 進行中の案件に残る未完了タスク（getOpenTasks）を、期限の週で数える
 * - 期限を過ぎたタスクは今週の列に入れる。片付いていない仕事は今週の負荷で、
 *   過去の列を作ると「もう済んだ週」に見えてしまう
 * - 見る範囲（今週から weeks 週）より先の期限は数えない
 * - members に無い担当者のタスクは数えない
 */
export const workloadMatrix = (
  projects: Project[],
  members: readonly WorkloadMember[],
  now: dayjs.Dayjs = dayjs(),
  weeks: number = WORKLOAD_WEEKS
): WorkloadMatrix => {
  const first = weekStartOf(now)
  const weekList: WorkloadWeek[] = Array.from({ length: weeks }, (_, i) => {
    const start = first.add(i * 7, 'day')
    return { start: start.format('YYYY-MM-DD'), label: start.format('MMM D') }
  })
  const rowByName = new Map(members.map((m, i) => [m.name, i]))
  const tasks: OpenTask[][][] = members.map(() => weekList.map(() => []))
  const overdue = members.map(() => 0)

  for (const task of getOpenTasks(projects)) {
    const row = rowByName.get(task.assignee)
    if (row === undefined) continue
    const late = isTaskOverdue(task, now)
    const offset = dayjs(task.dueDate).startOf('day').diff(first, 'day')
    const week = late ? 0 : Math.floor(offset / 7)
    if (week < 0 || week >= weeks) continue
    tasks[row][week].push(task)
    if (late) overdue[row] += 1
  }

  return {
    members: [...members],
    weeks: weekList,
    values: tasks.map((row) => row.map((cell) => cell.length)),
    tasks,
    overdue,
  }
}
