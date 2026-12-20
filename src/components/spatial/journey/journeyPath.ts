/**
 * 道のり（progress）の図に使う曲線の計算。平面（JourneyFigure）と
 * 立体（JourneyScene3D）が同じ曲線を見る。
 *
 * 道は奥（発地）から手前（届け先）へ曲がりながら近づく 1 本の曲線。
 * 進んだ割合を道のりの長さで測るため、曲線を折れ線に刻んで長さを持つ
 * （曲線の媒介変数のままだと、曲がりのきつい所で車が速く見える）
 */

export interface Point {
  x: number
  y: number
}

/** 図の座標系（SVG の viewBox） */
export const JOURNEY_VIEW = { width: 640, height: 260 } as const

/** 奥の発地から手前の届け先へ。S 字に曲がる 3 次ベジェ */
const CURVE: [Point, Point, Point, Point] = [
  { x: 96, y: 78 },
  { x: 300, y: 36 },
  { x: 300, y: 236 },
  { x: 540, y: 192 },
]

const SEGMENTS = 64

const bezier = (t: number): Point => {
  const [p0, p1, p2, p3] = CURVE
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  }
}

/** 曲線を刻んだ折れ線 */
export const JOURNEY_POINTS: Point[] = Array.from(
  { length: SEGMENTS + 1 },
  (_, i) => bezier(i / SEGMENTS)
)

/** 各点までの道のり（先頭は 0） */
const CUMULATIVE: number[] = JOURNEY_POINTS.reduce<number[]>((acc, p, i) => {
  if (i === 0) return [0]
  const prev = JOURNEY_POINTS[i - 1]
  return [...acc, acc[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y)]
}, [])

const TOTAL = CUMULATIVE[CUMULATIVE.length - 1]

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))

/** 道のりの割合（0〜1）に当たる点 */
export const journeyPoint = (progress: number): Point => {
  const target = clamp01(progress) * TOTAL
  const i = CUMULATIVE.findIndex((len) => len >= target)
  if (i <= 0) return JOURNEY_POINTS[0]
  const from = JOURNEY_POINTS[i - 1]
  const to = JOURNEY_POINTS[i]
  const span = CUMULATIVE[i] - CUMULATIVE[i - 1]
  const t = span === 0 ? 0 : (target - CUMULATIVE[i - 1]) / span
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
}

const toPath = (points: Point[]): string =>
  points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')

/** 道の全体 */
export const JOURNEY_PATH = toPath(JOURNEY_POINTS)

/** 発地から進んだ所までの道。進んでいなければ空文字 */
export const traveledPath = (progress: number): string => {
  const p = clamp01(progress)
  if (p === 0) return ''
  const target = p * TOTAL
  const passed = JOURNEY_POINTS.filter((_, i) => CUMULATIVE[i] < target)
  return toPath([...passed, journeyPoint(p)])
}

/** 進んだ所から届け先までの道。着いていれば空文字 */
export const remainingPath = (progress: number): string => {
  const p = clamp01(progress)
  if (p === 1) return ''
  if (p === 0) return JOURNEY_PATH
  const target = p * TOTAL
  const ahead = JOURNEY_POINTS.filter((_, i) => CUMULATIVE[i] > target)
  return toPath([journeyPoint(p), ...ahead])
}

/**
 * 奥行きに応じた大きさ。奥（発地）で小さく、手前（届け先）で大きい。
 * 画面の下へ行くほど手前、という 1 つの決まりだけで決める
 */
export const depthScale = (point: Point): number => {
  const near = point.y / JOURNEY_VIEW.height
  return 0.5 + clamp01(near)
}

/** 道幅の半分（奥行き 1 倍のとき） */
const ROAD_HALF_WIDTH = 9

/**
 * 道の面。奥で細く、手前で太い帯として閉じた形で返す。
 * 線の太さを一定にすると平らな図に見えるので、幅にも遠近を付ける
 */
export const ROAD_OUTLINE: string = (() => {
  const edges = JOURNEY_POINTS.map((p, i) => {
    const prev = JOURNEY_POINTS[Math.max(0, i - 1)]
    const next = JOURNEY_POINTS[Math.min(JOURNEY_POINTS.length - 1, i + 1)]
    const dx = next.x - prev.x
    const dy = next.y - prev.y
    const len = Math.hypot(dx, dy) || 1
    const half = ROAD_HALF_WIDTH * depthScale(p)
    // 進む向きに直角な向きへ、道幅の半分だけずらす
    const nx = (-dy / len) * half
    const ny = (dx / len) * half
    return {
      left: { x: p.x + nx, y: p.y + ny },
      right: { x: p.x - nx, y: p.y - ny },
    }
  })
  const left = edges.map((e) => e.left)
  const right = edges.map((e) => e.right).reverse()
  return `${toPath([...left, ...right])} Z`
})()

/**
 * 図の座標 1 単位あたりのワールドの長さ（立体用）。
 * 図の x はそのまま横（x）、図の y は奥行き（z）に写す（上が奥 = -z）
 */
export const JOURNEY_WORLD_UNIT = 1 / 40

/** 図の座標を、立体の地面上の [x, z] に写す（図の中心が原点） */
export const journeyWorldPoint = (point: Point): [number, number] => [
  (point.x - JOURNEY_VIEW.width / 2) * JOURNEY_WORLD_UNIT,
  (point.y - JOURNEY_VIEW.height / 2) * JOURNEY_WORLD_UNIT,
]

/** 道のりの割合の範囲（from〜to）を、立体の地面上の点列にする */
export const journeyWorldSegment = (
  from: number,
  to: number
): [number, number][] => {
  const a = clamp01(Math.min(from, to))
  const b = clamp01(Math.max(from, to))
  if (b - a <= 0) return []
  const lo = a * TOTAL
  const hi = b * TOTAL
  const inner = JOURNEY_POINTS.filter(
    (_, i) => CUMULATIVE[i] > lo && CUMULATIVE[i] < hi
  )
  return [journeyPoint(a), ...inner, journeyPoint(b)].map(journeyWorldPoint)
}

/** 立体の外接半径（道の全体が収まる円） */
export const JOURNEY_WORLD_RADIUS =
  (Math.hypot(JOURNEY_VIEW.width, JOURNEY_VIEW.height) / 2) * JOURNEY_WORLD_UNIT
