/**
 * 空間（3D）の解説ページで共有する部品と値の整形
 *
 * Design Philosophy / Guide / Design Tokens / Patterns の 3D のページが使う。
 * 値はすべて spatialTokens から読み、ここに直値を書かない。
 */

import { Box, Paper, Typography, useTheme } from '@mui/material'
import { navigate } from '@storybook/addon-links'
import { Fragment, useMemo, type MouseEvent, type ReactNode } from 'react'

import {
  cameraCssTransform,
  createSceneTheme,
  rampColor,
  shadeColor,
} from '@/components/spatial/core'
import {
  spatialDecor,
  spatialEmphasis,
  spatialShade,
} from '@/themes/spatialTokens'

/** 3D のページどうしの行き先（story の id） */
export const SPATIAL_STORY_IDS = {
  design: 'design-philosophy-spatial-design--principles',
  motionAndDepth: 'design-philosophy-motion-and-depth--principles',
  interaction: 'guide-spatial-interaction--overview',
  ergonomics: 'guide-spatial-ergonomics--overview',
  tokens: 'design-tokens-spatial--tokens',
  mapAnd3D: 'design-tokens-map-and-3d--tokens',
  flatAnd3D: 'patterns-flat-and-3d--overview',
  accessibility: 'patterns-3d-accessibility--overview',
  decorAndData: 'patterns-decor-and-data--overview',
  inProducts: 'patterns-3d-in-products--overview',
} as const

export type SpatialStoryKey = keyof typeof SPATIAL_STORY_IDS

/** ページの見出しとして出す名前 */
export const SPATIAL_STORY_LABELS: Record<SpatialStoryKey, string> = {
  design: 'Spatial Design（考え方と S 規則）',
  motionAndDepth: 'Motion and Depth（動きと奥行き）',
  interaction: 'Spatial Interaction（入力と操作）',
  ergonomics: 'Spatial Ergonomics（人間工学）',
  tokens: 'Spatial（3D のトークン）',
  mapAnd3D: 'Map and 3D（地図のトークン）',
  flatAnd3D: 'Flat and 3D（平面と立体）',
  accessibility: '3D Accessibility（3D のアクセシビリティ）',
  decorAndData: 'Decor and Data（意匠と情報）',
  inProducts: '3D in Products（プロダクトでの使い方）',
}

const focusRing = {
  '&:focus-visible': {
    outline: '2px solid',
    outlineColor: 'primary.main',
    outlineOffset: 2,
  },
} as const

