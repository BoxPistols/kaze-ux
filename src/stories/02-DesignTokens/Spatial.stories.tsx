import { Box, Stack, Typography } from '@mui/material'
import { useMemo, type ReactNode } from 'react'

import { createSceneTheme } from '@/components/spatial/core'
import { COLOR_SCHEMES } from '@/themes/colorToken'
import * as spatialTokens from '@/themes/spatialTokens'
import { createSpatialCssVars } from '@/themes/spatialTokens'
import { createDarkTheme, createLightTheme } from '@/themes/theme'

import {
  Code,
  DocPage,
  DocSection,
  flattenTokens,
  SimpleTable,
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * 空間（3D）のトークンの一覧。src/themes/spatialTokens.ts の書き出しを
 * そのまま読んで表にする（手で書かないので、値を足しても表が遅れない）。
 */
const meta: Meta = {
  title: 'Design Tokens/Spatial',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          '空間（3D）のトークン。単一ソースは src/themes/spatialTokens.ts。地図に固有の値は Design Tokens/Map and 3D にある。',
      },
    },
  },
}

export default meta

/** トークンの群れの説明。書き出しに足されたものは説明なしでも表に出す */
const GROUP_NOTES: Record<string, string> = {
  spatialCamera: '視点（角度は度）。pitch の上限・FOV・名前付きの視点・投影',
  spatialMotion: '視点とデータの動きの時間（ms）と、自動の動きの速さの上限',
  spatialInertia: '慣性。パンにだけ付け、回転と傾きは null',
  spatialInput: 'ポインタとタッチ。遊び・長押し・協調ジェスチャー・割り当て',
  spatialKeymap: 'キーボード。map は MapLibre の KeyboardHandler と同じ値',
  spatialHit: '当たり判定（px）',
  spatialLabel: '名札（px）',
  spatialEmphasis: 'ホバー・選択・隠れた部分の強調',
  spatialShade: 'data の無照明の面係数',
  spatialLight: 'decor の光（方位・仰角は度）',
  spatialShadow: '影',
  spatialMaterial: '材質（墨・和紙・霞）',
  spatialDepth: '奥行きの階層・霧・被写界深度',
  spatialDecor: 'decor（CSS 3D と WebGL の意匠）',
  spatialTier: '描画の段と格下げの条件',
  spatialWorld: '製品ごとの基本立体',
  spatialBreakpoint: '平面で描く画面幅',
  SOFTWARE_RENDERER_PATTERN: 'ソフトウェア描画の renderer 名（low に落とす）',
  TIER_OVERRIDE_KEY: 'tier を固定する localStorage のキー',
  TIER_OVERRIDE_PARAM: 'tier を固定する URL のパラメータ',
}

/** 関数（spatialDuration・createSpatialCssVars）を除いた書き出し */
const TOKEN_GROUPS = Object.entries(spatialTokens).filter(
  ([, value]) => typeof value !== 'function'
)

const CSS_VARS_DEFAULT = createSpatialCssVars(false)
const CSS_VARS_REDUCED = createSpatialCssVars(true)

const CSS_USAGE = `import { createSpatialCssVars } from '@/themes/spatialTokens'

// reduced のときは動き（傾き・浮き・視差・戻り）だけを 0 にする
const vars = createSpatialCssVars(reducedMotion)

<Box sx={{ ...vars, perspective: 'var(--kaze-3d-perspective)' }}>
  <Box sx={{ transform: 'translateZ(calc(var(--kaze-3d-layer-gap) * -1))' }} />
</Box>`

// ---------------------------------------------------------------------------
// 照明の行列

interface LightingColumn {
  key: string
  name: string
  lighting: ReturnType<typeof createSceneTheme>['decor']['lighting']
  ground: string
}

const Swatch = ({ color }: { color: string }) => (
  <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
    <Box
      aria-hidden='true'
      sx={{
        width: 16,
        height: 16,
        flexShrink: 0,
        borderRadius: 0.5,
        border: 1,
        borderColor: 'divider',
        bgcolor: color,
      }}
    />
    <Box component='span' sx={{ fontFamily: 'var(--kaze-font-mono)' }}>
      {color}
    </Box>
  </Stack>
)

