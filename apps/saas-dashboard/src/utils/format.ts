import dayjs from 'dayjs'

type DateInput = string | dayjs.Dayjs

/** 今年なら年を省く。一覧で年が並ぶと、見るべき月日が埋もれる */
export const formatDate = (date: DateInput, now: dayjs.Dayjs = dayjs()) => {
  const d = dayjs(date)
  return d.format(d.year() === now.year() ? 'MMM D' : 'MMM D, YYYY')
}

/** 今日からの暦日の差。未来が正 */
export const daysFromToday = (date: DateInput, now: dayjs.Dayjs = dayjs()) =>
  dayjs(date).startOf('day').diff(now.startOf('day'), 'day')

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`

const span = (days: number): string => {
  if (days < 14) return plural(days, 'day')
  if (days < 60) return plural(Math.round(days / 7), 'week')
  return plural(Math.round(days / 30), 'month')
}

/** 「in 3 days」「2 weeks ago」。期限や最終接触のように距離で読む日付に使う */
export const formatRelativeDay = (
  date: DateInput,
  now: dayjs.Dayjs = dayjs()
): string => {
  const diff = daysFromToday(date, now)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return diff > 0 ? `in ${span(diff)}` : `${span(-diff)} ago`
}

/** 履歴の時刻。当日は経過時間、それより前は日付で出す */
export const formatRelativeTime = (
  timestamp: DateInput,
  now: dayjs.Dayjs = dayjs()
): string => {
  const t = dayjs(timestamp)
  const minutes = now.diff(t, 'minute')
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (minutes < 60 * 24 && t.isSame(now, 'day'))
    return `${Math.floor(minutes / 60)}h ago`
  if (daysFromToday(t, now) === -1) return `Yesterday, ${t.format('HH:mm')}`
  return formatDate(t, now)
}

export const formatCurrency = (amount: number): string =>
  `¥${Math.round(amount).toLocaleString('en-US')}`

/** KPI や軸のための短い表記。¥86.0M / ¥950K */
export const formatCurrencyCompact = (amount: number): string => {
  const abs = Math.abs(amount)
  if (abs >= 1_000_000) return `¥${(amount / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `¥${Math.round(amount / 1_000)}K`
  return `¥${Math.round(amount)}`
}
