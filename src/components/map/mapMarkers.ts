/**
 * 地図に置くマーカーの DOM。
 *
 * MapLibre のマーカーは React の外で組む DOM なので、テーマも sx も届かない。
 * アプリごとに手で組むと、押せる大きさ・キーボード操作・動きを減らす設定への
 * 対応が毎回抜ける。ここで一度だけ組む。
 *
 * 色は引数で受ける（地図のマーカーはブランドの色で塗るため、DS は決めない）。
 * 寸法は mapTokens が単一ソース。
 */
import { prefersReducedMotion } from '@/hooks/useReducedMotion'
import { mapMarker } from '@/themes/mapTokens'
import { motionOf } from '@/themes/motion'

/** マーカーを塗る色。地図の上に載るので、画面の明暗とは別に決める */
export interface MapMarkerPalette {
  /** 名札・対象の地 */
  surface: string
  /** 地の上の文字 */
  onSurface: string
  /** 名札の縁 */
  edge: string
  /** 名札の中の区切り */
  divider: string
  /** 対象が地図に落とす影 */
  shadow: string
  /** 異常を知らせる輪 */
  alert: string
  /** 異常のときの地 */
  alertSurface: string
  /** キーボードで選んだときの輪 */
  focus: string
}

const STYLE_ID = 'kaze-map-marker-style'
const CLASS = {
  root: 'kaze-map-marker',
  place: 'kaze-map-marker-place',
  pill: 'kaze-map-marker-pill',
  pulse: 'kaze-map-marker-pulse',
  heading: 'kaze-map-marker-heading',
  headingTip: 'kaze-map-marker-heading-tip',
  ring: 'kaze-map-marker-ring',
  icon: 'kaze-map-marker-icon',
  label: 'kaze-map-marker-label',
} as const
const FOCUS_VAR = '--kaze-map-marker-focus'
/**
 * アプリ内の「動きを減らす」（useReducedMotion）を DOM へ渡す属性。
 * OS の設定は CSS の media query が受けるが、アプリ内の設定は CSS から
 * 見えないので、この属性で同じ止め方をする
 */
const REDUCED_ATTR = 'data-reduced-motion'
/** 開いた名札の左右の余白（点の側を少し詰める） */
const PILL_PADDING = '0 8px 0 5px'
const MONO_FONT = "'JetBrains Mono', monospace"
const CENTER = mapMarker.size / 2
/** 24px 枠の絵を輪の内側に収める倍率と位置 */
const ICON_SCALE = 0.75
const ICON_OFFSET = CENTER - (24 * ICON_SCALE) / 2

/**
 * マーカー共通の CSS を 1 度だけ入れる。
 * 動きを減らす設定では輪の広がりと矢じりの回転を止める
 * （インラインの style では media query を書けない）
 */
