/**
 * 受け取る人の確認
 *
 * 追跡ページは番号を知っていれば誰でも開ける。見るだけならそれでよいが、
 * 受け取り方法の変更（置き配など）は他人にされると荷物が失われかねない。
 * 変更の前に、届け先の電話番号の下 4 桁を尋ねる。
 *
 * ここでの照合はブラウザ内で完結するデモ用。本番ではサーバーで照合し、
 * 試行回数もサーバーで数える（ブラウザ側の制限は消せば戻せる）
 */
import type { Shipment } from '~/data/logistics'

/** 何回まで入力を受け付けるか */
export const RECEIVER_CHECK_MAX_ATTEMPTS = 5

export const RECEIVER_CHECK_DIGITS = 4

const STORAGE_KEY = 'kaze-logistics-receiver-verified'

/** 全角数字を半角にし、数字以外（ハイフン・空白）を落とす */
export const digitsOf = (value: string): string =>
  value
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\D/g, '')

export const phoneLast4 = (phone: string): string =>
  digitsOf(phone).slice(-RECEIVER_CHECK_DIGITS)

/** 照合に使える電話番号が届け先に登録されているか */
export const hasReceiverPhone = (
  shipment: Pick<Shipment, 'receiver'>
): boolean =>
  phoneLast4(shipment.receiver.phone).length === RECEIVER_CHECK_DIGITS

/** 入力が届け先の電話番号の下 4 桁と合うか。桁が足りない入力は合わない */
export const matchesReceiverPhone = (
  shipment: Pick<Shipment, 'receiver'>,
  input: string
): boolean => {
  const digits = digitsOf(input)
  const expected = phoneLast4(shipment.receiver.phone)
  return (
    digits.length === RECEIVER_CHECK_DIGITS &&
    expected.length === RECEIVER_CHECK_DIGITS &&
    digits === expected
  )
}

const readVerified = (): string[] => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : []
  } catch {
    return []
  }
}

/** このタブで確認済みか。タブを閉じると忘れる（共用の端末に残さない） */
export const isReceiverVerified = (shipmentId: string): boolean =>
  readVerified().includes(shipmentId)

export const rememberReceiverVerified = (shipmentId: string): void => {
  try {
    const next = Array.from(new Set([...readVerified(), shipmentId]))
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 保存できなくても、開いている間は確認済みとして扱える
  }
}

const ATTEMPTS_KEY = 'kaze-logistics-receiver-attempts'

const readAttempts = (): Record<string, number> => {
  try {
    const raw = sessionStorage.getItem(ATTEMPTS_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return {}
    const out: Record<string, number> = {}
    for (const [id, n] of Object.entries(parsed)) {
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[id] = n
    }
    return out
  } catch {
    return {}
  }
}

/** この荷物で、これまでに何回間違えたか。画面を移っても数え続ける */
export const receiverAttemptsOf = (shipmentId: string): number =>
  readAttempts()[shipmentId] ?? 0

/** 間違いを 1 回数えて、数えた後の回数を返す */
export const recordReceiverMismatch = (shipmentId: string): number => {
  const all = readAttempts()
  const next = (all[shipmentId] ?? 0) + 1
  try {
    sessionStorage.setItem(
      ATTEMPTS_KEY,
      JSON.stringify({ ...all, [shipmentId]: next })
    )
  } catch {
    // 保存できなくても、開いている画面の中では数え続ける
  }
  return next
}