/** Storybook 内の別ページへ。iframe の中なので manager 側を遷移させる */
export const StoryLink = ({
  storyId,
  children,
}: {
  storyId: string
  children: ReactNode
}) => (
  <Box
    component='a'
    href={`./?path=/story/${storyId}`}
    target='_top'
    onClick={(e: MouseEvent<HTMLAnchorElement>) => {
      // 修飾キー付きは新しいタブで開きたい操作なので、ブラウザに任せる
      if (e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault()
      navigate({ storyId })
    }}
    sx={{ color: 'primary.main', fontWeight: 700, ...focusRing }}>
    {children}
  </Box>
)

/** 3D のページへの導線の一覧。いま開いているページは除く */
export const SpatialSeeAlso = ({
  current,
  title = '3D の関連ページ',
  keys,
}: {
  current?: SpatialStoryKey
  title?: string
  keys?: readonly SpatialStoryKey[]
}) => {
  const list = (
    keys ?? (Object.keys(SPATIAL_STORY_IDS) as SpatialStoryKey[])
  ).filter((key) => key !== current)
  return (
    <Box
      component='nav'
      aria-label={title}
      sx={{ mt: 6, pt: 3, borderTop: 1, borderColor: 'divider' }}>
      <Typography component='h2' sx={{ fontWeight: 700, mb: 1.5 }}>
        {title}
      </Typography>
      <Box
        component='ul'
        sx={{
          m: 0,
          pl: 2.5,
          display: 'grid',
          gap: 0.75,
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
        }}>
        {list.map((key) => (
          <Typography component='li' variant='body2' key={key}>
            <StoryLink storyId={SPATIAL_STORY_IDS[key]}>
              {SPATIAL_STORY_LABELS[key]}
            </StoryLink>
          </Typography>
        ))}
      </Box>
    </Box>
  )
}

/** ページの外枠 */
export const DocPage = ({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow: string
  title: string
  lead: ReactNode
  children: ReactNode
}) => (
  <Box sx={{ maxWidth: 1040, mx: 'auto', px: { xs: 0, sm: 2 }, py: 2 }}>
    <Box component='header' sx={{ mb: { xs: 5, md: 7 } }}>
      <Typography
        variant='overline'
        color='primary.main'
        sx={{ fontWeight: 700, letterSpacing: '0.12em' }}>
        {eyebrow}
      </Typography>
      <Typography
        variant='h3'
        component='h1'
        sx={{
          fontWeight: 700,
          letterSpacing: '-0.02em',
          fontSize: { xs: '1.8rem', md: '2.4rem' },
          mt: 1,
          mb: 2,
        }}>
        {title}
      </Typography>
      <Typography
        component='div'
        sx={{ fontSize: { xs: '1rem', md: '1.05rem' }, lineHeight: 1.8 }}>
        {lead}
      </Typography>
    </Box>
    {children}
  </Box>
)

/** 節。見出しは h2 */
export const DocSection = ({
  title,
  lead,
  children,
  id,
}: {
  title: string
  lead?: ReactNode
  children: ReactNode
  id?: string
}) => (
  <Box component='section' id={id} sx={{ mb: { xs: 6, md: 8 } }}>
    <Typography
      variant='h5'
      component='h2'
      sx={{ fontWeight: 700, letterSpacing: '-0.01em', mb: 1 }}>
      {title}
    </Typography>
    {lead && (
      <Typography
        component='div'
        color='text.secondary'
        sx={{ mb: 3, maxWidth: '72ch', lineHeight: 1.8 }}>
        {lead}
      </Typography>
    )}
    {children}
  </Box>
)

/** 見本を置く枠 */
export const DemoFrame = ({
  children,
  caption,
}: {
  children: ReactNode
  caption?: ReactNode
}) => (
  <Paper
    variant='outlined'
    sx={{ p: { xs: 2, sm: 3 }, borderRadius: 2, bgcolor: 'background.paper' }}>
    {children}
    {caption && (
      <Typography
        component='div'
        variant='body2'
        color='text.secondary'
        sx={{ mt: 2, lineHeight: 1.7 }}>
        {caption}
      </Typography>
    )}
  </Paper>
)

/** コード片の文字（トークン名） */
export const Code = ({ children }: { children: ReactNode }) => (
  <Box
    component='code'
    sx={{
      fontFamily: 'var(--kaze-font-mono)',
      fontSize: '0.92em',
      overflowWrap: 'anywhere',
    }}>
    {children}
  </Box>
)

/**
 * 表。375px でも横に流せるよう、外枠をスクロール領域にする
 * （キーボードでも入れるよう tabIndex を付ける）
 */
export const SimpleTable = ({
  caption,
  headers,
  rows,
}: {
  caption: string
  headers: readonly string[]
  rows: readonly (readonly ReactNode[])[]
}) => (
  <Box
    role='region'
    aria-label={caption}
    tabIndex={0}
    sx={{
      overflowX: 'auto',
      border: 1,
      borderColor: 'divider',
      borderRadius: 2,
      ...focusRing,
    }}>
    <Box
      component='table'
      sx={{
        width: '100%',
        borderCollapse: 'collapse',
        fontSize: '0.875rem',
        '& th, & td': {
          textAlign: 'left',
          verticalAlign: 'top',
          px: 1.5,
          py: 1,
          borderBottom: 1,
          borderColor: 'divider',
        },
        '& th': { fontWeight: 700, bgcolor: 'action.hover' },
        '& tr:last-of-type td': { borderBottom: 0 },
      }}>
      <Box
        component='caption'
        sx={{
          captionSide: 'top',
          textAlign: 'left',
          fontWeight: 700,
          px: 1.5,
          py: 1,
          color: 'text.secondary',
        }}>
        {caption}
      </Box>
      <thead>
        <tr>
          {headers.map((h) => (
            <th key={h} scope='col'>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </Box>
  </Box>
)

/** Do / Don't の 2 枠。色だけに頼らず、見出しの文字で区別する */
export const DoDont = ({
  doTitle = 'Do',
  dontTitle = "Don't",
  doContent,
  dontContent,
}: {
  doTitle?: string
  dontTitle?: string
  doContent: ReactNode
  dontContent: ReactNode
}) => (
  <Box
    sx={{
      display: 'grid',
      gap: 2,
      gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
    }}>
    {(
      [
        { title: doTitle, content: doContent, tone: 'success.main' },
        { title: dontTitle, content: dontContent, tone: 'error.main' },
      ] as const
    ).map((box) => (
      <Box
        key={box.title}
        sx={{
          p: 2,
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
          borderTopWidth: 4,
          borderTopColor: box.tone,
          bgcolor: 'background.paper',
        }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>{box.title}</Typography>
        <Typography component='div' variant='body2' sx={{ lineHeight: 1.7 }}>
          {box.content}
        </Typography>
      </Box>
    ))}
  </Box>
)

/** 小さな値の並び（トークン名と値） */
export const ValueList = ({
  items,
}: {
  items: readonly { token: string; value: ReactNode; note?: ReactNode }[]
}) => (
  <Box
    component='dl'
    sx={{
      m: 0,
      display: 'grid',
      // トークン名は 1 語なので途中で折らない。名前の列は最も長い名前に合わせ、
      // 値の列を行どうしでそろえる
      gridTemplateColumns: { xs: '1fr', sm: 'max-content 1fr' },
      columnGap: 2,
      rowGap: 1,
      alignItems: 'baseline',
    }}>
    {items.map((item) => (
      <Box key={item.token} sx={{ display: 'contents' }}>
        <Box component='dt' sx={{ m: 0, overflowWrap: 'normal' }}>
          <Code>{item.token}</Code>
        </Box>
        <Box component='dd' sx={{ m: 0 }}>
          <Typography variant='body2' component='span' sx={{ fontWeight: 700 }}>
            {item.value}
          </Typography>
          {item.note && (
            <Typography
              variant='body2'
              component='span'
              color='text.secondary'
              sx={{ ml: 1 }}>
              {item.note}
            </Typography>
          )}
        </Box>
      </Box>
    ))}
  </Box>
)

// ---------------------------------------------------------------------------
// 値の整形

/** トークンの値を表に出す文字列へ */
export const formatTokenValue = (value: unknown): string => {
  if (value === null) return 'null'
  if (typeof value === 'string') return `'${value}'`
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : String(+value.toFixed(6))
  }
  if (typeof value === 'boolean') return String(value)
  if (value instanceof RegExp) return String(value)
  if (Array.isArray(value)) return value.map(formatTokenValue).join(', ')
  return JSON.stringify(value)
}

export interface TokenRow {
  path: string
  value: string
}

/**
 * 入れ子のトークンを「パス = 値」の行へ。配列・正規表現・null は葉として扱う
 */
export const flattenTokens = (prefix: string, value: unknown): TokenRow[] => {
  if (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof RegExp)
  ) {
    return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
      flattenTokens(`${prefix}.${k}`, v)
    )
  }
  return [{ path: prefix, value: formatTokenValue(value) }]
}

/**
 * prohibited.md の 1 セル（`code` と **強調** を含む）を描く。
 * 生成物の文をそのまま使い、言い換えない
 */
export const InlineMd = ({ text }: { text: string }) => (
  <>
    {text
      .replace(/\*\*/g, '')
      .split('`')
      .map((part, i) =>
        i % 2 === 1 ? (
          <Code key={i}>{part}</Code>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        )
      )}
  </>
)

/** prohibited.md の表の行（ID・禁止・代わりに・強制・検出） */
export interface ProhibitedRow {
  id: string
  forbidden: string
  instead: string
  enforcedBy: string
}

/** prohibited.md から、ID の頭文字が prefix の行を読む */
export const parseProhibitedRows = (
  markdown: string,
  prefix: string
): ProhibitedRow[] =>
  markdown
    .split('\n')
    .filter((line) => new RegExp(`^\\| ${prefix}\\d+ `).test(line))
    .map((line) => {
      const cells = line
        .split(/(?<!\\)\|/)
        .slice(1, -1)
        .map((c) => c.trim().replace(/\\\|/g, '|'))
      return {
        id: cells[0] ?? '',
        forbidden: cells[1] ?? '',
        instead: cells[2] ?? '',
        enforcedBy: cells[3] ?? '',
      }
    })

// ---------------------------------------------------------------------------
// CSS 3D の柱（実演用）

export interface CssColumnFieldProps {
  /** 行 × 列の量 */
  values: readonly (readonly number[])[]
  /** 視点（度）。cameraCssTransform と同じ向き */
  camera: { pitch: number; bearing: number }
  /** 透視か正射影か。正射影は CSS の perspective を外して描く */
  projection?: 'perspective' | 'orthographic'
  /** 透視のときの視点からの距離（px）。既定は spatialDecor.perspective */
  perspectivePx?: number
  /** 1 マスの大きさ（px） */
  cellPx?: number
  /** 最大の量の柱の高さ（px） */
  maxHeightPx?: number
  /** 選んだセル（輪郭を spatialEmphasis.selected.outline で出す） */
  selected?: { row: number; column: number } | null
  /** 選んだセルの手前を薄め、選んだ柱を破線の輪郭で透かす */
  xray?: boolean
  /** 枠の高さ（px） */
  height?: number
  /** 図の読み上げ */
  label: string
}

type Face = 'top' | 'north' | 'south' | 'east' | 'west'

/**
 * 実演用の柱の図。three を使わず CSS 3D で描く（Storybook の解説だけで使う。
 * プロダクトでは Columns3D を使う）。色は sceneTheme.data.ramp、面の濃さは
 * spatialShade で、Columns3D の立体と同じ規則で塗る。
 */
export const CssColumnField = ({
  values,
  camera,
  projection = 'perspective',
  perspectivePx = spatialDecor.perspective,
  cellPx = 44,
  maxHeightPx = 120,
  selected = null,
  xray = false,
  height = 300,
  label,
}: CssColumnFieldProps) => {
  const theme = useTheme()
  const scene = useMemo(() => createSceneTheme(theme.palette), [theme.palette])
  const rows = values.length
  const columns = values[0]?.length ?? 0
  const max = Math.max(1, ...values.flat())
  const gap = Math.round(cellPx * 0.2)
  const side = cellPx - gap
  // 傾けると柱が上へ伸びるぶん、床を少し下げて枠の中央に収める
  const lift = (maxHeightPx * Math.sin((camera.pitch * Math.PI) / 180)) / 2

  const isOccluder = (r: number, c: number) =>
    xray &&
    selected !== null &&
    c === selected.column &&
    r > selected.row &&
    values[r][c] > 0

  const faceStyle = (face: Face, h: number) => {
    switch (face) {
      case 'top':
        return { inset: 0, transform: `translateZ(${h}px)` }
      case 'south':
        return {
          left: 0,
          bottom: 0,
          width: side,
          height: h,
          transformOrigin: 'bottom',
          transform: 'rotateX(-90deg)',
        }
      case 'north':
        return {
          left: 0,
          top: 0,
          width: side,
          height: h,
          transformOrigin: 'top',
          transform: 'rotateX(90deg)',
        }
      case 'east':
        return {
          right: 0,
          top: 0,
          width: h,
          height: side,
          transformOrigin: 'right',
          transform: 'rotateY(90deg)',
        }
      case 'west':
        return {
          left: 0,
          top: 0,
          width: h,
          height: side,
          transformOrigin: 'left',
          transform: 'rotateY(-90deg)',
        }
    }
  }

  const shadeOf = (face: Face) =>
    face === 'top'
      ? spatialShade.top
      : face === 'north' || face === 'south'
        ? spatialShade.sideLit
        : spatialShade.sideShade

  return (
    <Box
      role='img'
      aria-label={label}
      sx={{
        height,
        display: 'grid',
        placeItems: 'center',
        overflow: 'hidden',
        borderRadius: 1,
        bgcolor: scene.background,
        perspective:
          projection === 'perspective' ? `${perspectivePx}px` : 'none',
      }}>
      <Box
        sx={{
          position: 'relative',
          width: columns * cellPx,
          height: rows * cellPx,
          bgcolor: scene.ground,
          outline: `1px solid ${scene.grid}`,
          transformStyle: 'preserve-3d',
          transform: `translateY(${lift}px) ${cameraCssTransform({
            pitch: camera.pitch,
            bearing: camera.bearing,
            zoom: 1,
            center: [0, 0],
          })}`,
        }}>
        {values.map((row, r) =>
          row.map((value, c) => {
            const h = Math.max(2, (value / max) * maxHeightPx)
            const color = rampColor(scene.data.ramp, value / max)
            const isSelected =
              selected !== null && selected.row === r && selected.column === c
            const faded = isOccluder(r, c)
            return (
              <Box
                key={`${r}-${c}`}
                sx={{
                  position: 'absolute',
                  left: c * cellPx + gap / 2,
                  top: r * cellPx + gap / 2,
                  width: side,
                  height: side,
                  transformStyle: 'preserve-3d',
                }}>
                {(['north', 'south', 'east', 'west', 'top'] as const).map(
                  (face) => (
                    <Box
                      key={face}
                      sx={{
                        position: 'absolute',
                        bgcolor: shadeColor(color, shadeOf(face)),
                        opacity: faded ? spatialEmphasis.occluderFade : 1,
                        outline: isSelected
                          ? `${spatialEmphasis.selected.outline}px ${
                              xray ? 'dashed' : 'solid'
                            } ${scene.data.outline}`
                          : 'none',
                        ...faceStyle(face, h),
                      }}
                    />
                  )
                )}
              </Box>
            )
          })
        )}
      </Box>
    </Box>
  )
}
