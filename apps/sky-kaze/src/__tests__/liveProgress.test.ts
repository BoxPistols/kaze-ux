import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  liveProgressOf,
  startLiveProgressSync,
  useLiveProgress,
  type LiveProgressMap,
} from '~/data/liveProgress'
import { useSimulation, type DriverPosition } from '~/data/simulation'

const CHANNEL_NAME = 'kaze-logistics-live'

const position = (over: Partial<DriverPosition>): DriverPosition => ({
  driverId: 'D001',
  name: 'テスト',
  position: { lat: 35, lng: 139 },
  bearing: 0,
  speed: 0,
  shipmentId: 'S001',
  status: 'moving',
  routeProgress: 0.5,
  route: [],
  eta: null,
  ...over,
})

/** 別のタブの代わり。届いたメッセージをためる */
const openOtherTab = () => {
  const channel = new BroadcastChannel(CHANNEL_NAME)
  const inbox: unknown[] = []
  channel.onmessage = (e: MessageEvent<unknown>) => inbox.push(e.data)
  return { channel, inbox }
}

const until = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i++)
    await new Promise((resolve) => setTimeout(resolve, 5))
}

const progressMaps = (inbox: unknown[]): LiveProgressMap[] =>
  inbox
    .filter(
      (m): m is { type: 'progress'; map: LiveProgressMap } =>
        (m as { type?: string }).type === 'progress'
    )
    .map((m) => m.map)

describe('liveProgressOf', () => {
  it('荷物を載せた車両だけ、荷物ごとの進み具合にする', () => {
    expect(
      liveProgressOf([
        position({ shipmentId: 'S001', routeProgress: 0.25 }),
        position({ driverId: 'D002', shipmentId: null }),
        position({
          driverId: 'D003',
          shipmentId: 'S003',
          routeProgress: 0.8,
          status: 'incident',
        }),
      ])
    ).toEqual({
      S001: { progress: 0.25, moving: true },
      S003: { progress: 0.8, moving: false },
    })
  })

  it('進み具合は 0〜1 に収める', () => {
    const map = liveProgressOf([
      position({ shipmentId: 'A', routeProgress: 1.3 }),
      position({ driverId: 'D002', shipmentId: 'B', routeProgress: -0.1 }),
    ])
    expect(map.A.progress).toBe(1)
    expect(map.B.progress).toBe(0)
  })
})

describe('進み具合のタブ間同期', () => {
  let stop: () => void
  let other: ReturnType<typeof openOtherTab>

  beforeEach(() => {
    useSimulation.getState().reset()
    useLiveProgress.setState({ remote: null })
    other = openOtherTab()
    stop = startLiveProgressSync()
  })

  afterEach(() => {
    stop()
    other.channel.close()
    useSimulation.getState().reset()
  })

  it('車両が動いていないタブは、求められても答えない', async () => {
    await until(() => other.inbox.length > 0)
    other.channel.postMessage({ type: 'hello' })
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(progressMaps(other.inbox)).toHaveLength(0)
  })

  it('車両が動いたら進み具合を知らせ、その後は求めにも答える', async () => {
    useSimulation.setState({
      positions: [position({ shipmentId: 'S009', routeProgress: 0.4 })],
    })
    await until(() => progressMaps(other.inbox).length > 0)
    expect(progressMaps(other.inbox)[0]).toEqual({
      S009: { progress: 0.4, moving: true },
    })
    other.channel.postMessage({ type: 'hello' })
    await until(() => progressMaps(other.inbox).length > 1)
    expect(progressMaps(other.inbox)).toHaveLength(2)
  })

  it('続けて動いても間引き、最後の位置は必ず送る', async () => {
    for (const routeProgress of [0.1, 0.2, 0.3]) {
      useSimulation.setState({
        positions: [position({ shipmentId: 'S009', routeProgress })],
      })
    }
    await until(() => progressMaps(other.inbox).length > 0)
    const maps = progressMaps(other.inbox)
    expect(maps).toHaveLength(1)
    expect(maps[0].S009.progress).toBe(0.3)
  })

  it('予約済みの送信がある間に求められても、二重には送らない', async () => {
    // 1 回送って「動いたタブ」にしてから、次の送信を予約させる
    useSimulation.setState({
      positions: [position({ shipmentId: 'S009', routeProgress: 0.1 })],
    })
    await until(() => progressMaps(other.inbox).length === 1)
    useSimulation.setState({
      positions: [position({ shipmentId: 'S009', routeProgress: 0.2 })],
    })
    other.channel.postMessage({ type: 'hello' })
    await until(() => progressMaps(other.inbox).length === 2)
    // 予約が残っていれば、間隔（500ms）のうちにもう 1 通届く
    await new Promise((resolve) => setTimeout(resolve, 650))
    const maps = progressMaps(other.inbox)
    expect(maps).toHaveLength(2)
    expect(maps[1].S009.progress).toBe(0.2)
  })

  it('ほかのタブから届いた進み具合を持つ', async () => {
    other.channel.postMessage({
      type: 'progress',
      map: { S001: { progress: 0.6, moving: true } },
    })
    await until(() => useLiveProgress.getState().remote !== null)
    expect(useLiveProgress.getState().remote).toEqual({
      S001: { progress: 0.6, moving: true },
    })
  })

  it('形の違うメッセージは無視する', async () => {
    other.channel.postMessage({ type: 'progress' })
    other.channel.postMessage('progress')
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(useLiveProgress.getState().remote).toBeNull()
  })
})
