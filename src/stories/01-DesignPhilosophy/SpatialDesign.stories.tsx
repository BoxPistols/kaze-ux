import { Box, Stack, Typography } from '@mui/material'
import { useMemo, useState } from 'react'

import { Columns3D } from '@/components/spatial/columns'
import { createSceneTheme, shadeColor } from '@/components/spatial/core'
import { DepthStack } from '@/components/spatial/decor'
import { ToggleButtonGroup } from '@/components/ui/toggle-button'
import { COLOR_SCHEMES, type ColorScheme } from '@/themes/colorToken'
import { lightDirection } from '@/themes/spatialMath'
import {
  spatialCamera,
  spatialDecor,
  spatialEmphasis,
  spatialLight,
  spatialShade,
  spatialTier,
  spatialWorld,
} from '@/themes/spatialTokens'
import { createDarkTheme, createLightTheme } from '@/themes/theme'
import { fontSizesVariant } from '@/themes/typography'
import type { RenderTier, SpatialWorldId } from '@/types/spatial'

import prohibitedMd from '../../../foundations/prohibited.md?raw'
import {
  Code,
  CssColumnField,
  DemoFrame,
  DocPage,
  DocSection,
  DoDont,
  InlineMd,
  parseProhibitedRows,
  SimpleTable,
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * 空間（3D）の考え方。foundations/spatial_design.md の第 3 部（デザイニング）を
 * 見本つきで示す。値はすべて spatialTokens から読み、S 規則は prohibited.md
 * （生成物）から読む。
 */
const meta: Meta = {
  title: 'Design Philosophy/Spatial Design',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          '3D を「情報の立体（data）」と「意匠の立体（decor）」に分けて扱う考え方。単一ソースは src/themes/spatialTokens.ts と foundations/spatial_design.md。',
      },
    },
  },
}

export default meta

// ---------------------------------------------------------------------------
// data と decor

const ROLE_ROWS: readonly (readonly [string, string, string])[] = [
  [
    '役割',
    '量・位置・形・進み具合を読ませる',
    '世界観を出す。取り除いても情報が減らない',
  ],
  [
    '既定の表示',
    '平面（真上）。立体は使う人が選ぶ',
    'tier が足りれば立体。足りなければ静止画',
  ],
  ['光', '無照明（spatialShade の面係数）', 'KazeLighting（主光・補助・縁）'],
  [
    '動き',
    '視点の移動だけ。自動回転はしない',
    `遅く小さく、${spatialDecor.autoStopMs / 1000} 秒で止める`,
  ],
  [
    '色',
    '状態色と段階色をそのまま使う',
    '墨・和紙・浅葱と primary の淡色だけ（状態色は使わない）',
  ],
  [
    'フォーカス・読み上げ',
    'Tab で 1 回止まる。DOM の一覧と要約を必ず持つ',
    'aria-hidden。フォーカスも読み上げ名も持たない',
  ],
  [
    '置き場所',
    '情報の面（ダッシュボード・追跡・積み付け）',
    `指定の場所に 1 viewport ${spatialDecor.maxPerViewport} つまで（LP のヒーロー・空の状態）`,
  ],
]

/** data の見本（平面が既定。立体はここで選べる） */
const LOAD_ROWS = ['東', '西', '南']
const LOAD_COLUMNS = ['月', '火', '水', '木']
const LOAD_VALUES: (number | null)[][] = [
  [3, 6, 8, 4],
  [2, 0, 5, 7],
  [6, 9, 3, null],
]

// ---------------------------------------------------------------------------
// 手段の梯子

const TIERS: readonly RenderTier[] = ['high', 'medium', 'low', 'off']

const LADDER = [
  {
    step: '1. 平面（SVG・DOM）',
    when: 'まずここで目的が果たせないかを考える。すべての立体の代わりにもなる',
    parts: 'FlatColumns / ContainerPlan2D / JourneyFigure / SceneObjectList',
  },
  {
    step: '2. CSS の遠近',
    when: '意匠の奥行き・浅い浮き。WebGL を読まない',
    parts: 'DepthStack / DepthCard',
  },
  {
    step: '3. WebGL の data',
    when: '高さ・形・道のりを立体で比べたいと使う人が選んだとき',
    parts: 'Columns3D / ContainerView3D / JourneyScene（allowWebGL）',
  },
  {
    step: '4. WebGL の decor',
    when: 'LP のヒーローだけ。条件がそろったときに遅延で読む',
    parts: 'DecorStage',
  },
] as const

