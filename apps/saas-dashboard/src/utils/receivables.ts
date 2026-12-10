import dayjs from 'dayjs'

import type { Invoice, InvoiceStatus } from '~/data/invoices'

/**
 * 表示に使う状態。
 *
 * 保存された状態が pending のままでも、支払期日を過ぎた請求は延滞で
 * ある。状態を人手で更新する前提にすると、一覧では「支払待ち」なのに
 * 期日は 2 週間前、という食い違いが出る。期日から導く。
 */
export const getInvoiceStatus = (
  invoice: Pick<Invoice, 'status' | 'dueDate'>,
  now: dayjs.Dayjs = dayjs()
): InvoiceStatus => {
  // 入金済み・下書き・取消は期日に関係なくそのまま
  if (invoice.status !== 'pending' && invoice.status !== 'overdue') {
    return invoice.status
  }
  // 「延滞」と保存された請求も、期日を先へ延ばせば支払待ちに戻る
  return dayjs(invoice.dueDate).isBefore(now.startOf('day'))
    ? 'overdue'
    : 'pending'
}

/** 延滞日数。延滞していなければ 0 */
export const getDaysOverdue = (
  invoice: Pick<Invoice, 'status' | 'dueDate'>,
  now: dayjs.Dayjs = dayjs()
): number =>
  getInvoiceStatus(invoice, now) === 'overdue'
    ? Math.max(0, now.startOf('day').diff(dayjs(invoice.dueDate), 'day'))
    : 0

export type AgingBucket = {
  id: 'current' | '1-30' | '31-60' | '61+'
  label: string
  amount: number
  count: number
}

export type ReceivablesSummary = {
  /** 入金済み */
  paid: number
  /** 未回収（支払待ち + 延滞） */
  outstanding: number
  overdue: number
  overdueCount: number
  outstandingCount: number
  /** 請求済みのうち回収できた割合（0〜100）。請求が無ければ 0 */
  collectionRate: number
  aging: AgingBucket[]
}

/** 売掛の集計。下書きと取消は請求していないので数えない */
export const summarizeReceivables = (
  invoices: Invoice[],
  now: dayjs.Dayjs = dayjs()
): ReceivablesSummary => {
  const aging: AgingBucket[] = [
    { id: 'current', label: 'Not yet due', amount: 0, count: 0 },
    { id: '1-30', label: '1–30 days overdue', amount: 0, count: 0 },
    { id: '31-60', label: '31–60 days overdue', amount: 0, count: 0 },
    { id: '61+', label: 'Over 60 days overdue', amount: 0, count: 0 },
  ]
  let paid = 0
  let overdue = 0
  let overdueCount = 0

  for (const invoice of invoices) {
    const status = getInvoiceStatus(invoice, now)
    if (status === 'paid') {
      paid += invoice.amount
      continue
    }
    if (status !== 'pending' && status !== 'overdue') continue
    const days = getDaysOverdue(invoice, now)
    const bucket = aging[days === 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : 3]
    bucket.amount += invoice.amount
    bucket.count += 1
    if (status === 'overdue') {
      overdue += invoice.amount
      overdueCount += 1
    }
  }

  const outstanding = aging.reduce((sum, b) => sum + b.amount, 0)
  const billed = paid + outstanding
  return {
    paid,
    outstanding,
    overdue,
    overdueCount,
    outstandingCount: aging.reduce((sum, b) => sum + b.count, 0),
    collectionRate: billed > 0 ? Math.round((paid / billed) * 100) : 0,
    aging,
  }
}
