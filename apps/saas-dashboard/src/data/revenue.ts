import dayjs from 'dayjs'

export type RevenuePoint = {
  /** 月初の日付（YYYY-MM-01） */
  month: string
  /** 軸に出す月名 */
  label: string
  revenue: number
  target: number
}

// 直近 12 か月ぶん。最後が今月（進行中なので目標に届いていない）
const REVENUE = [
  4_800_000, 5_400_000, 5_100_000, 6_600_000, 5_200_000, 7_200_000, 5_900_000,
  6_800_000, 7_400_000, 8_100_000, 8_900_000, 6_300_000,
]
const TARGET = [
  5_000_000, 5_000_000, 5_500_000, 5_500_000, 6_000_000, 6_000_000, 6_500_000,
  6_500_000, 7_000_000, 7_500_000, 8_000_000, 8_500_000,
]

export const revenueSeries: RevenuePoint[] = REVENUE.map((revenue, i) => {
  const month = dayjs()
    .startOf('month')
    .subtract(REVENUE.length - 1 - i, 'month')
  return {
    month: month.format('YYYY-MM-DD'),
    label: month.format('MMM'),
    revenue,
    target: TARGET[i],
  }
})