// ---------------------------------------------------------------------------
// 透視と正射影、x-ray

const FIELD_VALUES = [
  [2, 4, 3, 5],
  [6, 3, 7, 2],
  [3, 8, 2, 4],
  [5, 2, 9, 3],
]

type ProjectionChoice = 'perspective' | 'orthographic'

const ProjectionDemo = () => {
  const [projection, setProjection] = useState<ProjectionChoice>('perspective')
  return (
    <DemoFrame
      caption={
        <>
          同じ柱を <Code>spatialCamera.preset.iso</Code>（pitch{' '}
          {spatialCamera.preset.iso.pitch}° / bearing{' '}
          {spatialCamera.preset.iso.bearing}°）から見ている。透視では奥の柱ほど
          縮み、同じ量でも手前の方が高く見える。比べるもの（
          <Code>compare</Code>・<Code>shape</Code>）は{' '}
          <Code>spatialCamera.projection</Code> のとおり正射影にする。
        </>
      }>
      <ToggleButtonGroup
        exclusive
        size='small'
        value={projection}
        aria-label='投影'
        onChange={(next) => {
          if (next === 'perspective' || next === 'orthographic')
            setProjection(next)
        }}
        options={[
          { value: 'perspective', label: '透視（progress・geo）' },
          { value: 'orthographic', label: '正射影（compare・shape）' },
        ]}
      />
      <Box sx={{ mt: 2 }}>
        <CssColumnField
          values={FIELD_VALUES}
          camera={spatialCamera.preset.iso}
          projection={projection}
          perspectivePx={spatialDecor.perspective / 2}
          label={`4 × 4 の柱を${projection === 'perspective' ? '透視' : '正射影'}で描いた見本`}
        />
      </Box>
    </DemoFrame>
  )
}

const XRAY_VALUES = [
  [2, 3, 2],
  [3, 2, 4],
  [2, 9, 3],
]

const XrayDemo = () => {
  const [xray, setXray] = useState(true)
  return (
    <DemoFrame
      caption={
        <>
          中央の列の奥（2 行目の中央）を選んでいる。手前の高い柱に隠れるので、
          x-ray では遮る柱を <Code>spatialEmphasis.occluderFade</Code>（
          {spatialEmphasis.occluderFade}）まで薄め、選んだ柱を破線の輪郭（太さ{' '}
          {spatialEmphasis.selected.outline}px）で透かす。名札は深度テストを
          せず最前面に出す。
        </>
      }>
      <ToggleButtonGroup
        exclusive
        size='small'
        value={xray ? 'on' : 'off'}
        aria-label='x-ray'
        onChange={(next) => {
          if (next === 'on' || next === 'off') setXray(next === 'on')
        }}
        options={[
          { value: 'on', label: 'x-ray あり' },
          { value: 'off', label: 'x-ray なし' },
        ]}
      />
      <Box sx={{ mt: 2 }}>
        <CssColumnField
          values={XRAY_VALUES}
          camera={spatialCamera.preset.tilted}
          selected={{ row: 1, column: 1 }}
          xray={xray}
          label={`選んだ柱が手前の柱に隠れる見本（x-ray ${xray ? 'あり' : 'なし'}）`}
        />
      </Box>
    </DemoFrame>
  )
}

// ---------------------------------------------------------------------------
// 6 テーマの光

type Vec3 = readonly [number, number, number]

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** 上面・正面・右側面の法線（y が上、+z が手前） */
const NORMALS = {
  top: [0, 1, 0],
  front: [0, 0, 1],
  right: [1, 0, 0],
} as const satisfies Record<string, Vec3>

type CubeFace = keyof typeof NORMALS

