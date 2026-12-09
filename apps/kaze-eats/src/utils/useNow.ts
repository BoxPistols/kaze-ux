import { useEffect, useState } from 'react'

/**
 * 現在時刻を一定間隔で更新して返す。
 *
 * 到着までの残り分や注文の状態は時刻から求めるので、画面を開いたままでも
 * 進むようにする。分単位の表示なので既定は 30 秒おきで足りる
 */
export const useNow = (intervalMs = 30_000) => {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
