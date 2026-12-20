/**
 * デザイントークン Export スクリプト
 *
 * MUI テーマ定義から W3C Design Tokens Community Group (DTCG) 形式の
 * JSON ファイルを生成する。Figma Variables REST API や
 * DTCG 対応プラグインで直接インポート可能。
 *
 * 使い方: pnpm export-tokens
 * 出力先: design-tokens/tokens.json (light + dark)
 */

import {
  writeFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  createLightThemeColors,
  createDarkThemeColors,
} from '../src/themes/colorToken'
import {
  mapCamera,
  mapColumn,
  mapGround,
  mapHillshadeShadow,
  mapMarker,
  mapMotion,
  mapRoute,
  mapZoom,
} from '../src/themes/mapTokens'
import {
  spatialBreakpoint,
  spatialCamera,
  spatialDecor,
  spatialDepth,
  spatialEmphasis,
  spatialHit,
  spatialInertia,
  spatialInput,
  spatialKeymap,
  spatialLabel,
  spatialLight,
  spatialMaterial,
  spatialMotion,
  spatialShade,
  spatialShadow,
  spatialTier,
  spatialWorld,
} from '../src/themes/spatialTokens'

import type { ColorSet, ThemeColors } from '../src/themes/colorToken'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUTPUT_DIR = resolve(__dirname, '..', 'design-tokens')

// 色は colorToken.ts が単一ソース。ここで値を書き写すと必ず同期が切れる
// （実際、以前の手書き定義は dark.success を #7cd07f、実テーマは #6dce72 だった）
const toExportShape = (c: ThemeColors) => {
  const set = (cs: ColorSet) => ({
    main: cs.main,
    dark: cs.dark,
    light: cs.light,
    lighter: cs.lighter,
    contrastText: cs.contrastText,
    // `light` の塗り面に乗せる前景色。contrastText は main 基準なので別枠で出す
    onLight: cs.onLight,
    // 前景（文字・アイコン）として使う色。Figma 側でも面と前景を区別する
    textContrast: cs.textContrast ?? cs.main,
  })
  return {
    primary: set(c.primary),
    secondary: set(c.secondary),
    success: set(c.success),
    info: set(c.info),
    warning: set(c.warning),
    error: set(c.error),
    text: {
      primary: c.text.primary,
      secondary: c.text.secondary,
      disabled: c.text.disabled,
    },
    background: { default: c.background.default, paper: c.background.paper },
    divider: c.divider,
  }
}

const lightSource = createLightThemeColors('kaze')
const lightColors = toExportShape(lightSource)
const darkColors = toExportShape(createDarkThemeColors('kaze'))
const grey = lightSource.grey

// typography.ts
const baseFontSize = 14
const pxToRem = (px: number) =>
  `${Number.parseFloat((px / baseFontSize).toFixed(2))}rem`

const fontSizes = {
  displayLarge: { value: pxToRem(32), px: 32 },
  displayMedium: { value: pxToRem(28), px: 28 },
  displaySmall: { value: pxToRem(24), px: 24 },
  xxl: { value: pxToRem(22), px: 22 },
  xl: { value: pxToRem(20), px: 20 },
  lg: { value: pxToRem(18), px: 18 },
  ml: { value: pxToRem(16), px: 16 },
  md: { value: pxToRem(14), px: 14 },
  sm: { value: pxToRem(12), px: 12 },
  xs: { value: pxToRem(10), px: 10 },
}

// T02: 文字の太さは 400 と 700 だけ。テーマ（typography.ts）も 2 値に寄せている。
// light（300）と medium（500）を配っていたため、トークンを引く側（MCP 経由の
// アプリ）には中間の太さも使ってよい値に見えていた
const fontWeights = { regular: 400, bold: 700 }

const fontFamily =
  'Inter, "Noto Sans JP", system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif'

// theme.ts
const spacingBase = 4 // px
const borderRadiusBase = 8 // px

const shadows = [
  'none',
  '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
  '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)',
  '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
  '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
  '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
  '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
]

// breakpoints.ts
const breakpoints = { mobile: 0, tablet: 768, laptop: 1366, desktop: 1920 }
const containerMaxWidth = { standard: 1280, narrow: 960, wide: 1600 }

// --- DTCG トークン構築 ---

type TokenValue = {
  $value: string | number | boolean
  $type: string
  $description?: string
}
// $description（グループの説明）も同じ階層に置けるようにする
type TokenGroup = {
  [key: string]: TokenValue | TokenGroup | string | undefined
}