/** 等角の立方体。3 面の色を受け取って描く */
const IsoCube = ({
  colors,
  edge,
}: {
  colors: Record<CubeFace, string>
  edge: string
}) => (
  <svg viewBox='0 0 100 100' width={88} height={88} aria-hidden='true'>
    <polygon
      points='50,10 88,30 50,50 12,30'
      fill={colors.top}
      stroke={edge}
      strokeWidth={1}
    />
    <polygon
      points='12,30 50,50 50,92 12,72'
      fill={colors.front}
      stroke={edge}
      strokeWidth={1}
    />
    <polygon
      points='50,50 88,30 88,72 50,92'
      fill={colors.right}
      stroke={edge}
      strokeWidth={1}
    />
  </svg>
)

interface ThemeCase {
  key: string
  name: string
  scheme: ColorScheme
  mode: 'light' | 'dark'
}

const THEME_CASES: readonly ThemeCase[] = COLOR_SCHEMES.flatMap((scheme) =>
  (['light', 'dark'] as const).map((mode) => ({
    key: `${scheme}-${mode}`,
    name: `${scheme[0].toUpperCase()}${scheme.slice(1)} / ${mode === 'light' ? 'Light' : 'Dark'}`,
    scheme,
    mode,
  }))
)

const LightingCard = ({ themeCase }: { themeCase: ThemeCase }) => {
  const scene = useMemo(() => {
    const t =
      themeCase.mode === 'light'
        ? createLightTheme(themeCase.scheme)
        : createDarkTheme(themeCase.scheme)
    return { palette: t.palette, scene: createSceneTheme(t.palette) }
  }, [themeCase])
  const { palette } = scene
  const lighting = scene.scene.decor.lighting
  const base = palette.primary.main

  // data: 無照明。面係数だけで描き分ける
  const dataColors: Record<CubeFace, string> = {
    top: shadeColor(scene.scene.data.base, spatialShade.top),
    front: shadeColor(scene.scene.data.base, spatialShade.sideLit),
    right: shadeColor(scene.scene.data.base, spatialShade.sideShade),
  }

  // decor: 主光・補助光・縁の光と環境光を足した Lambert の近似
  const lit = (face: CubeFace) => {
    const n = NORMALS[face]
    const sum =
      lighting.hemisphere.intensity +
      [lighting.key, lighting.fill, lighting.rim].reduce(
        (acc, light) =>
          acc + light.intensity * Math.max(0, dot(n, light.direction)),
        0
      )
    return shadeColor(base, Math.min(1.2, sum))
  }
  const decorColors: Record<CubeFace, string> = {
    top: lit('top'),
    front: lit('front'),
    right: lit('right'),
  }

  return (
    <Box
      sx={{
        p: 2,
        borderRadius: 2,
        border: 1,
        borderColor: 'divider',
        bgcolor: palette.background.default,
        color: palette.text.primary,
      }}>
      <Typography sx={{ fontWeight: 700, mb: 1, color: palette.text.primary }}>
        {themeCase.name}
      </Typography>
      <Stack direction='row' spacing={2} sx={{ alignItems: 'center' }}>
        <Stack sx={{ alignItems: 'center' }}>
          <IsoCube colors={dataColors} edge={scene.scene.data.outline} />
          <Typography variant='caption' sx={{ color: palette.text.secondary }}>
            data（無照明）
          </Typography>
        </Stack>
        <Stack sx={{ alignItems: 'center' }}>
          <IsoCube colors={decorColors} edge={palette.divider} />
          <Typography variant='caption' sx={{ color: palette.text.secondary }}>
            decor（光あり）
          </Typography>
        </Stack>
      </Stack>
      <Box
        component='dl'
        sx={{
          m: 0,
          mt: 1.5,
          display: 'grid',
          gridTemplateColumns: 'auto 1fr',
          columnGap: 1.5,
          rowGap: 0.25,
          // 12px 下限を守るためトークンの sm を使う
          fontSize: fontSizesVariant.sm,
          color: palette.text.secondary,
          '& dd': { m: 0, color: palette.text.primary },
        }}>
        <dt>主光</dt>
        <dd>{lighting.key.intensity}</dd>
        <dt>縁の光</dt>
        <dd>{lighting.rim.intensity}</dd>
        <dt>環境光</dt>
        <dd>{lighting.hemisphere.intensity}</dd>
        <dt>落ち影</dt>
        <dd>{lighting.shadow.opacity}</dd>
      </Box>
    </Box>
  )
}

