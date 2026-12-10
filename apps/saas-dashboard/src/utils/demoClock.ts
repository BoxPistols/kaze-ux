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

/**
 * 時刻つきの履歴をまとめてずらす。
 *
 * 1 件ずつ「未来なら前日へ」とすると、同じ日の午前と午後で送り先の日が
 * 分かれ、元の前後関係が入れ替わる。最も新しい 1 件が未来になるときは
 * 全件を同じだけ 1 日戻し、並びを保ったまま未来を避ける
 */
export const shiftDemoTimeline = (
  isos: string[],
  now: dayjs.Dayjs = dayjs()
): string[] => {
  const offset = demoOffsetDays(now)
  const shifted = isos.map((iso) => dayjs(iso).add(offset, 'day'))
  const hasFuture = shifted.some((d) => d.isAfter(now))
  return shifted.map((d) =>
    (hasFuture ? d.subtract(1, 'day') : d).format(DATE_TIME_FORMAT)
  )
}