const colorToken = (value: string, description?: string): TokenValue => ({
  $value: value,
  $type: 'color',
  ...(description ? { $description: description } : {}),
})

const dimensionToken = (
  value: string | number,
  description?: string
): TokenValue => ({
  $value: typeof value === 'number' ? `${value}px` : value,
  $type: 'dimension',
  ...(description ? { $description: description } : {}),
})

const buildColorTokens = (colors: typeof lightColors): TokenGroup => {
  const result: TokenGroup = {}

  for (const [group, values] of Object.entries(colors)) {
    if (typeof values === 'string') {
      result[group] = colorToken(values)
    } else {
      const groupTokens: TokenGroup = {}
      for (const [key, val] of Object.entries(values)) {
        groupTokens[key] = colorToken(val as string)
      }
      result[group] = groupTokens
    }
  }

  // グレースケール
  const greyTokens: TokenGroup = {}
  for (const [shade, val] of Object.entries(grey)) {
    greyTokens[shade] = colorToken(val)
  }
  result.grey = greyTokens

  return result
}

const buildTypographyTokens = (): TokenGroup => {
  const sizes: TokenGroup = {}
  for (const [name, data] of Object.entries(fontSizes)) {
    sizes[name] = dimensionToken(`${data.px}px`, `${data.value}`)
  }

  const weights: TokenGroup = {}
  for (const [name, val] of Object.entries(fontWeights)) {
    weights[name] = { $value: val, $type: 'fontWeight' }
  }

  return {
    fontFamily: { $value: fontFamily, $type: 'fontFamily' },
    fontSize: sizes,
    fontWeight: weights,
    lineHeight: {
      large: { $value: 1.8, $type: 'number' },
      medium: { $value: 1.6, $type: 'number' },
      small: { $value: 1.4, $type: 'number' },
    },
    baseFontSize: dimensionToken(`${baseFontSize}px`, '1rem = 14px'),
  }
}

const buildSpacingTokens = (): TokenGroup => {
  const result: TokenGroup = {}
  const multipliers = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24]
  for (const m of multipliers) {
    const px = spacingBase * m
    result[String(m).replace('.', '_')] = dimensionToken(
      `${px}px`,
      `spacing(${m})`
    )
  }
  return result
}

const buildBorderRadiusTokens = (): TokenGroup => ({
  xs: dimensionToken('4px', 'Chip, Badge'),
  sm: dimensionToken('6px', 'Button, Menu, Tooltip'),
  md: dimensionToken(`${borderRadiusBase}px`, 'Default (IconButton, Skeleton)'),
  lg: dimensionToken('10px', 'Alert'),
  xl: dimensionToken('12px', 'Card, Paper, TableContainer'),
  '2xl': dimensionToken('16px', 'Dialog'),
  full: dimensionToken('9999px', '完全な丸'),
})

const buildShadowTokens = (): TokenGroup => {
  const result: TokenGroup = {}
  const names = ['none', 'xs', 'sm', 'md', 'lg', 'xl', '2xl']
  for (let i = 0; i < names.length; i++) {
    result[names[i]] = { $value: shadows[i], $type: 'shadow' }
  }
  return result
}

const buildBreakpointTokens = (): TokenGroup => {
  const result: TokenGroup = {}
  for (const [name, val] of Object.entries(breakpoints)) {
    result[name] = dimensionToken(`${val}px`)
  }
  return result
}

const buildContainerTokens = (): TokenGroup => {
  const result: TokenGroup = {}
  for (const [name, val] of Object.entries(containerMaxWidth)) {
    result[name] = dimensionToken(`${val}px`)
  }
  return result
}

// --- コンポーネント Controls 抽出 ---

interface ControlDef {
  type: 'select' | 'boolean' | 'text' | 'number' | 'radio'
  options?: string[]
  description?: string
}

/**
 * 開始位置からブレースの対応を数えてブロック全体を抽出する
 */
const extractBraceBlock = (text: string, startIdx: number): string | null => {
  let depth = 0
  let started = false
  for (let i = startIdx; i < text.length; i++) {
    if (text[i] === '{') {
      depth++
      started = true
    } else if (text[i] === '}') {
      depth--
      if (started && depth === 0) {
        return text.slice(startIdx, i + 1)
      }
    }
  }
  return null
}

/**
 * ストーリーファイルから argTypes を抽出する
 */
