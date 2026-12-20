import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'

import type { Project, Task } from '~/data/projects'
import { weekStartOf, workloadMatrix, WORKLOAD_WEEKS } from '~/utils/workload'

// 2025-03-26 は水曜。今週は 3/24（月）から
const NOW = dayjs('2025-03-26T10:00:00')

const task = (
  id: string,
  assignee: string,
  dueDate: string,
  status: Task['status'] = 'todo'
): Task => ({
  id,
  title: `Task ${id}`,
  status,
  assignee,
  dueDate,
  priority: 'medium',
})

const project = (
  id: string,
  tasks: Task[],
  status: Project['status'] = 'active'
): Project => ({
  id,
  name: `Project ${id}`,
  description: '',
  status,
  priority: 'medium',
  owner: 'Aki',
  team: [],
  tags: [],
  startDate: '2025-01-01',
  dueDate: '2025-12-31',
  progress: 10,
  budget: 0,
  spent: 0,
  tasks,
})

const MEMBERS = [
  { id: 'a', name: 'Aki' },
  { id: 'b', name: 'Ben' },
]

describe('weekStartOf', () => {
  it('その日を含む週の月曜を返す', () => {
    expect(weekStartOf(NOW).format('YYYY-MM-DD')).toBe('2025-03-24')
    // 日曜は前の月曜の週
    expect(weekStartOf(dayjs('2025-03-30')).format('YYYY-MM-DD')).toBe(
      '2025-03-24'
    )
    expect(weekStartOf(dayjs('2025-03-24')).format('YYYY-MM-DD')).toBe(
      '2025-03-24'
    )
  })
})

describe('workloadMatrix', () => {
  it('担当者 × 6 週の行列を作り、週の見出しは月曜の日付', () => {
    const m = workloadMatrix([], MEMBERS, NOW)
    expect(m.weeks).toHaveLength(WORKLOAD_WEEKS)
    expect(m.weeks[0]).toEqual({ start: '2025-03-24', label: 'Mar 24' })
    expect(m.weeks[5].start).toBe('2025-04-28')
    expect(m.values).toEqual([
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
    ])
  })

  it('未完了タスクを期限の週で数える', () => {
    const m = workloadMatrix(
      [
        project('p1', [
          task('1', 'Aki', '2025-03-28'), // 今週
          task('2', 'Aki', '2025-03-31'), // 2 週目の月曜
          task('3', 'Aki', '2025-04-06'), // 2 週目の日曜
          task('4', 'Ben', '2025-05-04'), // 6 週目の日曜
          task('5', 'Ben', '2025-05-05'), // 範囲外
        ]),
      ],
      MEMBERS,
      NOW
    )
    expect(m.values).toEqual([
      [1, 2, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 1],
    ])
    expect(m.tasks[0][1].map((t) => t.id)).toEqual(['2', '3'])
    expect(m.tasks[0][1][0]).toMatchObject({
      projectId: 'p1',
      projectName: 'Project p1',
    })
  })

  it('完了済み・進行中でない案件・行に無い担当者は数えない', () => {
    const m = workloadMatrix(
      [
        project('p1', [
          task('1', 'Aki', '2025-03-28', 'done'),
          task('2', 'Cleo', '2025-03-28'),
          task('3', 'Aki', '2025-03-28', 'review'),
        ]),
        project('p2', [task('4', 'Aki', '2025-03-28')], 'on-hold'),
      ],
      MEMBERS,
      NOW
    )
    expect(m.values[0]).toEqual([1, 0, 0, 0, 0, 0])
    expect(m.tasks[0][0].map((t) => t.id)).toEqual(['3'])
  })

  it('期限を過ぎたタスクは今週の列に入れ、件数を別に持つ', () => {
    const m = workloadMatrix(
      [
        project('p1', [
          task('1', 'Ben', '2025-03-10'), // 2 週前
          task('2', 'Ben', '2025-03-25'), // 今週の昨日
          task('3', 'Ben', '2025-03-26'), // 今日（まだ期限内）
        ]),
      ],
      MEMBERS,
      NOW
    )
    expect(m.values[1]).toEqual([3, 0, 0, 0, 0, 0])
    expect(m.overdue).toEqual([0, 2])
  })

  it('週の数を変えられる', () => {
    const m = workloadMatrix([], MEMBERS, NOW, 3)
    expect(m.weeks.map((w) => w.label)).toEqual(['Mar 24', 'Mar 31', 'Apr 7'])
    expect(m.values[0]).toHaveLength(3)
  })
})
