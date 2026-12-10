import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'

import type { Invoice } from '~/data/invoices'
import type { Project } from '~/data/projects'

import { getAttentionItems } from '~/utils/attention'
import { toCsv } from '~/utils/csv'
import {
  DEMO_ANCHOR,
  shiftDemoDate,
  shiftDemoTimeline,
} from '~/utils/demoClock'
import {
  formatCurrencyCompact,
  formatDate,
  formatRelativeDay,
  formatRelativeTime,
} from '~/utils/format'
import { expectedProgress, getProjectHealth } from '~/utils/projectHealth'
import {
  getDaysOverdue,
  getInvoiceStatus,
  summarizeReceivables,
} from '~/utils/receivables'

const NOW = dayjs('2026-06-15T10:00:00')

const project = (over: Partial<Project> = {}): Project => ({
  id: 'p',
  name: 'Project',
  description: '',
  status: 'active',
  priority: 'medium',
  owner: 'Owner',
  team: [],
  tags: [],
  startDate: '2026-05-16',
  dueDate: '2026-07-15',
  progress: 50,
  budget: 100,
  spent: 50,
  tasks: [],
  ...over,
})

const invoice = (over: Partial<Invoice> = {}): Invoice => ({
  id: 'i',
  number: 'INV-1',
  client: 'Client',
  amount: 1000,
  status: 'pending',
  issueDate: '2026-05-01',
  dueDate: '2026-06-30',
  project: 'Project',
  description: '',
  ...over,
})

describe('demoClock', () => {
  it('基準日は今日になり、前後関係は保たれる', () => {
    expect(shiftDemoDate(DEMO_ANCHOR, NOW)).toBe('2026-06-15')
    expect(shiftDemoDate('2025-03-20', NOW)).toBe('2026-06-11')
    expect(shiftDemoDate('2025-04-01', NOW)).toBe('2026-06-23')
  })

  it('時刻つきは時刻を保ち、未来になる履歴は前日へ送る', () => {
    expect(shiftDemoDate('2025-03-24T09:00:00', NOW)).toBe(
      '2026-06-15T09:00:00'
    )
    expect(shiftDemoDate('2025-03-24T14:30:00', NOW)).toBe(
      '2026-06-14T14:30:00'
    )
  })

  it('履歴は全件を同じだけずらし、元の前後関係を保つ', () => {
    // 午前 10 時に開くと 14:30 の履歴は未来になる。全件を 1 日戻す
    expect(
      shiftDemoTimeline(['2025-03-24T14:30:00', '2025-03-24T09:00:00'], NOW)
    ).toEqual(['2026-06-14T14:30:00', '2026-06-14T09:00:00'])
    // 未来になるものが無ければ戻さない
    expect(
      shiftDemoTimeline(['2025-03-24T09:00:00', '2025-03-23T18:00:00'], NOW)
    ).toEqual(['2026-06-15T09:00:00', '2026-06-14T18:00:00'])
  })
})

describe('format', () => {
  it('今年の日付は年を省く', () => {
    expect(formatDate('2026-03-05', NOW)).toBe('Mar 5')
    expect(formatDate('2027-03-05', NOW)).toBe('Mar 5, 2027')
  })

  it('日の距離を単位を切り替えて出す', () => {
    expect(formatRelativeDay('2026-06-15', NOW)).toBe('Today')
    expect(formatRelativeDay('2026-06-16', NOW)).toBe('Tomorrow')
    expect(formatRelativeDay('2026-06-14', NOW)).toBe('Yesterday')
    expect(formatRelativeDay('2026-06-18', NOW)).toBe('in 3 days')
    expect(formatRelativeDay('2026-06-08', NOW)).toBe('7 days ago')
    expect(formatRelativeDay('2026-07-06', NOW)).toBe('in 3 weeks')
    expect(formatRelativeDay('2026-09-13', NOW)).toBe('in 3 months')
  })

  it('1 のときは単数形にする', () => {
    expect(formatRelativeDay('2026-06-29', NOW)).toBe('in 2 weeks')
    expect(formatRelativeDay('2026-06-22', NOW)).toBe('in 7 days')
  })

  it('当日の時刻は経過時間で出す', () => {
    expect(formatRelativeTime('2026-06-15T09:40:00', NOW)).toBe('20m ago')
    expect(formatRelativeTime('2026-06-15T07:00:00', NOW)).toBe('3h ago')
    expect(formatRelativeTime('2026-06-14T16:00:00', NOW)).toBe(
      'Yesterday, 16:00'
    )
    expect(formatRelativeTime('2026-06-01T16:00:00', NOW)).toBe('Jun 1')
  })

  it('金額を短く出す', () => {
    expect(formatCurrencyCompact(86_000_000)).toBe('¥86.0M')
    expect(formatCurrencyCompact(950_000)).toBe('¥950K')
    expect(formatCurrencyCompact(800)).toBe('¥800')
  })
})

