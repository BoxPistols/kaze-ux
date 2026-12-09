import { invoices } from './invoices'

import { shiftDemoTimeline } from '~/utils/demoClock'

export type ActivityType =
  'project' | 'contact' | 'task' | 'invoice' | 'team' | 'system'

export type Activity = {
  id: string
  type: ActivityType
  message: string
  user: string
  timestamp: string
}

// 日付は 2025-03-24 を現在として書く。表示前に今日基準へずらす
const RAW_ACTIVITIES: Activity[] = [
  {
    id: 'a1',
    type: 'project',
    message: 'Created project "Website Redesign"',
    user: 'Yuki Tanaka',
    timestamp: '2025-03-24T14:30:00',
  },
  {
    id: 'a2',
    type: 'task',
    message: 'Completed task "Design wireframes"',
    user: 'Mika Watanabe',
    timestamp: '2025-03-24T13:15:00',
  },
  {
    id: 'a3',
    type: 'contact',
    message: 'Added new contact Taro Sato from Acme Corp',
    user: 'Daichi Saito',
    timestamp: '2025-03-24T11:45:00',
  },
  {
    id: 'a4',
    type: 'invoice',
    message: 'Invoice #INV-2025-012 sent to Globex Inc',
    user: 'Takeshi Yamada',
    timestamp: '2025-03-24T10:20:00',
  },
  {
    id: 'a5',
    type: 'team',
    message: 'Haruto Kato joined Engineering team',
    user: 'Yuki Tanaka',
    timestamp: '2025-03-23T16:00:00',
  },
  {
    id: 'a6',
    type: 'project',
    message: 'Updated status of "Mobile App v2" to Active',
    user: 'Kenji Suzuki',
    timestamp: '2025-03-23T14:30:00',
  },
  {
    id: 'a7',
    type: 'task',
    message: 'Assigned "API integration" to Aoi Nakamura',
    user: 'Yuki Tanaka',
    timestamp: '2025-03-23T13:00:00',
  },
  {
    id: 'a8',
    type: 'contact',
    message: 'Updated contact info for Koji Inoue',
    user: 'Daichi Saito',
    timestamp: '2025-03-23T11:30:00',
  },
  {
    id: 'a9',
    type: 'system',
    message: 'System backup completed successfully',
    user: 'System',
    timestamp: '2025-03-23T06:00:00',
  },
  {
    id: 'a10',
    type: 'project',
    message: 'Completed project "Security Audit"',
    user: 'Haruto Kato',
    timestamp: '2025-03-22T17:00:00',
  },
  {
    id: 'a11',
    type: 'invoice',
    message: 'Payment received for Invoice #INV-2025-008',
    user: 'System',
    timestamp: '2025-03-22T15:30:00',
  },
  {
    id: 'a12',
    type: 'task',
    message: 'Started task "Database migration"',
    user: 'Aoi Nakamura',
    timestamp: '2025-03-22T10:00:00',
  },
  {
    id: 'a13',
    type: 'contact',
    message: 'Meeting scheduled with Ichiro Hasegawa',
    user: 'Hana Kobayashi',
    timestamp: '2025-03-21T16:45:00',
  },
  {
    id: 'a14',
    type: 'team',
    message: 'Sakura Yoshida promoted to Marketing Lead',
    user: 'Takeshi Yamada',
    timestamp: '2025-03-21T14:00:00',
  },
  {
    id: 'a15',
    type: 'project',
    message: 'Budget approved for "CRM Integration"',
    user: 'Takeshi Yamada',
    timestamp: '2025-03-21T11:30:00',
  },
  {
    id: 'a16',
    type: 'task',
    message: 'Code review completed for "Auth module"',
    user: 'Kenji Suzuki',
    timestamp: '2025-03-20T15:00:00',
  },
  {
    id: 'a17',
    type: 'contact',
    message: 'Sent proposal to Yumi Matsumoto',
    user: 'Daichi Saito',
    timestamp: '2025-03-20T13:00:00',
  },
  {
    id: 'a18',
    type: 'system',
    message: 'SSL certificates renewed',
    user: 'System',
    timestamp: '2025-03-20T04:00:00',
  },
  {
    id: 'a19',
    type: 'project',
    message: 'Milestone reached: Design System at 80%',
    user: 'Mika Watanabe',
    timestamp: '2025-03-19T16:30:00',
  },
  {
    id: 'a20',
    type: 'invoice',
    message: 'Invoice #INV-2025-011 overdue - Reminder sent',
    user: 'System',
    timestamp: '2025-03-19T09:00:00',
  },
]

const INVOICE_NUMBER_PATTERN = /INV-\d{4}-(\d+)/g

/**
 * 文中の請求番号を、請求一覧に出ている番号へ置き換える。
 * 一覧側は発行日の年に合わせて番号を振り直すので、履歴だけ元の年のままだと
 * 同じ請求を番号で探せなくなる
 */
const withCurrentInvoiceNumbers = (message: string) =>
  message.replace(INVOICE_NUMBER_PATTERN, (original, sequence: string) => {
    const match = invoices.find((i) => i.number.endsWith(`-${sequence}`))
    return match ? match.number : original
  })

// 履歴は全件を同じ日数だけずらす（個別にずらすと前後が入れ替わる）。
// 元データの順に依存しないよう、ずらした後の時刻で新しい順に並べる
const SHIFTED_TIMESTAMPS = shiftDemoTimeline(
  RAW_ACTIVITIES.map((a) => a.timestamp)
)

export const activities: Activity[] = RAW_ACTIVITIES.map((a, index) => ({
  ...a,
  message: withCurrentInvoiceNumbers(a.message),
  timestamp: SHIFTED_TIMESTAMPS[index],
})).sort((a, b) => b.timestamp.localeCompare(a.timestamp))
