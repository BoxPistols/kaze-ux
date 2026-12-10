import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { SHIPMENTS, type Shipment } from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import { startShipmentSync } from '~/data/shipmentSync'

const CHANNEL_NAME = 'kaze-logistics-shipments'

/** 別のタブの代わり。届いたメッセージをためる */
const openOtherTab = () => {
  const channel = new BroadcastChannel(CHANNEL_NAME)
  const inbox: unknown[] = []
  channel.onmessage = (e: MessageEvent<unknown>) => inbox.push(e.data)
  return { channel, inbox }
}

/** メッセージが届くのを待つ */
const until = async (check: () => boolean) => {
  for (let i = 0; i < 100 && !check(); i++)
    await new Promise((resolve) => setTimeout(resolve, 5))
}

const ledgers = (inbox: unknown[]): Shipment[][] =>
  inbox
    .filter(
      (m): m is { type: 'ledger'; shipments: Shipment[] } =>
        (m as { type?: string }).type === 'ledger'
    )
    .map((m) => m.shipments)

describe('台帳のタブ間同期', () => {
  let stop: () => void
  let other: ReturnType<typeof openOtherTab>

  beforeEach(() => {
    useShipments.getState().reset()
    other = openOtherTab()
    stop = startShipmentSync()
  })

  afterEach(() => {
    stop()
    other.channel.close()
  })

  it('開いたら台帳を求める', async () => {
    await until(() => other.inbox.length > 0)
    expect(other.inbox[0]).toEqual({ type: 'hello' })
  })

  it('求められたら、いまの台帳を答える', async () => {
    useShipments.getState().assign(SHIPMENTS[0].id, null)
    await until(() => ledgers(other.inbox).length > 0)
    other.inbox.length = 0

    other.channel.postMessage({ type: 'hello' })
    await until(() => ledgers(other.inbox).length > 0)
    expect(ledgers(other.inbox)[0][0].driver).toBeNull()
  })

  it('台帳が変わったら知らせる', async () => {
    useShipments.getState().deliver(SHIPMENTS[1].id, new Date())
    await until(() => ledgers(other.inbox).length > 0)
    const sent = ledgers(other.inbox)[0]
    expect(sent.find((s) => s.id === SHIPMENTS[1].id)?.status).toBe('delivered')
  })

  it('ほかのタブの台帳を受け取って反映し、送り返さない', async () => {
    await until(() => other.inbox.length > 0)
    other.inbox.length = 0
    const remote = [{ ...SHIPMENTS[0], contents: '別のタブで変えた荷物' }]

    other.channel.postMessage({ type: 'ledger', shipments: remote })
    await until(() => useShipments.getState().shipments.length === 1)
    expect(useShipments.getState().shipments[0].contents).toBe(
      '別のタブで変えた荷物'
    )
    // 受け取った台帳をそのまま投げ返すと、タブどうしで回り続ける
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(ledgers(other.inbox)).toHaveLength(0)
  })

  it('形の違うメッセージは無視する', async () => {
    const before = useShipments.getState().shipments
    other.channel.postMessage({ type: 'ledger', shipments: 'x' })
    other.channel.postMessage('hello')
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(useShipments.getState().shipments).toBe(before)
  })

  it('選択中の荷物は、ほかのタブに合わせない', async () => {
    useShipments.getState().open(SHIPMENTS[0].id)
    other.channel.postMessage({ type: 'ledger', shipments: SHIPMENTS })
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(useShipments.getState().selectedId).toBe(SHIPMENTS[0].id)
  })
})