describe('projectHealth', () => {
  it('期間の経過割合を出す（開始前は 0、終了後は 100）', () => {
    expect(expectedProgress(project(), NOW)).toBe(50)
    expect(expectedProgress(project({ startDate: '2026-07-01' }), NOW)).toBe(0)
    expect(expectedProgress(project({ dueDate: '2026-06-01' }), NOW)).toBe(100)
  })

  it('開始日と期限が同じでも 0 除算しない', () => {
    expect(
      expectedProgress(
        project({ startDate: '2026-06-15', dueDate: '2026-06-15' }),
        NOW
      )
    ).toBe(100)
  })

  it('予定進捗との差で判定する', () => {
    expect(getProjectHealth(project({ progress: 45 }), NOW)).toBe('on-track')
    expect(getProjectHealth(project({ progress: 38 }), NOW)).toBe('at-risk')
    expect(getProjectHealth(project({ progress: 20 }), NOW)).toBe('off-track')
  })

  it('期限を過ぎて未完了なら、進捗によらず遅延', () => {
    expect(
      getProjectHealth(project({ dueDate: '2026-06-10', progress: 95 }), NOW)
    ).toBe('off-track')
  })

  it('期限当日はまだ遅延にしない', () => {
    expect(
      getProjectHealth(project({ dueDate: '2026-06-15', progress: 95 }), NOW)
    ).toBe('on-track')
  })

  it('進行中でない案件には健全性を付けない', () => {
    expect(getProjectHealth(project({ status: 'draft' }), NOW)).toBeNull()
    expect(getProjectHealth(project({ status: 'completed' }), NOW)).toBeNull()
  })
})

describe('receivables', () => {
  it('期日を過ぎた支払待ちは延滞として扱う', () => {
    const late = invoice({ dueDate: '2026-06-05' })
    expect(getInvoiceStatus(late, NOW)).toBe('overdue')
    expect(getDaysOverdue(late, NOW)).toBe(10)
  })

  it('期日当日は延滞にしない', () => {
    const today = invoice({ dueDate: '2026-06-15' })
    expect(getInvoiceStatus(today, NOW)).toBe('pending')
    expect(getDaysOverdue(today, NOW)).toBe(0)
  })

  it('入金済み・下書きは期日を過ぎても延滞にしない', () => {
    expect(
      getInvoiceStatus(invoice({ status: 'paid', dueDate: '2026-01-01' }), NOW)
    ).toBe('paid')
    expect(
      getInvoiceStatus(invoice({ status: 'draft', dueDate: '2026-01-01' }), NOW)
    ).toBe('draft')
  })

  it('未回収を延滞日数の区分に振り分け、下書きと取消は数えない', () => {
    const summary = summarizeReceivables(
      [
        invoice({ id: 'a', status: 'paid', amount: 3000 }),
        invoice({ id: 'b', amount: 1000 }),
        invoice({ id: 'c', amount: 500, dueDate: '2026-06-05' }),
        invoice({ id: 'd', amount: 200, dueDate: '2026-05-01' }),
        invoice({ id: 'e', amount: 300, dueDate: '2026-03-01' }),
        invoice({ id: 'f', status: 'draft', amount: 9999 }),
        invoice({ id: 'g', status: 'cancelled', amount: 9999 }),
      ],
      NOW
    )
    expect(summary.aging.map((b) => b.amount)).toEqual([1000, 500, 200, 300])
    expect(summary.outstanding).toBe(2000)
    expect(summary.overdue).toBe(1000)
    expect(summary.overdueCount).toBe(3)
    expect(summary.paid).toBe(3000)
    expect(summary.collectionRate).toBe(60)
  })

  it('区分の境目: 60 日ちょうどは 31–60、61 日から最後の区分に入る', () => {
    const bucketOf = (dueDate: string) =>
      summarizeReceivables([invoice({ dueDate })], NOW).aging.find(
        (b) => b.count === 1
      )?.id
    expect(bucketOf('2026-05-16')).toBe('1-30')
    expect(bucketOf('2026-05-15')).toBe('31-60')
    expect(bucketOf('2026-04-16')).toBe('31-60')
    expect(bucketOf('2026-04-15')).toBe('61+')
  })

  it('延滞と保存された請求も、期日が先なら支払待ちに戻る', () => {
    const extended = invoice({ status: 'overdue', dueDate: '2026-06-16' })
    expect(getInvoiceStatus(extended, NOW)).toBe('pending')
    expect(getDaysOverdue(extended, NOW)).toBe(0)
    expect(
      getInvoiceStatus(
        invoice({ status: 'overdue', dueDate: '2026-06-01' }),
        NOW
      )
    ).toBe('overdue')
  })

  it('請求が無いとき回収率は 0（NaN にしない）', () => {
    expect(summarizeReceivables([], NOW).collectionRate).toBe(0)
  })
})