const ensureStyle = (doc: Document) => {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
    @keyframes ${CLASS.pulse} {
      0% { r: ${mapMarker.pulse.from}; opacity: 0.6; }
      100% { r: ${mapMarker.pulse.to}; opacity: 0; }
    }
    .${CLASS.root}:focus-visible {
      outline: 2px solid var(${FOCUS_VAR});
      outline-offset: 2px;
      border-radius: 9999px;
    }
    .${CLASS.place}:focus-visible { outline: none; }
    .${CLASS.place}:focus-visible > .${CLASS.pill} {
      outline: 2px solid var(${FOCUS_VAR});
      outline-offset: 2px;
    }
    .${CLASS.pulse} {
      animation: ${CLASS.pulse} ${mapMarker.pulse.duration}ms ease-out infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .${CLASS.pulse} { animation: none; opacity: 0.6; }
      .${CLASS.heading} { transition: none !important; }
    }
    .${CLASS.root}[${REDUCED_ATTR}='true'] .${CLASS.pulse} {
      animation: none; opacity: 0.6;
    }
    .${CLASS.root}[${REDUCED_ATTR}='true'] .${CLASS.heading} {
      transition: none !important;
    }
  `
  doc.head.appendChild(style)
}

/** クリックと Enter / Space の両方で同じ動きをさせる */
const bindActivate = (el: HTMLElement, onActivate: () => void) => {
  el.addEventListener('click', (e) => {
    // 地図そのもののクリック（選択解除）へ伝えない
    e.stopPropagation()
    onActivate()
  })
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    e.stopPropagation()
    onActivate()
  })
}

export interface PlaceMarkerOptions {
  /** 名札に出す短い名前（都市名など） */
  label: string
  /** 種類を示す点の色 */
  color: string
  /** 読み上げ用の名前 */
  ariaLabel: string
  palette: MapMarkerPalette
  /**
   * 押した・Enter / Space を押したとき。
   * MapLibre の popup を付ける場合は渡さない（開閉は MapLibre が受け持ち、
   * ここで受けると地図へクリックが伝わらず popup が開かない）
   */
  onActivate?: () => void
}

/**
 * 読み上げ名を付け直す口。
 * MapLibre は addTo のときに aria-label を「Map marker」で上書きするので、
 * 地図に置いたあとに呼ぶ（呼ばないと、どのマーカーも同じ名前で読まれる）
 */
type RestoreLabel = () => void

export interface PlaceMarker {
  element: HTMLDivElement
  restoreLabel: RestoreLabel
  /** 名札に添える数。空文字で隠す */
  setCount: (text: string) => void
  /**
   * 畳む（点だけにする）。近くの名札と重なるときに使う。
   * 畳んでも押せる領域と読み上げ名は変わらない
   */
  setCompact: (compact: boolean) => void
  /** 畳んでいないときの名札の幅（px）。重なりの判定に使う */
  fullWidth: () => number
}

/**
 * 名札の見た目の下端から、押せる領域の下端までの余白。
 * 地図に anchor: 'bottom' で置くとき、この分だけ下げると名札の位置が合う
 */
export const PLACE_MARKER_INSET = (mapMarker.size - mapMarker.placeHeight) / 2

/**
 * 場所（拠点など）の名札。「点 + 名前 + 数」。
 * 丸の中に略号を詰めると読めないので、名前はそのまま出す
 */
export const createPlaceMarker = ({
  label,
  color,
  ariaLabel,
  palette,
  onActivate,
}: PlaceMarkerOptions): PlaceMarker => {
  ensureStyle(document)
  // 外側は押せる領域（44px）、内側が見た目の名札。
  // 名札そのものを太らせると地図を隠すので、透明な領域だけを広げる
  const element = document.createElement('div')
  element.className = `${CLASS.root} ${CLASS.place}`
  element.style.cssText = `
    display:flex;align-items:center;justify-content:center;cursor:pointer;
    min-width:${mapMarker.size}px;min-height:${mapMarker.size}px;
  `
  element.style.setProperty(FOCUS_VAR, palette.focus)
  const pill = document.createElement('span')
  pill.className = CLASS.pill
  pill.style.cssText = `
    display:flex;align-items:center;gap:5px;box-sizing:border-box;
    height:${mapMarker.placeHeight}px;padding:${PILL_PADDING};
    border-radius:9999px;white-space:nowrap;
    font-size:${mapMarker.labelFontSize}px;font-weight:700;
  `
  pill.style.background = palette.surface
  pill.style.color = palette.onSurface
  pill.style.border = `1px solid ${palette.edge}`
  const dot = document.createElement('span')
  dot.style.cssText = `
    width:8px;height:8px;border-radius:50%;background:${color};flex-shrink:0;
  `
  const count = document.createElement('span')
  count.style.cssText = `
    display:none;font-family:${MONO_FONT};font-weight:400;
    padding-left:5px;border-left:1px solid ${palette.divider};
  `
  const name = document.createElement('span')
  name.textContent = label
  pill.append(dot, name, count)
  element.appendChild(pill)
  element.setAttribute('role', 'button')
  // popup の有無に関わらず Tab で届くようにする
  element.tabIndex = 0
  const restoreLabel = () => element.setAttribute('aria-label', ariaLabel)
  restoreLabel()
  if (onActivate) bindActivate(element, onActivate)

  let compact = false
  let countText = ''
  let width = 0
  // 畳んだ見た目と開いた見た目を、いまの状態に合わせて当てる
  const apply = (asCompact: boolean) => {
    name.style.display = asCompact ? 'none' : 'inline'
    count.style.display = !asCompact && countText ? 'inline' : 'none'
    pill.style.padding = asCompact ? '0' : PILL_PADDING
    pill.style.width = asCompact ? `${mapMarker.placeHeight}px` : ''
    pill.style.justifyContent = asCompact ? 'center' : ''
  }
  // 幅は開いた見た目で測る。畳んでいる間も、開いたときの幅が要る
  const measure = () => {
    if (compact) apply(false)
    width = pill.offsetWidth
    if (compact) apply(true)
  }
  const setCount = (text: string) => {
    countText = text
    count.textContent = text
    apply(compact)
    measure()
  }
  const setCompact = (next: boolean) => {
    if (next === compact) return
    compact = next
    apply(compact)
  }
  const fullWidth = () => {
    if (width === 0) measure()
    return width
  }
  apply(false)
  return { element, restoreLabel, setCount, setCompact, fullWidth }
}

/** 動く対象のいまの見た目 */
export interface VehicleMarkerState {
  /** 状態の色（輪・絵・名札の縁） */
  color: string
  /** 選ばれている。輪を太くする */
  selected: boolean
  /** 異常がある。輪を広げて知らせる */
  alert: boolean
  /** 進む向き（度、北が 0）。止まっているときは null */
  heading: number | null
}

export interface VehicleMarkerOptions {
  /** 名札に出す短い名前 */
  label: string
  /** 読み上げ用の名前 */
  ariaLabel: string
  /** 24px 枠の絵の path */
  iconPath: string
  palette: MapMarkerPalette
  state: VehicleMarkerState
  /** 押した・Enter / Space を押したとき */
  onActivate: () => void
  /**
   * 動きを減らすか。React 側の useReducedMotion() の値を渡す
   * （OS とアプリ内の設定の OR）。省略時は OS の設定だけを見る
   */
  reducedMotion?: boolean
}

export interface VehicleMarker {
  element: HTMLDivElement
  restoreLabel: RestoreLabel
  update: (state: VehicleMarkerState) => void
  /** 名前を隠して丸だけにする。車両が集まって名前が重なるときに使う */
  setCompact: (compact: boolean) => void
  /** 名前の札の幅（px）。重なりの判定に使う */
  labelWidth: () => number
  /** 動きを減らす設定の変更を渡す（useReducedMotion() の値） */
  setReducedMotion: (reduced: boolean) => void
}

/** 車両の名前の札が、丸の下へはみ出す量（px） */
const VEHICLE_LABEL_DROP = 12
/** 車両の名前の札の行の高さ（px）。地図の CSS に左右されないよう明示する */
const VEHICLE_LABEL_LINE = 20
/** 車両の名前の札の高さ（px）。1 行 + 上下の余白（1px）と縁（1px） */
const VEHICLE_LABEL_HEIGHT = VEHICLE_LABEL_LINE + 4
/**
 * 車両の名前の札の位置。マーカーの中心からのずれと高さ。
 * 幅は名前で変わるので VehicleMarker.labelWidth() で測る
 */
export const VEHICLE_LABEL_BOX = {
  height: VEHICLE_LABEL_HEIGHT,
  offsetY: mapMarker.size / 2 + VEHICLE_LABEL_DROP - VEHICLE_LABEL_HEIGHT / 2,
} as const
/**
 * 車両マーカーが実際に見えている範囲（丸 + 下の名前）。
 * 中心からのずれと大きさ。名札の間引きで「どかせる相手」として渡す
 */
export const VEHICLE_MARKER_FOOTPRINT = {
  width: mapMarker.size,
  height: mapMarker.ring + mapMarker.size / 2 + VEHICLE_LABEL_DROP,
  offsetY: (mapMarker.size / 2 + VEHICLE_LABEL_DROP - mapMarker.ring) / 2,
} as const

/**
 * 動く対象（車両など）のマーカー。「輪 + 絵 + 名札」。
 * 絵は回さない（逆さの車両は読めない）。進む向きは輪の外の矢じりだけで示す
 */
export const createVehicleMarker = ({
  label,
  ariaLabel,
  iconPath,
  palette,
  state,
  onActivate,
  reducedMotion = prefersReducedMotion(),
}: VehicleMarkerOptions): VehicleMarker => {
  ensureStyle(document)
  const size = mapMarker.size
  const element = document.createElement('div')
  element.className = CLASS.root
  // position は指定しない。MapLibre がマーカーを absolute で置くので、
  // relative で上書きすると後ろのマーカーが 1 つ分ずつ下へずれる
  element.style.cssText = `width:${size}px;height:${size}px;cursor:pointer;`
  element.style.setProperty(FOCUS_VAR, palette.focus)
  element.setAttribute('role', 'button')
  const restoreLabel = () => element.setAttribute('aria-label', ariaLabel)
  restoreLabel()
  element.tabIndex = 0
  const setReducedMotion = (reduced: boolean) =>
    element.setAttribute(REDUCED_ATTR, String(reduced))
  setReducedMotion(reducedMotion)

  element.innerHTML = `
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"
      aria-hidden="true">
      <circle class="${CLASS.pulse}" cx="${CENTER}" cy="${CENTER}"
        r="${mapMarker.pulse.from}" fill="none"
        stroke-width="2" style="display:none;" />
      <g class="${CLASS.heading}" style="display:none;
        transform-origin:${CENTER}px ${CENTER}px;
        transition:${motionOf(['transform'], 'macro', 'enter')};">
        <path class="${CLASS.headingTip}"
          d="M${CENTER} 1 L${CENTER + 5} 8 L${CENTER - 5} 8 Z" />
      </g>
      <circle class="${CLASS.ring}" cx="${CENTER}" cy="${CENTER}"
        r="${mapMarker.ring}" opacity="0.95" />
      <g transform="translate(${ICON_OFFSET}, ${ICON_OFFSET}) scale(${ICON_SCALE})">
        <path class="${CLASS.icon}" />
      </g>
    </svg>
  `
  // 上の HTML に入れるのは DS の定数だけ。呼び出し側から受けた値
  // （色・絵の path・名前）は文字列として差し込まず、属性と style で入れる
  const svg = element.querySelector('svg')
  if (svg) svg.style.filter = `drop-shadow(0 3px 4px ${palette.shadow})`
  element
    .querySelector(`.${CLASS.pulse}`)
    ?.setAttribute('stroke', palette.alert)
  element.querySelector(`.${CLASS.icon}`)?.setAttribute('d', iconPath)
  const labelEl = document.createElement('div')
  labelEl.className = CLASS.label
  labelEl.style.cssText = `
    position:absolute;bottom:-${VEHICLE_LABEL_DROP}px;left:50%;transform:translateX(-50%);
    background:${palette.surface};color:${palette.onSurface};
    font-size:${mapMarker.labelFontSize}px;font-weight:700;
    line-height:${VEHICLE_LABEL_LINE}px;
    font-family:${MONO_FONT};padding:1px 5px;border-radius:3px;
    white-space:nowrap;border:1px solid;pointer-events:none;
  `
  labelEl.textContent = label
  element.appendChild(labelEl)

  const pulse = element.querySelector<SVGCircleElement>(`.${CLASS.pulse}`)
  const heading = element.querySelector<SVGGElement>(`.${CLASS.heading}`)
  const tip = element.querySelector(`.${CLASS.headingTip}`)
  const ring = element.querySelector(`.${CLASS.ring}`)
  const icon = element.querySelector(`.${CLASS.icon}`)

  const update = (next: VehicleMarkerState) => {
    ring?.setAttribute('stroke', next.color)
    ring?.setAttribute(
      'stroke-width',
      String(
        next.selected ? mapMarker.stroke.selected : mapMarker.stroke.normal
      )
    )
    ring?.setAttribute(
      'fill',
      next.alert ? palette.alertSurface : palette.surface
    )
    icon?.setAttribute('fill', next.color)
    tip?.setAttribute('fill', next.color)
    labelEl.style.borderColor = next.color
    element.setAttribute('aria-pressed', String(next.selected))
    if (pulse) pulse.style.display = next.alert ? 'block' : 'none'
    if (heading) {
      heading.style.display = next.heading === null ? 'none' : 'block'
      if (next.heading !== null) {
        heading.style.transform = `rotate(${Math.round(next.heading)}deg)`
      }
    }
  }
  update(state)
  bindActivate(element, onActivate)

  let compact = false
  const setCompact = (next: boolean) => {
    if (next === compact) return
    compact = next
    // 読み上げ名は aria-label にあるので、見た目だけ隠す
    labelEl.style.visibility = compact ? 'hidden' : 'visible'
  }
  // 地図に載る前は 0 が返るので、測れるまで測り直す
  let width = 0
  const labelWidth = () => {
    if (width === 0) width = labelEl.offsetWidth
    return width
  }
  return {
    element,
    restoreLabel,
    update,
    setCompact,
    labelWidth,
    setReducedMotion,
  }
}
