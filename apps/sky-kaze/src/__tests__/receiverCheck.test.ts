import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SHIPMENTS } from '~/data/logistics'
import {
  digitsOf,
  hasReceiverPhone,
  matchesReceiverPhone,
  phoneLast4,
  receiverAttemptsOf,
  recordReceiverMismatch,
} from '~/utils/receiverCheck'

const shipment = {
  receiver: { ...SHIPMENTS[0].receiver, phone: '052-3456-7890' },
}

describe('受け取る人の確認', () => {
  it('電話番号の下 4 桁を、区切りを除いて取り出す', () => {
    expect(phoneLast4('052-3456-7890')).toBe('7890')
    expect(phoneLast4('090 1111 2222')).toBe('2222')
  })

  it('全角数字や区切りが混ざっても数字として読む', () => {
    expect(digitsOf('７８-9０')).toBe('7890')
  })

  it('下 4 桁が合えば通す', () => {
    expect(matchesReceiverPhone(shipment, '7890')).toBe(true)
    expect(matchesReceiverPhone(shipment, '７８９０')).toBe(true)
  })

  it('違う番号・桁の足りない入力・長すぎる入力は通さない', () => {
    expect(matchesReceiverPhone(shipment, '7891')).toBe(false)
    expect(matchesReceiverPhone(shipment, '890')).toBe(false)
    expect(matchesReceiverPhone(shipment, '')).toBe(false)
    expect(matchesReceiverPhone(shipment, '34567890')).toBe(false)
  })

  it('電話番号が登録されていない届け先は、何を入れても通さない', () => {
    const noPhone = { receiver: { ...shipment.receiver, phone: '' } }
    expect(matchesReceiverPhone(noPhone, '')).toBe(false)
    expect(matchesReceiverPhone(noPhone, '0000')).toBe(false)
    expect(hasReceiverPhone(noPhone)).toBe(false)
    expect(hasReceiverPhone(shipment)).toBe(true)
  })
})

describe('間違えた回数', () => {
  beforeEach(() => {
    // テストは node 環境なので、sessionStorage を最小限で用意する
    const store = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    })
  })

  it('荷物ごとに数え、読み直しても残っている', () => {
    expect(receiverAttemptsOf('s1')).toBe(0)
    expect(recordReceiverMismatch('s1')).toBe(1)
    expect(recordReceiverMismatch('s1')).toBe(2)
    expect(recordReceiverMismatch('s2')).toBe(1)
    expect(receiverAttemptsOf('s1')).toBe(2)
    expect(receiverAttemptsOf('s2')).toBe(1)
  })

  it('壊れた保存内容は 0 回として読む', () => {
    sessionStorage.setItem('kaze-logistics-receiver-attempts', '{broken')
    expect(receiverAttemptsOf('s1')).toBe(0)
    sessionStorage.setItem('kaze-logistics-receiver-attempts', '[1,2]')
    expect(receiverAttemptsOf('s1')).toBe(0)
  })
})
