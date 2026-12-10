/**
 * 荷物の台帳をタブの間でそろえる。
 *
 * 追跡ページは新しいタブで開くが、台帳はタブごとのメモリにしか無い。
 * そのままだと、運行管理のタブで追加した荷物が追跡ページでは
 * 「見つかりません」になり、出発や配達も伝わらない。
 *
 * - 開いたタブは「台帳をください」と呼びかけ、開いていたタブが答える
 * - 台帳が変わったタブは、変わった台帳を全体へ知らせる
 *
 * 保存はしない（タブをすべて閉じれば種データに戻る）。運行管理のタブが
 * 動いている間、追跡ページがそれに付いて動く、という範囲に留める
 */
import { useShipments } from './shipmentStore'

import type { Shipment } from './logistics'

const CHANNEL_NAME = 'kaze-logistics-shipments'

type SyncMessage = { type: 'hello' } | { type: 'ledger'; shipments: Shipment[] }

const isSyncMessage = (data: unknown): data is SyncMessage => {
  if (typeof data !== 'object' || data === null) return false
  const type = (data as { type?: unknown }).type
  if (type === 'hello') return true
  return (
    type === 'ledger' &&
    Array.isArray((data as { shipments?: unknown }).shipments)
  )
}

/**
 * 同期を始める。戻り値で止める。
 * BroadcastChannel の無い環境では何もしない
 */
export const startShipmentSync = (): (() => void) => {
  if (typeof BroadcastChannel === 'undefined') return () => undefined

  const channel = new BroadcastChannel(CHANNEL_NAME)
  // ほかのタブから受け取って反映した台帳。これを送り返すと、
  // タブどうしで同じ台帳を投げ合い続ける
  let received: Shipment[] | null = null

  channel.onmessage = (event: MessageEvent<unknown>) => {
    const message = event.data
    if (!isSyncMessage(message)) return
    if (message.type === 'hello') {
      channel.postMessage({
        type: 'ledger',
        shipments: useShipments.getState().shipments,
      } satisfies SyncMessage)
      return
    }
    received = message.shipments
    useShipments.setState({ shipments: message.shipments })
  }

  const unsubscribe = useShipments.subscribe((state, previous) => {
    if (state.shipments === previous.shipments) return
    if (state.shipments === received) return
    channel.postMessage({
      type: 'ledger',
      shipments: state.shipments,
    } satisfies SyncMessage)
  })

  channel.postMessage({ type: 'hello' } satisfies SyncMessage)

  return () => {
    unsubscribe()
    channel.close()
  }
}
