import dayjs from 'dayjs'
import { useEffect, useState } from 'react'

const DATE_FORMAT = 'YYYY-MM-DD'
// 日付が変わった直後に切り替える。ぴったり 0 時だと、端末の時計の
// 揺れで前日のままになることがあるので少し後ろへずらす
const AFTER_MIDNIGHT_MS = 1000

const todayString = () => dayjs().format(DATE_FORMAT)

/**
 * 今日の日付（YYYY-MM-DD）。画面を開いたまま日付をまたいだら更新される。
 *
 * 「期日を過ぎたか」を扱う画面は、開いた時点の日付を持ち続けると
 * 翌日になっても前日の判定のまま残る。日付が変わる時刻に合わせて更新し、
 * スリープから戻ったとき（タイマーが止まっていた場合）にも合わせ直す
 */
export const useToday = (): string => {
  const [today, setToday] = useState(todayString)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const sync = () => setToday(todayString())
    const schedule = () => {
      const nextMidnight = dayjs().add(1, 'day').startOf('day')
      timer = setTimeout(
        () => {
          sync()
          schedule()
        },
        nextMidnight.diff(dayjs()) + AFTER_MIDNIGHT_MS
      )
    }
    const handleVisibility = () => {
      if (!document.hidden) sync()
    }
    schedule()
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  return today
}