// ---------------------------------------------------------------------------
// 世界観

const WORLD_NOTES: Record<SpatialWorldId, { product: string; shape: string }> =
  {
    kaze: { product: 'Kaze UX（LP・DS）', shape: '球' },
    eats: { product: 'KazeEats', shape: '立方体' },
    logistics: { product: 'KazeLogistics（sky-kaze）', shape: '四面体' },
    neutral: { product: 'SaaS Dashboard・共通', shape: '円柱' },
  }

const WORLD_IDS = Object.keys(spatialWorld) as SpatialWorldId[]

// ---------------------------------------------------------------------------
// S 規則

const S_RULES = parseProhibitedRows(prohibitedMd, 'S')

const SpatialDesignPage = () => {
  return (
    <DocPage
      eyebrow='Spatial Design'
      title='空間（3D）の考え方'
      lead={
        <>
          3D を「情報の立体（data）」と「意匠の立体（decor）」に分けて扱う。
          画面にあるものは役割を名乗り、2 つを 1 つの部品に混ぜない。
          入力と人間工学は{' '}
          <StoryLink storyId={SPATIAL_STORY_IDS.interaction}>
            Spatial Interaction
          </StoryLink>{' '}
          と{' '}
          <StoryLink storyId={SPATIAL_STORY_IDS.ergonomics}>
            Spatial Ergonomics
          </StoryLink>
          、値の一覧は{' '}
          <StoryLink storyId={SPATIAL_STORY_IDS.tokens}>
            Design Tokens/Spatial
          </StoryLink>{' '}
          にある。
        </>
      }>
      <DocSection
        title='data と decor の違い'
        lead='最初に役割を決める。intent は必須で既定値を持たない。量を読ませるなら data、世界観なら decor。'>
        <SimpleTable
          caption='情報の立体と意匠の立体'
          headers={['観点', 'data（情報の立体）', 'decor（意匠の立体）']}
          rows={ROLE_ROWS}
        />
        <Box
          sx={{
            mt: 3,
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', md: '3fr 2fr' },
            alignItems: 'start',
          }}>
          <DemoFrame caption='data の見本。既定は平面のヒートマップで、立体を選ぶと同じ値の柱になる。どの表示でも要約と一覧を出す。'>
            <Columns3D
              title='地区別の配達件数'
              rows={LOAD_ROWS}
              columns={LOAD_COLUMNS}
              values={LOAD_VALUES}
              unit='件'
              viewId='doc-spatial-design-columns'
              height={280}
              titleComponent='h3'
            />
          </DemoFrame>
          <DemoFrame caption='decor の見本（DepthStack）。aria-hidden で、取り除いても情報は減らない。'>
            <DepthStack scene='kaze' size='card' />
          </DemoFrame>
        </Box>
      </DocSection>

      <DocSection
        title='手段の梯子'
        lead='手段は下の段から選ぶ。目的が下の段で果たせるなら上に登らない。上の段ほど端末の力（RenderTier）に左右される。'>
        <Stack
          component='ol'
          spacing={1.5}
          sx={{ m: 0, pl: 0, listStyle: 'none' }}>
          {LADDER.map((rung, i) => (
            <Box
              component='li'
              key={rung.step}
              sx={{
                p: 2,
                ml: { xs: 0, sm: i * 3 },
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}>
              <Typography sx={{ fontWeight: 700 }}>{rung.step}</Typography>
              <Typography variant='body2' sx={{ mt: 0.5 }}>
                {rung.when}
              </Typography>
              <Typography
                variant='body2'
                color='text.secondary'
                sx={{ mt: 0.5 }}>
                {rung.parts}
              </Typography>
            </Box>
          ))}
        </Stack>
        <Box sx={{ mt: 3 }}>
          <SimpleTable
            caption='tier ごとの描き方（spatialTier.tiers）'
            headers={['tier', 'data', 'decor', 'dpr の上限']}
            rows={TIERS.map((tier) => [
              <Code key='t'>{tier}</Code>,
              spatialTier.tiers[tier].data,
              spatialTier.tiers[tier].decor,
              String(spatialTier.tiers[tier].dprMax),
            ])}
          />
        </Box>
      </DocSection>

      <DocSection
        title='透視と正射影'
        lead='比べるものは奥が縮まない正射影で、どこにあるかを読ませるもの（道のり・地図）は透視で描く。'>
        <ProjectionDemo />
      </DocSection>

      <DocSection
        title='遮蔽と x-ray'
        lead='3D は視点によって情報が隠れる。平面では起きない欠落なので、部品の側で防ぐ。'>
        <XrayDemo />
      </DocSection>

      <DocSection
        title='6 テーマの光'
        lead={
          <>
            data は光を使わず、面係数（top {spatialShade.top} / 光の側{' '}
            {spatialShade.sideLit} / 影の側 {spatialShade.sideShade}
            ）だけで描き分ける。どのテーマでも状態色が同じ意味に読める。光は
            decor だけが持ち、主光は上手前（方位 {spatialLight.key.azimuth}° /
            仰角 {spatialLight.key.elevation}°）から 1
            つ。ダークでは縁の光で輪郭を拾う。
          </>
        }>
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, 1fr)',
              md: 'repeat(3, 1fr)',
            },
          }}>
          {THEME_CASES.map((c) => (
            <LightingCard key={c.key} themeCase={c} />
          ))}
        </Box>
        <Typography variant='body2' color='text.secondary' sx={{ mt: 1.5 }}>
          decor の立方体は、resolveSpatialLighting
          の強さと向き（lightDirection（
          {lightDirection(spatialLight.key.azimuth, spatialLight.key.elevation)
            .map((v) => v.toFixed(2))
            .join(', ')}
          ））から面の明るさを近似した見本。実際の描画は KazeLighting が行う。
        </Typography>
      </DocSection>

      <DocSection
        title='世界観'
        lead='風シリーズの立体は「墨・和紙・風」。製品ごとに基本立体を 1 つ持ち、どの製品も同じ素材と光で描く。ロゴは立体にしない。'>
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
          }}>
          {WORLD_IDS.map((id) => (
            <Box
              key={id}
              sx={{
                p: 2,
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}>
              <DepthStack scene={id} size='card' />
              <Typography sx={{ fontWeight: 700, mt: 1 }}>
                {WORLD_NOTES[id].product}
              </Typography>
              <Typography variant='body2' color='text.secondary'>
                <Code>spatialWorld.{id}</Code> = {spatialWorld[id]}（
                {WORLD_NOTES[id].shape}）
              </Typography>
            </Box>
          ))}
        </Box>
        <Typography variant='body2' color='text.secondary' sx={{ mt: 1.5 }}>
          意匠に使わない色: {spatialDecor.forbiddenColors.join(' / ')}
          （状態と強調に取っておく）。
        </Typography>
      </DocSection>

      <DocSection
        title='S 規則（S01〜S13）'
        lead={
          <>
            禁止パターンの「空間（3D）」。文は
            foundations/prohibited.md（生成物）
            から読んでいる。何が止めるかも同じ表にある。値の上限は{' '}
            <StoryLink storyId={SPATIAL_STORY_IDS.tokens}>
              Design Tokens/Spatial
            </StoryLink>
            。
          </>
        }>
        <Stack spacing={3}>
          {S_RULES.map((rule) => (
            <Box
              component='article'
              key={rule.id}
              aria-labelledby={`rule-${rule.id}`}>
              <Typography
                id={`rule-${rule.id}`}
                component='h3'
                sx={{ fontWeight: 700, mb: 1 }}>
                {rule.id}
              </Typography>
              <DoDont
                doTitle='Do（代わりに）'
                dontTitle="Don't（禁止）"
                doContent={<InlineMd text={rule.instead} />}
                dontContent={<InlineMd text={rule.forbidden} />}
              />
              <Typography
                component='div'
                variant='body2'
                color='text.secondary'
                sx={{ mt: 1 }}>
                止めるもの: <InlineMd text={rule.enforcedBy} />
              </Typography>
            </Box>
          ))}
        </Stack>
      </DocSection>

      <SpatialSeeAlso current='design' />
    </DocPage>
  )
}

export const Principles: StoryObj = {
  name: '考え方と規則',
  render: () => <SpatialDesignPage />,
}
