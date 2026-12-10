import { DEFAULT_ADDRESS } from './orders'

export interface SavedAddress {
  id: string
  label: string
  line: string
  note?: string
}

export interface PaymentMethod {
  id: string
  label: string
  detail: string
}

export const account = {
  name: 'Taro Yamada',
  email: 'taro@example.com',
  phone: '090-1234-5678',
  memberSince: 'March 2025',
}

export const savedAddresses: SavedAddress[] = [
  {
    id: 'home',
    label: 'Home',
    line: DEFAULT_ADDRESS,
    note: 'Apt 402 · Leave at door',
  },
  {
    id: 'work',
    label: 'Work',
    line: '2-21-1 Shibuya, Shibuya-ku, Tokyo',
    note: 'Reception, 11F',
  },
]

export const paymentMethods: PaymentMethod[] = [
  { id: 'visa', label: 'Visa ···· 4242', detail: 'Expires 08/28' },
  { id: 'paypay', label: 'PayPay', detail: 'Linked account' },
  { id: 'cash', label: 'Cash on delivery', detail: 'Pay the courier' },
]
