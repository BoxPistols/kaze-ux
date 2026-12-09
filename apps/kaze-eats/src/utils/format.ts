/**
 * 表示用の整形。
 *
 * ロケールを明示する。実行環境の既定に任せると、同じ画面の中で
 * 「3月7日 12:30」と「Mar 7」が混ざる
 */
const LOCALE = 'en-US'

const yen = new Intl.NumberFormat('ja-JP')
const timeFormat = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const dayFormat = new Intl.DateTimeFormat(LOCALE, {
  month: 'short',
  day: 'numeric',
})
const dayWithYearFormat = new Intl.DateTimeFormat(LOCALE, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

const MS_PER_DAY = 86_400_000

/** 価格を日本円で表示する */
export const formatPrice = (price: number) => `¥${yen.format(price)}`

/** 24 時間表記の時刻（13:05） */
export const formatTime = (date: Date) => timeFormat.format(date)

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

/**
 * 注文日。近い日は相対表記にする（Today / Yesterday）。
 * 今年の日付は年を省き、年をまたいだものだけ年を出す
 */
export const formatOrderDay = (date: Date, now: Date) => {
  const diff = Math.round((startOfDay(now) - startOfDay(date)) / MS_PER_DAY)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return date.getFullYear() === now.getFullYear()
    ? dayFormat.format(date)
    : dayWithYearFormat.format(date)
}

/** 注文日時（Today, 12:30 / Mar 7, 12:30） */
export const formatOrderDateTime = (date: Date, now: Date) =>
  `${formatOrderDay(date, now)}, ${formatTime(date)}`

/** '25-35 min' を '25–35 min' に。範囲はハイフンではなく en ダッシュで書く */
export const formatDeliveryTime = (deliveryTime: string) =>
  deliveryTime.replace('-', '–')

/** 数に合わせて単数形・複数形を選ぶ（1 item / 2 items） */
export const pluralize = (count: number, singular: string) =>
  `${count} ${count === 1 ? singular : `${singular}s`}`
