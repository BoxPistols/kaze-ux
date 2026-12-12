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
  mapMarker,
  mapMotion,
  mapRoute,
  mapZoom,
} from '../src/themes/mapTokens'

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
  $value: string | number
  $type: string
  $description?: string
}
type TokenGroup = { [key: string]: TokenValue | TokenGroup }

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
