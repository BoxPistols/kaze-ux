import dayjs from 'dayjs'

/**
 * モックデータの日付を「今日」基準へずらす。
 *
 * データは 2025-03-24 を現在として書かれている。そのまま出すと、
 * 開いた日が進むほど全案件が期限切れ・全請求が延滞に見えていき、
 * 「期限が近い」「延滞している」を扱う画面が成立しなくなる。
 * 基準日との差を日単位で足して、データ同士の前後関係だけを保つ。
 */
export const DEMO_ANCHOR = '2025-03-24'

const DATE_FORMAT = 'YYYY-MM-DD'
const DATE_TIME_FORMAT = 'YYYY-MM-DDTHH:mm:ss'

export const demoOffsetDays = (now: dayjs.Dayjs = dayjs()): number =>
  now.startOf('day').diff(dayjs(DEMO_ANCHOR), 'day')

/** `YYYY-MM-DD` はそのままの形式で、時刻つきは時刻を保ったままずらす */
export const shiftDemoDate = (
  iso: string,
  now: dayjs.Dayjs = dayjs()
): string => {
  const shifted = dayjs(iso).add(demoOffsetDays(now), 'day')
  if (!iso.includes('T')) return shifted.format(DATE_FORMAT)
  // 基準日当日の午後の出来事は、午前に開くと未来になる。履歴は未来に置かない
  const past = shifted.isAfter(now) ? shifted.subtract(1, 'day') : shifted
  return past.format(DATE_TIME_FORMAT)
}
