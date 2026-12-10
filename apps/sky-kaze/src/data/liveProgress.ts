/**
 * 走っている荷物の進み具合を、タブの間で伝える。
 *
 * 台帳（shipmentSync）は「出発した」「届いた」という節目しか持たない。
 * 追跡ページの車をその間も動かすには、運行管理のタブで走っている
 * シミュレーションの進み具合が要る。
 *
 * - 送るのは、車両の位置が実際に動いたタブだけ。追跡ページのタブも
 *   同じシミュレーションを持つが、再生していないので送らない
 *   （止まったままの値で、動いているタブの値を上書きしない）
 * - 1 秒に 2 回までに間引く。車の動きは受け取った側でなめらかにつなぐ
 */
import { create } from 'zustand'

import { useSimulation, type DriverPosition } from './simulation'

const CHANNEL_NAME = 'kaze-logistics-live'
/** 送る間隔。追跡ページはこの間隔より少し長い時間をかけて次の位置へ動かす */
export const LIVE_INTERVAL_MS = 500

/** 荷物 1 件の進み具合。progress は道のりの 0〜1 */
export interface LiveProgress {
  progress: number
  moving: boolean
}

export type LiveProgressMap = Record<string, LiveProgress>

/** 車両の位置から、荷物ごとの進み具合を取り出す */
export const liveProgressOf = (
  positions: DriverPosition[]
): LiveProgressMap => {
  const map: LiveProgressMap = {}
  for (const dp of positions) {
    if (!dp.shipmentId) continue
    map[dp.shipmentId] = {
      progress: Math.min(1, Math.max(0, dp.routeProgress)),
      moving: dp.status === 'moving',
    }
  }
  return map
}

interface LiveProgressState {
  /** ほかのタブから届いた進み具合。届いていなければ null */
  remote: LiveProgressMap | null
}

export const useLiveProgress = create<LiveProgressState>(() => ({
  remote: null,
}))

type LiveMessage =
  { type: 'hello' } | { type: 'progress'; map: LiveProgressMap }

const isLiveMessage = (data: unknown): data is LiveMessage => {
  if (typeof data !== 'object' || data === null) return false
  const type = (data as { type?: unknown }).type
  if (type === 'hello') return true
  const map = (data as { map?: unknown }).map
  return type === 'progress' && typeof map === 'object' && map !== null
}

/**
 * 同期を始める。戻り値で止める。
 * BroadcastChannel の無い環境では何もしない
 */
export const startLiveProgressSync = (): (() => void) => {
  if (typeof BroadcastChannel === 'undefined') return () => undefined

  const channel = new BroadcastChannel(CHANNEL_NAME)
  // このタブで車両が動いたことがあるか。動いたタブだけが答える
  let authoritative = false
  let lastSentAt = 0
  let timer: ReturnType<typeof setTimeout> | null = null

  const send = () => {
    // 予約済みの送信があれば取り消す。呼びかけに答えた直後に、
    // 予約のほうがもう一度送ってしまうのを防ぐ
    if (timer) clearTimeout(timer)
    timer = null
    lastSentAt = Date.now()
    channel.postMessage({
      type: 'progress',
      map: liveProgressOf(useSimulation.getState().positions),
    } satisfies LiveMessage)
  }

  channel.onmessage = (event: MessageEvent<unknown>) => {
    const message = event.data
    if (!isLiveMessage(message)) return
    if (message.type === 'hello') {
      if (authoritative) send()
      return
    }
    useLiveProgress.setState({ remote: message.map })
  }

  const unsubscribe = useSimulation.subscribe((state, previous) => {
    if (state.positions === previous.positions) return
    authoritative = true
    if (timer) return
    // 間引く。最後の位置は必ず送る（止まった場所がずれない）
    const wait = Math.max(0, LIVE_INTERVAL_MS - (Date.now() - lastSentAt))
    timer = setTimeout(send, wait)
  })

  channel.postMessage({ type: 'hello' } satisfies LiveMessage)

  return () => {
    unsubscribe()
    if (timer) clearTimeout(timer)
    channel.close()
  }
}