describe('attention', () => {
  it('深刻なものを上に、同じ深刻度では放置が長い順に並べる', () => {
    const items = getAttentionItems(
      [
        project({ id: 'risk', name: 'Risky', progress: 38 }),
        project({ id: 'late', name: 'Late', dueDate: '2026-06-10' }),
        project({ id: 'fine', name: 'Fine', progress: 60 }),
      ],
      [
        invoice({ id: 'new', dueDate: '2026-06-10' }),
        invoice({ id: 'old', dueDate: '2026-05-01' }),
        invoice({ id: 'ok' }),
      ],
      NOW
    )
    expect(items.map((i) => i.id)).toEqual([
      'invoice-old',
      'invoice-new',
      'project-late',
      'project-risk',
    ])
  })

  it('期限を過ぎた未完了タスクを拾い、完了済みは拾わない', () => {
    const items = getAttentionItems(
      [
        project({
          progress: 60,
          tasks: [
            {
              id: 't1',
              title: 'Late task',
              status: 'todo',
              assignee: 'A',
              dueDate: '2026-06-01',
              priority: 'high',
            },
            {
              id: 't2',
              title: 'Done task',
              status: 'done',
              assignee: 'A',
              dueDate: '2026-06-01',
              priority: 'high',
            },
          ],
        }),
      ],
      [],
      NOW
    )
    expect(items.map((i) => i.id)).toEqual(['task-t1'])
  })

  it('何も無ければ空', () => {
    expect(getAttentionItems([project({ progress: 60 })], [], NOW)).toEqual([])
  })
})

describe('並び順と開始前の扱い', () => {
  it('同じ深刻度なら、種類をまたいで放置が長い順に並べる', () => {
    const items = getAttentionItems(
      [
        project({
          id: 'old',
          name: 'Old project',
          progress: 10,
          dueDate: '2026-05-30',
        }),
      ],
      [invoice({ id: 'new', dueDate: '2026-06-14' })],
      NOW
    )
    expect(items.map((i) => i.id)).toEqual(['project-old', 'invoice-new'])
    expect(items[0]).not.toHaveProperty('neglectedDays')
  })

  it('開始日と期限が同じ案件は、始まる前は予定進捗 0', () => {
    const sameDay = { startDate: '2026-06-23', dueDate: '2026-06-23' }
    expect(expectedProgress(sameDay, NOW)).toBe(0)
    expect(expectedProgress(sameDay, dayjs('2026-06-23T09:00:00'))).toBe(100)
  })
})

describe('toCsv', () => {
  it('カンマ・引用符・改行を含む値を囲む', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x,y', 'say "hi"'],
          ['line\nbreak', 1],
        ]
      )
    ).toBe('a,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",1')
  })

  it('先頭のタブ・復帰に続く式も無害化する', () => {
    expect(toCsv(['name'], [['\t=HYPERLINK("x")']])).toBe(
      'name\r\n"\'\t=HYPERLINK(""x"")"'
    )
    expect(toCsv(['name'], [['\r=1+1']])).toBe('name\r\n"\'\r=1+1"')
  })

  it('式として実行されうる文字列は無害化し、負の数値はそのまま通す', () => {
    expect(toCsv(['name', 'amount'], [['=SUM(A1)', -500]])).toBe(
      "name,amount\r\n'=SUM(A1),-500"
    )
  })
})