const LightingMatrix = () => {
  const columns = useMemo<LightingColumn[]>(
    () =>
      COLOR_SCHEMES.flatMap((scheme) =>
        (['light', 'dark'] as const).map((mode) => {
          const t =
            mode === 'light'
              ? createLightTheme(scheme)
              : createDarkTheme(scheme)
          const scene = createSceneTheme(t.palette)
          return {
            key: `${scheme}-${mode}`,
            name: `${scheme} / ${mode}`,
            lighting: scene.decor.lighting,
            ground: scene.ground,
          }
        })
      ),
    []
  )
  const rows: { label: string; cell: (c: LightingColumn) => ReactNode }[] = [
    { label: '主光の強さ', cell: (c) => c.lighting.key.intensity },
    { label: '主光の色', cell: (c) => <Swatch color={c.lighting.key.color} /> },
    { label: '補助光の強さ', cell: (c) => c.lighting.fill.intensity },
    { label: '縁の光の強さ', cell: (c) => c.lighting.rim.intensity },
    {
      label: '縁の光の色',
      cell: (c) => <Swatch color={c.lighting.rim.color} />,
    },
    { label: '環境光の強さ', cell: (c) => c.lighting.hemisphere.intensity },
    {
      label: '空の色',
      cell: (c) => <Swatch color={c.lighting.hemisphere.sky} />,
    },
    {
      label: '地の色',
      cell: (c) => <Swatch color={c.lighting.hemisphere.ground} />,
    },
    { label: '落ち影の濃さ', cell: (c) => c.lighting.shadow.opacity },
    { label: '接地影の濃さ', cell: (c) => c.lighting.shadow.contactOpacity },
    { label: 'トーンマッピング', cell: (c) => c.lighting.toneMapping },
  ]
  return (
    <SimpleTable
      caption='6 テーマの decor の光（resolveSpatialLighting の結果）'
      headers={['', ...columns.map((c) => c.name)]}
      rows={rows.map((row) => [
        <Typography key='l' variant='body2' sx={{ fontWeight: 700 }}>
          {row.label}
        </Typography>,
        ...columns.map((c) => row.cell(c)),
      ])}
    />
  )
}

const SpatialTokensPage = () => (
  <DocPage
    eyebrow='Design Tokens'
    title='Spatial（3D）'
    lead={
      <>
        地図・three・CSS 3D に共通の値。src/themes/spatialTokens.ts の書き出しを
        そのまま読んで表にしている。地図に固有の値（地の色・経路の線・マーカー）は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.mapAnd3D}>Map and 3D</StoryLink>
        、値の理由は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.design}>
          Spatial Design
        </StoryLink>{' '}
        と{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.ergonomics}>
          Spatial Ergonomics
        </StoryLink>{' '}
        にある。
      </>
    }>
    <DocSection
      title='CSS 変数'
      lead='CSS 3D の意匠（DepthStack・DepthCard）が参照する。動きを減らすときは、動きに関わる値だけを 0 にし、形（perspective と層の間隔）は残す。'>
      <SimpleTable
        caption='createSpatialCssVars'
        headers={['変数', '通常', '動きを減らす']}
        rows={Object.keys(CSS_VARS_DEFAULT).map((name) => [
          <Code key='n'>{name}</Code>,
          CSS_VARS_DEFAULT[name],
          CSS_VARS_REDUCED[name],
        ])}
      />
      <Box
        component='pre'
        tabIndex={0}
        sx={{
          mt: 2,
          mb: 0,
          p: 2,
          overflowX: 'auto',
          border: 1,
          borderColor: 'divider',
          borderRadius: 2,
          bgcolor: 'action.hover',
          fontFamily: 'var(--kaze-font-mono)',
          fontSize: '0.86rem',
          lineHeight: 1.6,
        }}>
        {CSS_USAGE}
      </Box>
    </DocSection>

    <DocSection
      title='照明の行列'
      lead='光を持つのは decor だけ。色は sceneTheme がテーマのパレットから導くので、6 テーマで自動に切り替わる。data は光を使わない（toneMapping は none）。'>
      <LightingMatrix />
    </DocSection>

    <DocSection
      title='全トークン'
      lead='書き出しの順に並べる。値を足すと、ここにも自動で出る。'>
      <Stack spacing={4}>
        {TOKEN_GROUPS.map(([name, value]) => (
          <Box component='section' key={name} aria-labelledby={`token-${name}`}>
            <Typography
              id={`token-${name}`}
              component='h3'
              sx={{ fontWeight: 700, fontFamily: 'var(--kaze-font-mono)' }}>
              {name}
            </Typography>
            {GROUP_NOTES[name] && (
              <Typography variant='body2' color='text.secondary' sx={{ mb: 1 }}>
                {GROUP_NOTES[name]}
              </Typography>
            )}
            <SimpleTable
              caption={name}
              headers={['トークン', '値']}
              rows={flattenTokens(name, value).map((row) => [
                <Code key='p'>{row.path}</Code>,
                <Code key='v'>{row.value}</Code>,
              ])}
            />
          </Box>
        ))}
      </Stack>
    </DocSection>

    <SpatialSeeAlso current='tokens' />
  </DocPage>
)

export const Tokens: StoryObj = {
  name: 'トークンの一覧',
  render: () => <SpatialTokensPage />,
}