const parseArgTypesFromFile = (
  filePath: string
): Record<string, ControlDef> | null => {
  const content = readFileSync(filePath, 'utf-8')

  const argTypesIdx = content.indexOf('argTypes:')
  if (argTypesIdx === -1) return null

  const braceStart = content.indexOf('{', argTypesIdx)
  if (braceStart === -1) return null

  const block = extractBraceBlock(content, braceStart)
  if (!block) return null

  const controls: Record<string, ControlDef> = {}

  const propStartRegex = /(\w+)\s*:\s*\{/g
  let match: RegExpExecArray | null

  while ((match = propStartRegex.exec(block)) !== null) {
    const propName = match[0].startsWith('{') ? null : match[1]
    if (!propName) continue

    const propBlock = extractBraceBlock(
      block,
      match.index + match[0].length - 1
    )
    if (!propBlock) continue

    // ハイフンを含む control 名 (inline-radio / inline-check / multi-select) を
    // 取りこぼさない。`(\w+)` にしていたため EmptyState.size が丸ごと
    // 落ちていた。**エラーにならず、トークンが 1 つ静かに減るだけ**なので
    // 生成物を突き合わせるまで気づけない
    const controlMatch = propBlock.match(/control:\s*['"]([\w-]+)['"]/)
    if (!controlMatch) continue

    // inline- は表示形態の違いで、値の性質は同じ
    const controlType = controlMatch[1].replace(
      /^inline-/,
      ''
    ) as ControlDef['type']
    const def: ControlDef = { type: controlType }

    const optionsMatch = propBlock.match(/options:\s*\[([\s\S]*?)\]/)
    if (optionsMatch) {
      def.options = optionsMatch[1]
        .split(',')
        .map((s) => s.trim().replace(/['"]/g, ''))
        .filter(Boolean)
    }

    const descMatch = propBlock.match(/description:\s*['"]([^'"]+)['"]/)
    if (descMatch) def.description = descMatch[1]

    controls[propName] = def
  }

  return Object.keys(controls).length > 0 ? controls : null
}

/**
 * ストーリーファイルからコンポーネント名を抽出
 */
const extractComponentName = (filePath: string): string => {
  const content = readFileSync(filePath, 'utf-8')
  const titleMatch = content.match(/title:\s*['"]([^'"]+)['"]/)
  if (titleMatch) {
    const parts = titleMatch[1].split('/')
    return parts[parts.length - 1]
  }
  const fileName = filePath.split('/').pop() ?? ''
  return fileName.replace('.stories.tsx', '').replace('.stories.ts', '')
}

/**
 * ディレクトリを再帰走査して *.stories.tsx を収集
 */
const findStoryFiles = (dir: string): string[] => {
  const results: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      results.push(...findStoryFiles(full))
    } else if (
      entry.endsWith('.stories.tsx') ||
      entry.endsWith('.stories.ts')
    ) {
      results.push(full)
    }
  }
  return results
}

/**
 * コンポーネント Controls をトークン形式に変換
 */
const buildComponentTokens = (): TokenGroup => {
  const storiesDir = resolve(__dirname, '..', 'src', 'stories', '04-Components')
  const storyFiles = findStoryFiles(storiesDir)
  const result: TokenGroup = {}
  let totalProps = 0

  for (const file of storyFiles) {
    const controls = parseArgTypesFromFile(file)
    if (!controls) continue

    const componentName = extractComponentName(file)
    const componentKey =
      componentName.charAt(0).toLowerCase() + componentName.slice(1)
    const componentGroup: TokenGroup = {}

    for (const [propName, def] of Object.entries(controls)) {
      if (def.type === 'select' || def.type === 'radio') {
        if (def.options) {
          const optionsGroup: TokenGroup = {}
          for (const opt of def.options) {
            optionsGroup[opt] = {
              $value: opt,
              $type: 'other',
            }
          }
          componentGroup[propName] = {
            $description: `${def.options.length} options: ${def.options.join(', ')}`,
            ...optionsGroup,
          } as TokenGroup
          totalProps++
        }
      } else if (def.type === 'boolean') {
        componentGroup[propName] = {
          $value: false,
          $type: 'boolean',
          $description: def.description ?? `${componentName}.${propName}`,
        }
        totalProps++
      } else if (def.type === 'text') {
        componentGroup[propName] = {
          $value: '',
          $type: 'string',
          $description: def.description ?? `${componentName}.${propName}`,
        }
        totalProps++
      } else if (def.type === 'number') {
        componentGroup[propName] = {
          $value: 0,
          $type: 'number',
          $description: def.description ?? `${componentName}.${propName}`,
        }
        totalProps++
      }
    }

    if (Object.keys(componentGroup).length > 0) {
      result[componentKey] = componentGroup
    }
  }

  console.log(
    `  - Components: ${Object.keys(result).length} components, ${totalProps} props`
  )
  return result
}

// --- メイン出力 ---

// 地図と立体表示。mapTokens.ts が単一ソース
const buildMapTokens = (): TokenGroup => {
  const num = (value: number, description: string): TokenValue => ({
    $value: value,
    $type: 'number',
    $description: description,
  })
  const ms = (value: number, description: string): TokenValue => ({
    $value: `${value}ms`,
    $type: 'duration',
    $description: description,
  })
  return {
    ground: {
      light: colorToken(mapGround.light, 'タイルの下に敷く地の色（light）'),
      dark: colorToken(mapGround.dark, 'タイルの下に敷く地の色（dark）'),
    },
    hillshadeShadow: {
      light: colorToken(mapHillshadeShadow.light, '起伏の陰の色（light）'),
      dark: colorToken(mapHillshadeShadow.dark, '起伏の陰の色（dark）'),
    },
    camera: {
      flat: {
        pitch: num(mapCamera.flat.pitch, '真上から。既定の視点'),
        bearing: num(mapCamera.flat.bearing, '北が上'),
      },
      tilted: {
        pitch: num(mapCamera.tilted.pitch, '立体表示の見下ろす角度'),
        bearing: num(mapCamera.tilted.bearing, '立体表示の向き'),
      },
    },
    zoom: {
      region: num(mapZoom.region, '全体を見渡す'),
      focus: num(mapZoom.focus, '1 つの対象へ寄る'),
      min: num(mapZoom.min, 'これより引かせない下限'),
    },
    motion: {
      focus: ms(mapMotion.focus, '選んだ対象へ寄る'),
      tilt: ms(mapMotion.tilt, '真上と立体を切り替える'),
      follow: ms(mapMotion.follow, '動く対象にカメラが付いていく 1 回分'),
      rise: ms(mapMotion.rise, '柱が立ち上がる（沈む）'),
      dashFrame: ms(mapMotion.dashFrame, '残りの経路の破線を 1 コマ進める'),
    },
    route: {
      traveled: {
        width: num(mapRoute.traveled.width, '進んだ区間の線の太さ'),
        opacity: num(mapRoute.traveled.opacity, '進んだ区間の濃さ'),
      },
      remaining: {
        width: num(mapRoute.remaining.width, 'これから進む区間の線の太さ'),
        opacity: num(mapRoute.remaining.opacity, 'これから進む区間の濃さ'),
      },
      glow: {
        width: num(mapRoute.glow.width, '進んだ区間の下に敷くにじみの太さ'),
        opacity: num(mapRoute.glow.opacity, 'にじみの濃さ'),
        blur: num(mapRoute.glow.blur, 'にじみのぼかし'),
      },
    },
    column: {
      opacity: num(mapColumn.opacity, '量を高さで示す柱の濃さ'),
      footprint: {
        radiusKm: num(mapColumn.footprint.radiusKm, '柱の足元の半径（km）'),
        baseM: num(mapColumn.footprint.baseM, '0 件でも残す台座の高さ（m）'),
        stepM: num(mapColumn.footprint.stepM, '1 件ぶんの高さ（m）'),
      },
    },
    marker: {
      size: dimensionToken(mapMarker.size, '対象のマーカー。指で押せる大きさ'),
      stackGap: dimensionToken(
        mapMarker.stackGap,
        '同じ場所に重なる対象をずらす間隔'
      ),
      ring: dimensionToken(mapMarker.ring, '対象を囲む輪の半径'),
      strokeNormal: num(mapMarker.stroke.normal, '輪の太さ'),
      strokeSelected: num(
        mapMarker.stroke.selected,
        '選んだ対象の輪の太さ。色に頼らず見分ける'
      ),
      pulseDuration: ms(mapMarker.pulse.duration, '異常を知らせる輪の 1 周'),
      placeHeight: dimensionToken(
        mapMarker.placeHeight,
        '場所の名札の見た目の高さ'
      ),
      declutterGap: dimensionToken(
        mapMarker.declutterGap,
        '名札どうしに最低限あける間隔'
      ),
      labelFontSize: dimensionToken(mapMarker.labelFontSize, '名札の文字'),
    },
  }
}

// 空間（3D）。spatialTokens.ts が単一ソース。
// 色はパレットや地図の色への別名参照（{color.light.…}）にして、値を写さない
const buildSpatialTokens = (): TokenGroup => {
  const num = (value: number, description?: string): TokenValue => ({
    $value: value,
    $type: 'number',
    ...(description ? { $description: description } : {}),
  })
  const deg = (value: number, description: string): TokenValue =>
    num(value, `${description}（度）`)
  const ms = (value: number, description: string): TokenValue => ({
    $value: `${value}ms`,
    $type: 'duration',
    $description: description,
  })
  const str = (value: string, description?: string): TokenValue => ({
    $value: value,
    $type: 'other',
    ...(description ? { $description: description } : {}),
  })
  const bool = (value: boolean, description: string): TokenValue => ({
    $value: value,
    $type: 'boolean',
    $description: description,
  })
  const alias = (path: string, description: string): TokenValue =>
    colorToken(`{${path}}`, description)
  const range = (r: { min: number; max: number }, description: string) => ({
    min: num(r.min, `${description}の下限`),
    max: num(r.max, `${description}の上限`),
  })
  const preset = (
    p: { pitch: number; bearing: number },
    description: string
  ) => ({
    $description: description,
    pitch: deg(p.pitch, '見下ろす角度'),
    bearing: deg(p.bearing, '向き'),
  })
  const { preset: P } = spatialCamera

  return {
    $description:
      '空間（3D）。data（情報）は既定が真上・無照明、decor（意匠）は 1 画面 1 つ',
    camera: {
      fov: deg(spatialCamera.fov, '縦の画角。固定'),
      fovRange: range(spatialCamera.fovRange, '画角の許容範囲'),
      roll: deg(spatialCamera.roll, 'ロール。常に 0'),
      pitch: range(spatialCamera.pitch, '見下ろす角度'),
      orbit: {
        pitch: range(spatialCamera.orbit.pitch, '物を回すときの見下ろす角度'),
        bearingFromHome: deg(
          spatialCamera.orbit.bearingFromHome,
          '既定の向きから回せる幅'
        ),
        distance: range(spatialCamera.orbit.distance, '外接半径に対する距離'),
        orthoZoom: range(spatialCamera.orbit.orthoZoom, '正射影の拡大率'),
      },
      bearingSnap: deg(spatialCamera.bearingSnap, '北へ吸着する幅'),
      zoom: range(spatialCamera.zoom, '地図の拡大率'),
      preset: {
        top: preset(P.top, '真上。data の既定'),
        oblique: preset(P.oblique, '浅い斜め'),
        tilted: preset(P.tilted, '地図の立体表示'),
        iso: preset(P.iso, '等角に近い斜め'),
        front: preset(P.front, '正面。shape の正射影のみ'),
        side: preset(P.side, '側面。shape の正射影のみ'),
        hero: preset(P.hero, 'decor の既定'),
      },
      projection: Object.fromEntries(
        Object.entries(spatialCamera.projection).map(([k, v]) => [k, str(v)])
      ),
    },
    motion: {
      focus: ms(spatialMotion.focus, '選んだ対象へ寄る'),
      reset: ms(spatialMotion.reset, '既定の視点へ戻る'),
      tilt: ms(spatialMotion.tilt, '真上と立体を切り替える'),
      rise: ms(spatialMotion.rise, '柱が立ち上がる'),
      riseStagger: ms(spatialMotion.riseStagger, '柱をずらして立てる間隔'),
      sink: ms(spatialMotion.sink, '柱が沈む'),
      flatten: ms(spatialMotion.flatten, '立体から平面へ戻る'),
      follow: ms(spatialMotion.follow, '動く対象に付いていく 1 回分'),
      flyMax: ms(spatialMotion.flyMax, '自動の視点移動の上限'),
      crossfade: ms(
        spatialMotion.crossfade,
        '遠回りの代わりに溶かして切り替える'
      ),
      crossfadeAboveDeg: deg(
        spatialMotion.crossfadeAboveDeg,
        'これを超える回転は crossfade にする'
      ),
      journeyIntro: ms(spatialMotion.journeyIntro, '道のりの最初の見せ方'),
      exitRatio: num(spatialMotion.exitRatio, '退出は出現の何倍か'),
      maxRotateSpeed: num(
        spatialMotion.maxRotateSpeed,
        '自動の回転の上限（°/s）'
      ),
      maxPitchSpeed: num(
        spatialMotion.maxPitchSpeed,
        '自動の傾きの上限（°/s）'
      ),
    },
    inertia: {
      pan: {
        maxSpeed: num(spatialInertia.pan.maxSpeed, 'px/s'),
        deceleration: num(spatialInertia.pan.deceleration, 'px/s²'),
        linearity: num(spatialInertia.pan.linearity),
        maxDuration: ms(spatialInertia.pan.maxDuration, '慣性の上限'),
        easing: {
          $value: spatialInertia.pan.easing,
          $type: 'cubicBezier',
        },
      },
      rotate: str('none', '回転に慣性を付けない'),
      pitch: str('none', '傾きに慣性を付けない'),
      wheelZoomSmoothing: ms(
        spatialInertia.wheelZoomSmoothing,
        'ホイールの拡大を滑らかにする'
      ),
    },
    input: {
      pointerSlop: {
        mouse: dimensionToken(
          spatialInput.pointerSlop.mouse,
          'マウスのドラッグ開始'
        ),
        touch: dimensionToken(
          spatialInput.pointerSlop.touch,
          '指のドラッグ開始'
        ),
      },
      longPress: ms(spatialInput.longPress, '長押し'),
      cooperative: {
        embedded: bool(spatialInput.cooperative.embedded, '埋め込み時'),
        fullscreen: bool(spatialInput.cooperative.fullscreen, '全画面時'),
        hint: ms(spatialInput.cooperative.hintMs, '案内を出す時間'),
      },
      edgePan: {
        zone: dimensionToken(spatialInput.edgePan.zone, '端の領域'),
        maxSpeed: num(spatialInput.edgePan.maxSpeed, 'px/s'),
      },
      wheelZoomRate: num(spatialInput.wheelZoomRate, 'ホイール 1px の拡大率'),
    },
    keymap: {
      map: {
        panStep: dimensionToken(spatialKeymap.map.panStep, '矢印で動かす量'),
        bearingStep: deg(spatialKeymap.map.bearingStep, 'Shift + ←→ で回す量'),
        pitchStep: deg(spatialKeymap.map.pitchStep, 'Shift + ↑↓ で傾ける量'),
      },
      orbit: {
        rotateStep: deg(spatialKeymap.orbit.rotateStep, '←→ で回す量'),
        pitchStep: deg(spatialKeymap.orbit.pitchStep, '↑↓ で傾ける量'),
        panStep: dimensionToken(
          spatialKeymap.orbit.panStep,
          'Shift + 矢印で動かす量'
        ),
      },
      zoomStep: num(spatialKeymap.zoom.step, '+ / - の段数'),
    },
    hit: {
      fine: dimensionToken(spatialHit.fine, 'マウス・ペンで押せる大きさ'),
      coarse: dimensionToken(spatialHit.coarse, '指で押せる大きさ'),
      disambiguateGap: dimensionToken(
        spatialHit.disambiguateGap,
        'これ以内の候補は選び直させる'
      ),
      offscreenInset: dimensionToken(
        spatialHit.offscreen.edgeInset,
        '画面外の印の余白'
      ),
      offscreenSize: dimensionToken(
        spatialHit.offscreen.size,
        '画面外の印の大きさ'
      ),
    },
    label: {
      minFont: dimensionToken(spatialLabel.minFontPx, '名札の文字の下限'),
      numberFont: dimensionToken(spatialLabel.numberFontPx, '数値の文字'),
      halo: dimensionToken(spatialLabel.haloPx, '縁取り'),
      minContrast: num(spatialLabel.minContrast, 'コントラストの下限'),
      maxSkew: deg(spatialLabel.maxSkewDeg, '名札を傾けてよい上限'),
      maxLabels: num(spatialLabel.maxLabels, '同時に出す名札の上限'),
    },
    emphasis: {
      hoverOutline: num(
        spatialEmphasis.hover.outline,
        'ホバーの輪郭（浮かせない）'
      ),
      selectedOutline: num(spatialEmphasis.selected.outline, '選択の輪郭'),
      tooltipDelay: ms(spatialEmphasis.tooltipDelay, '補足を出すまで'),
      occludedOpacity: num(
        spatialEmphasis.occluded.opacity,
        '隠れた部分の輪郭'
      ),
      occluderFade: num(spatialEmphasis.occluderFade, '手前の物体を薄める濃さ'),
    },
    shade: {
      top: num(spatialShade.top, '上面の係数（data は無照明）'),
      sideLit: num(spatialShade.sideLit, '光の側の側面'),
      sideShade: num(spatialShade.sideShade, '影の側の側面'),
    },
    light: {
      $description: 'decor のみ。data は無照明',
      key: {
        azimuth: deg(spatialLight.key.azimuth, '主光の方位'),
        elevation: deg(spatialLight.key.elevation, '主光の仰角'),
        intensityLight: num(spatialLight.key.intensity.light, 'ライトの強さ'),
        intensityDark: num(spatialLight.key.intensity.dark, 'ダークの強さ'),
        color: colorToken(
          spatialLight.key.color,
          '和紙（kazeTokens.color.washi）'
        ),
      },
      fill: {
        azimuth: deg(spatialLight.fill.azimuth, '補助光の方位'),
        elevation: deg(spatialLight.fill.elevation, '補助光の仰角'),
        intensity: num(spatialLight.fill.intensity, '補助光の強さ'),
      },
      rim: {
        azimuth: deg(spatialLight.rim.azimuth, '縁の光の方位'),
        elevation: deg(spatialLight.rim.elevation, '縁の光の仰角'),
        intensityLight: num(spatialLight.rim.intensity.light, 'ライトの強さ'),
        intensityDark: num(spatialLight.rim.intensity.dark, 'ダークの強さ'),
        colorLight: alias('color.light.primary.light', '縁の光の色（light）'),
        colorDark: alias('color.dark.primary.light', '縁の光の色（dark）'),
      },
      hemisphere: {
        intensityLight: num(spatialLight.hemisphere.intensity.light, 'ライト'),
        intensityDark: num(spatialLight.hemisphere.intensity.dark, 'ダーク'),
        skyLight: alias('color.light.background.default', '空（light）'),
        skyDark: alias('color.dark.background.default', '空（dark）'),
        groundLight: alias('map.ground.light', '地（light）'),
        groundDark: alias('map.ground.dark', '地（dark）'),
      },
      ambientMin: num(spatialLight.ambientMin, '環境光の下限'),
      toneMappingDecor: str(spatialLight.toneMapping.decor),
      toneMappingData: str(spatialLight.toneMapping.data),
    },
    shadow: {
      castOpacityLight: num(
        spatialShadow.cast.opacity.light,
        '落ち影（light）'
      ),
      castOpacityDark: num(spatialShadow.cast.opacity.dark, '落ち影（dark）'),
      castColorLight: colorToken(
        `rgb(${spatialShadow.cast.rgb.light})`,
        '影の色（kazeTokens.shadowRgb。elevation と共有）'
      ),
      castColorDark: colorToken(
        `rgb(${spatialShadow.cast.rgb.dark})`,
        '影の色（dark）'
      ),
      mapSize: {
        high: num(spatialShadow.cast.mapSize.high),
        medium: num(spatialShadow.cast.mapSize.medium),
        low: num(spatialShadow.cast.mapSize.low, 'low は落ち影を描かない'),
      },
      contactOpacityLight: num(
        spatialShadow.contact.opacity.light,
        '接地影（light）'
      ),
      contactOpacityDark: num(
        spatialShadow.contact.opacity.dark,
        '接地影（dark）'
      ),
      contactBlurRatio: num(spatialShadow.contact.blurRatio, 'ぼかし ÷ 浮き'),
    },
    material: {
      washiRoughness: num(spatialMaterial.washi.roughness, '和紙'),
      sumiRoughness: num(spatialMaterial.sumi.roughness, '墨（輪郭を伴う）'),
      kasumiOpacity: range(spatialMaterial.kasumi.opacity, '霞の不透明度'),
      maxMetalness: num(spatialMaterial.maxMetalness, '金属感の上限'),
    },
    depth: {
      layer: Object.fromEntries(
        Object.entries(spatialDepth.layer).map(([k, v]) => [k, num(v)])
      ),
      fogNear: num(
        spatialDepth.fog.near,
        '霧の始まり（シーン半径の倍率、decor のみ）'
      ),
      fogFar: num(spatialDepth.fog.far, '霧の終わり'),
      fogMaxOpacity: num(spatialDepth.fog.maxOpacity, '霧の濃さの上限'),
      dofDecorMaxBlur: dimensionToken(
        spatialDepth.dof.decorMaxBlurPx,
        'decor の背景のぼかしの上限（data は使わない）'
      ),
    },
    decor: {
      perspective: dimensionToken(
        spatialDecor.perspective,
        'CSS の perspective'
      ),
      tiltText: deg(spatialDecor.tiltText, '文字を載せた面の傾き'),
      tiltArt: deg(spatialDecor.tiltArt, '絵だけの面の傾き'),
      lift: dimensionToken(spatialDecor.lift, '浮かせる量'),
      layerGap: dimensionToken(spatialDecor.layerGap, '層どうしの奥行き'),
      return: ms(spatialDecor.returnMs, '元へ戻る時間'),
      parallaxPointer: dimensionToken(
        spatialDecor.parallax.pointerPx,
        'ポインタの視差'
      ),
      parallaxScroll: num(
        spatialDecor.parallax.scrollRatio,
        'スクロールの視差'
      ),
      maxRotate: num(spatialDecor.maxRotateDegPerSec, '回転の上限（°/s）'),
      minLoop: ms(spatialDecor.minLoopMs, '1 周期の下限'),
      autoStop: ms(spatialDecor.autoStopMs, '自動で止めるまで'),
      maxPerViewport: num(spatialDecor.maxPerViewport, '1 viewport に置ける数'),
      behindTextMaxOpacity: num(
        spatialDecor.behindTextMaxOpacity,
        '文字の背後の不透明度の上限'
      ),
      fps: num(spatialDecor.fps, '間引いた描画'),
    },
    tier: {
      ...Object.fromEntries(
        Object.entries(spatialTier.tiers).map(([k, v]) => [
          k,
          {
            dprMax: num(v.dprMax),
            data: str(v.data),
            decor: str(v.decor),
          },
        ])
      ),
      downgradeMinFps: num(
        spatialTier.downgrade.minFps,
        'これを下回り続けたら格下げ'
      ),
      downgradeSustain: ms(spatialTier.downgrade.sustainMs, '下回り続ける時間'),
      maxLiveContexts: num(spatialTier.maxLiveContexts, '同時に生かす canvas'),
    },
    world: Object.fromEntries(
      Object.entries(spatialWorld).map(([k, v]) => [k, str(v, '基本立体')])
    ),
    flatBelow: dimensionToken(
      spatialBreakpoint.flatBelowPx,
      'これ未満の幅では平面で描く'
    ),
  }
}

const tokens = {
  $schema: 'https://design-tokens.github.io/community-group/format/',
  $description: 'Kaze UX Design System - Design Tokens',
  color: {
    light: buildColorTokens(lightColors),
    dark: buildColorTokens(darkColors),
  },
  typography: buildTypographyTokens(),
  spacing: buildSpacingTokens(),
  borderRadius: buildBorderRadiusTokens(),
  shadow: buildShadowTokens(),
  breakpoint: buildBreakpointTokens(),
  container: buildContainerTokens(),
  transition: {
    easing: {
      sharp: { $value: 'cubic-bezier(0.4, 0, 0.6, 1)', $type: 'cubicBezier' },
      smooth: { $value: 'cubic-bezier(0.4, 0, 0.2, 1)', $type: 'cubicBezier' },
    },
    duration: {
      leavingScreen: { $value: '150ms', $type: 'duration' },
      enteringScreen: { $value: '200ms', $type: 'duration' },
    },
  },
  map: buildMapTokens(),
  spatial: buildSpatialTokens(),
  component: buildComponentTokens(),
}

// 出力
mkdirSync(OUTPUT_DIR, { recursive: true })
const outputPath = resolve(OUTPUT_DIR, 'tokens.json')
// 末尾に改行を付けるのは体裁の話ではない。これが無いと prettier が
// 「未整形」と判定して pre-commit で書き換えるため、生成物とコミット済みの
// バイト列が毎回ずれ、CI の鮮度チェック（再生成して差分が無いこと）が
// 恒常的に落ちる。生成側が整形済みの形で出すのが正しい
writeFileSync(outputPath, `${JSON.stringify(tokens, null, 2)}\n`, 'utf-8')

console.log(`Design tokens exported to: ${outputPath}`)
console.log(`  - Color modes: light, dark`)
console.log(
  `  - Typography: ${Object.keys(fontSizes).length} sizes, ${Object.keys(fontWeights).length} weights`
)
console.log(`  - Spacing: ${Object.keys(buildSpacingTokens()).length} values`)
console.log(
  `  - Border radius: ${Object.keys(buildBorderRadiusTokens()).length} values`
)
console.log(`  - Shadows: ${shadows.length} levels`)
console.log(`  - Breakpoints: ${Object.keys(breakpoints).length} values`)
