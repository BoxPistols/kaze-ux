import { Box, Slider, Stack, Typography } from '@mui/material'
import { useState } from 'react'

import {
  resolveRenderTier,
  tierStatusKey,
  useRenderTier,
  useSpatialReducedMotion,
  type RenderTierInput,
} from '@/components/spatial/core'
import { Button } from '@/components/ui/Button'
import { ToggleButtonGroup } from '@/components/ui/toggle-button'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import { cameraTransitionMs, projectedHitRadius } from '@/themes/spatialMath'
import {
  spatialCamera,
  spatialDecor,
  spatialDuration,
  spatialHit,
  spatialLabel,
  spatialMotion,
  spatialTier,
  type SpatialDurationKind,
} from '@/themes/spatialTokens'
import type { RenderTier } from '@/types/spatial'

import {
  Code,
  CssColumnField,
  DemoFrame,
  DocPage,
  DocSection,
  SimpleTable,
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
  ValueList,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * 3D の人間工学のガイド。foundations/spatial_design.md の第 2 部を、
 * 上限で止まるスライダーや当たり判定の可視化で示す。値はすべて spatialTokens
 * と spatialMath から読む。
 */
const meta: Meta = {
  title: 'Guide/Spatial Ergonomics',
  parameters: {
    layout: 'padded',
    docs: { page: null },
  },
}

export default meta

// ---------------------------------------------------------------------------
// pitch と FOV

const FIELD = [
  [3, 6, 4, 7, 2],
  [5, 2, 8, 3, 6],
  [4, 7, 3, 9, 5],
  [6, 3, 5, 4, 8],
]

const FIELD_HEIGHT = 300

/** 縦の画角から CSS の perspective（視点から画面までの距離 px）を求める */
const perspectiveForFov = (fovDeg: number, heightPx: number) =>
  heightPx / 2 / Math.tan(((fovDeg / 2) * Math.PI) / 180)

/** スライダーで選べる幅（上限の外まで動かせるようにして、止まる様子を見せる） */
const PITCH_SLIDER = { min: 0, max: 90 }
const FOV_SLIDER = { min: 15, max: 75 }

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v))

const CameraLimitsDemo = () => {
  const [pitch, setPitch] = useState<number>(spatialCamera.preset.tilted.pitch)
  const [fov, setFov] = useState<number>(spatialCamera.fov)
  const [blocked, setBlocked] = useState<'pitch' | 'fov' | null>(null)
  const fovRange = spatialCamera.fovRange

  return (
    <DemoFrame
      caption={
        <>
          スライダーは上限の外まで動かせるが、値は{' '}
          <Code>spatialCamera.pitch.max</Code>（{spatialCamera.pitch.max}°）と{' '}
          <Code>spatialCamera.fovRange</Code>（{fovRange.min}〜{fovRange.max}
          °）で止まる。 DS の部品では clampCamera
          が同じ上限をかけるので、アプリが外すことはできない。 FOV は{' '}
          <Code>spatialCamera.fov</Code>（{spatialCamera.fov}°）に固定し、
          ズームの代わりに変えない。
        </>
      }>
      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
          alignItems: 'start',
        }}>
        <CssColumnField
          values={FIELD}
          camera={{ pitch, bearing: spatialCamera.preset.tilted.bearing }}
          perspectivePx={perspectiveForFov(fov, FIELD_HEIGHT)}
          height={FIELD_HEIGHT}
          label={`見下ろす角度 ${pitch}°、縦の画角 ${fov}° で描いた柱`}
        />
        <Stack spacing={3}>
          <Box>
            <Typography id='pitch-slider-label' sx={{ fontWeight: 700 }}>
              見下ろす角度（pitch）: {pitch}°
            </Typography>
            <Slider
              aria-labelledby='pitch-slider-label'
              valueLabelDisplay='off'
              min={PITCH_SLIDER.min}
              max={PITCH_SLIDER.max}
              value={pitch}
              marks={[
                { value: spatialCamera.preset.top.pitch, label: '真上' },
                { value: spatialCamera.pitch.max, label: '上限' },
              ]}
              onChange={(_e, value) => {
                const raw = Array.isArray(value) ? value[0] : value
                const next = clamp(
                  raw,
                  spatialCamera.pitch.min,
                  spatialCamera.pitch.max
                )
                setBlocked(raw !== next ? 'pitch' : null)
                setPitch(next)
              }}
            />
          </Box>
          <Box>
            <Typography id='fov-slider-label' sx={{ fontWeight: 700 }}>
              縦の画角（FOV）: {fov.toFixed(fov % 1 === 0 ? 0 : 2)}°
            </Typography>
            <Slider
              aria-labelledby='fov-slider-label'
              valueLabelDisplay='off'
              min={FOV_SLIDER.min}
              max={FOV_SLIDER.max}
              step={0.01}
              value={fov}
              marks={[
                { value: fovRange.min, label: `${fovRange.min}` },
                { value: spatialCamera.fov, label: '既定' },
                { value: fovRange.max, label: `${fovRange.max}` },
              ]}
              onChange={(_e, value) => {
                const raw = Array.isArray(value) ? value[0] : value
                const next = clamp(raw, fovRange.min, fovRange.max)
                setBlocked(raw !== next ? 'fov' : null)
                setFov(next)
              }}
            />
          </Box>
          <Typography
            role='status'
            variant='body2'
            sx={{ minHeight: '1.5em', fontWeight: 700 }}>
            {blocked === 'pitch' &&
              `pitch は ${spatialCamera.pitch.max}° で止めた。これ以上寝かせると奥が潰れ、地平と空が入る`}
            {blocked === 'fov' &&
              `FOV は ${fovRange.min}〜${fovRange.max}° の外に出さない。広げると手前が歪み、狭めると奥行きが消える`}
          </Typography>
          <Stack direction='row' spacing={1} useFlexGap flexWrap='wrap'>
            <Button
              variant='outline'
              size='sm'
              onClick={() => {
                setPitch(spatialCamera.preset.tilted.pitch)
                setFov(spatialCamera.fov)
                setBlocked(null)
              }}>
              既定に戻す
            </Button>
          </Stack>
        </Stack>
      </Box>
    </DemoFrame>
  )
}

// ---------------------------------------------------------------------------
// 当たり判定

type PointerKind = 'fine' | 'coarse'

/** 奥行きの違う 3 つの対象（ワールドの半径と、カメラからの距離） */
const HIT_TARGETS = [
  { name: '手前', distance: 4 },
  { name: '中ほど', distance: 9 },
  { name: '奥', distance: 18 },
] as const

const HIT_WORLD_RADIUS = 0.25
const HIT_VIEWPORT = 600

const HitTargetDemo = () => {
  const [pointer, setPointer] = useState<PointerKind>('fine')
  return (
    <DemoFrame
      caption={
        <>
          透視では奥の物ほど小さく見える。押せる大きさは見た目と切り離し、
          projectedHitRadius で画面の px として保証する。マウス・ペンは{' '}
          {spatialHit.fine}px、指は {spatialHit.coarse}px を下回らない（WCAG
          2.5.8）。候補が {spatialHit.disambiguateGap}px 以内に複数あれば、
          どれを選ぶかを一覧で尋ねる。
        </>
      }>
      <ToggleButtonGroup
        exclusive
        size='small'
        value={pointer}
        aria-label='入力機器'
        onChange={(next) => {
          if (next === 'fine' || next === 'coarse') setPointer(next)
        }}
        options={[
          { value: 'fine', label: `マウス・ペン（${spatialHit.fine}px）` },
          { value: 'coarse', label: `指（${spatialHit.coarse}px）` },
        ]}
      />
      <Stack
        direction='row'
        spacing={4}
        useFlexGap
        flexWrap='wrap'
        sx={{ mt: 3, alignItems: 'flex-end' }}>
        {HIT_TARGETS.map((target) => {
          const r = projectedHitRadius(
            HIT_WORLD_RADIUS,
            {
              projection: 'perspective',
              distance: target.distance,
              viewportHeightPx: HIT_VIEWPORT,
            },
            pointer
          )
          const hit = r.hitRadiusPx * 2
          const seen = Math.max(2, r.projectedRadiusPx * 2)
          return (
            <Stack key={target.name} spacing={1} sx={{ alignItems: 'center' }}>
              <Box
                aria-hidden='true'
                sx={{
                  width: hit,
                  height: hit,
                  borderRadius: '50%',
                  border: 2,
                  borderStyle: 'dashed',
                  borderColor: 'primary.main',
                  display: 'grid',
                  placeItems: 'center',
                }}>
                <Box
                  sx={{
                    width: seen,
                    height: seen,
                    borderRadius: '50%',
                    bgcolor: 'text.primary',
                  }}
                />
              </Box>
              <Typography variant='body2' sx={{ fontWeight: 700 }}>
                {target.name}
              </Typography>
              <Typography
                variant='caption'
                color='text.secondary'
                sx={{ fontVariantNumeric: 'tabular-nums' }}>
                見た目 {r.projectedRadiusPx.toFixed(1)} / 押せる{' '}
                {r.hitRadiusPx.toFixed(1)}px（半径）
              </Typography>
            </Stack>
          )
        })}
      </Stack>
    </DemoFrame>
  )
}

// ---------------------------------------------------------------------------
// 名札の最小サイズ

/** 透視での縮み（手前 1・中ほど・奥） */
const LABEL_DEPTHS = [1, 0.7, 0.45] as const

const LabelSizeDemo = () => (
  <DemoFrame
    caption={
      <>
        左は 3D の面に貼った文字（透視で縮む）。右は DS の名札（Label3D）で、
        常に正面を向き、遠くても <Code>spatialLabel.minFontPx</Code>（
        {spatialLabel.minFontPx}px）を割らない（
        <Code>spatialLabel.sizeAttenuation</Code> ={' '}
        {String(spatialLabel.sizeAttenuation)}）。数値は{' '}
        {spatialLabel.numberFontPx}px、縁取りは {spatialLabel.haloPx}px、
        背景とのコントラストは {spatialLabel.minContrast}:1 以上。
      </>
    }>
    <Box
      sx={{
        display: 'grid',
        gap: 3,
        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
      }}>
      {(['attenuated', 'billboard'] as const).map((kind) => (
        <Box key={kind}>
          <Typography sx={{ fontWeight: 700, mb: 1 }}>
            {kind === 'attenuated' ? "Don't: 縮める" : 'Do: 縮めない'}
          </Typography>
          <Stack spacing={1}>
            {LABEL_DEPTHS.map((scale) => (
              <Box
                key={scale}
                sx={{ height: 32, display: 'flex', alignItems: 'center' }}>
                <Box
                  component='span'
                  sx={{
                    px: 1,
                    borderRadius: 1,
                    bgcolor: 'background.default',
                    border: 1,
                    borderColor: 'divider',
                    fontSize: spatialLabel.numberFontPx,
                    fontWeight: 700,
                    // 縮める見本は文字の大きさを変えず、見え方だけを縮める
                    // （描画された文字の大きさを測る検査に掛からないように）
                    transform:
                      kind === 'attenuated' ? `scale(${scale})` : 'none',
                    transformOrigin: 'left center',
                  }}>
                  東京 12件
                </Box>
              </Box>
            ))}
          </Stack>
        </Box>
      ))}
    </Box>
  </DemoFrame>
)

// ---------------------------------------------------------------------------
// reduced motion

const RISE = [4, 7, 3, 9, 5] as const

const RiseColumns = ({
  raised,
  reduced,
}: {
  raised: boolean
  reduced: boolean
}) => {
  const max = Math.max(...RISE)
  return (
    <Stack
      direction='row'
      spacing={1.5}
      sx={{ alignItems: 'flex-end', height: 140 }}>
      {RISE.map((v, i) => (
        <Stack key={i} spacing={0.5} sx={{ alignItems: 'center' }}>
          <Box
            aria-hidden='true'
            sx={{
              width: 24,
              // 0 でも位置が分かるよう台座を残す
              height: raised ? 6 + (v / max) * 110 : 6,
              bgcolor: 'primary.main',
              borderRadius: 0.5,
              transitionProperty: 'height',
              transitionDuration: `${spatialDuration('rise', reduced)}ms`,
              transitionDelay: `${spatialDuration('riseStagger', reduced) * i}ms`,
              transitionTimingFunction: spatialDecor.easing,
            }}
          />
          <Typography variant='caption'>{v}</Typography>
        </Stack>
      ))}
    </Stack>
  )
}

const DURATION_KINDS: readonly SpatialDurationKind[] = [
  'focus',
  'reset',
  'tilt',
  'rise',
  'riseStagger',
  'sink',
  'flatten',
  'follow',
  'crossfade',
  'journeyIntro',
]

const ReducedMotionDemo = () => {
  const [raised, setRaised] = useState(true)
  const systemReduced = useSpatialReducedMotion()
  return (
    <DemoFrame
      caption={
        <>
          左は通常、右は「動きを減らす」。高さ（量）・陰影・遮蔽・平面と立体の切替は
          残し、途中の動きだけを省く。いまの判定:{' '}
          {systemReduced ? '減らす' : '減らさない'}
          （OS の設定と DS の設定の OR。ツールバーの「3D
          の動き」でも変えられる）。
        </>
      }>
      <Button
        variant='outline'
        size='sm'
        aria-pressed={raised}
        onClick={() => setRaised((v) => !v)}>
        {raised ? '柱を沈める' : '柱を立てる'}
      </Button>
      <Box
        sx={{
          mt: 2,
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
        }}>
        {([false, true] as const).map((reduced) => (
          <Box key={String(reduced)}>
            <Typography sx={{ fontWeight: 700, mb: 1 }}>
              {reduced
                ? '動きを減らす（0ms）'
                : `通常（${spatialMotion.rise}ms）`}
            </Typography>
            <RiseColumns raised={raised} reduced={reduced} />
          </Box>
        ))}
      </Box>
    </DemoFrame>
  )
}

// ---------------------------------------------------------------------------
// tier

/** 端末の例。resolveRenderTier に実際に通して段を出す */
const DEVICE_CASES: readonly { name: string; input: RenderTierInput }[] = [
  {
    name: 'GPU のあるノート PC',
    input: {
      support: {
        available: true,
        webgl2: true,
        renderer: 'GPU',
        software: false,
      },
      hardwareConcurrency: 8,
      deviceMemory: 8,
    },
  },
  {
    name: 'スマートフォン（指で操作）',
    input: {
      support: {
        available: true,
        webgl2: true,
        renderer: 'GPU',
        software: false,
      },
      hardwareConcurrency: 6,
      coarsePointer: true,
    },
  },
  {
    name: 'GPU 名を隠すブラウザ',
    input: {
      support: {
        available: true,
        webgl2: true,
        renderer: null,
        software: false,
      },
    },
  },
  {
    name: 'ソフトウェア描画（SwiftShader）',
    input: {
      support: {
        available: true,
        webgl2: true,
        renderer: 'SwiftShader',
        software: true,
      },
      hardwareConcurrency: 8,
    },
  },
  {
    name: 'データセーバー',
    input: {
      support: {
        available: true,
        webgl2: true,
        renderer: 'GPU',
        software: false,
      },
      hardwareConcurrency: 8,
      saveData: true,
    },
  },
  {
    name: '強制カラー（ハイコントラスト）',
    input: {
      support: {
        available: true,
        webgl2: true,
        renderer: 'GPU',
        software: false,
      },
      forcedColors: true,
    },
  },
  {
    name: 'WebGL が無い',
    input: { support: { available: false, reason: 'no-api' } },
  },
]

const TierDemo = () => {
  const current = useRenderTier()
  const t = useDsMessages().spatial.status
  const statusOf = (tier: RenderTier) => {
    const key = tierStatusKey({ tier, reason: 'override' })
    return key ? t[key] : '立体を描ける'
  }
  return (
    <Stack spacing={3}>
      <Typography role='status' sx={{ fontWeight: 700 }}>
        この端末の段: {current.tier}（理由: {current.reason}）
      </Typography>
      <SimpleTable
        caption='端末の例と、resolveRenderTier が決める段'
        headers={['端末', 'tier', '理由', 'data', 'decor']}
        rows={DEVICE_CASES.map((c) => {
          const r = resolveRenderTier(c.input)
          return [
            c.name,
            <Code key='t'>{r.tier}</Code>,
            r.reason,
            spatialTier.tiers[r.tier].data,
            spatialTier.tiers[r.tier].decor,
          ]
        })}
      />
      <SimpleTable
        caption='段ごとの描き方と、平面で描くときの文言'
        headers={['tier', 'dpr の上限', 'antialias', '平面・静止画の理由']}
        rows={(['high', 'medium', 'low', 'off'] as const).map((tier) => [
          <Code key='t'>{tier}</Code>,
          String(spatialTier.tiers[tier].dprMax),
          spatialTier.tiers[tier].antialias ? 'あり' : 'なし',
          statusOf(tier),
        ])}
      />
    </Stack>
  )
}

// ---------------------------------------------------------------------------
// 3D 酔い

const TURN_EXAMPLES = [30, 90, 150] as const

const SpatialErgonomicsPage = () => (
  <DocPage
    eyebrow='Guide'
    title='3D の人間工学'
    lead={
      <>
        立体は平面より多くを読み取れる一方で、目と前庭への負担・当たり判定の縮み・
        隠れる情報という平面に無い問題を持ち込む。上限はすべてトークンにあり、DS
        の 部品の側で強制する。2D の基本は{' '}
        <StoryLink storyId='guide-ergonomics--overview'>Ergonomics</StoryLink>、
        操作は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.interaction}>
          Spatial Interaction
        </StoryLink>{' '}
        にある。
      </>
    }>
    <DocSection
      title='見下ろす角度と画角は上限で止まる'
      lead='見下ろしすぎると奥が潰れて距離も量も読めない。画角を広げると手前が歪み、周辺の動きが増えて酔う。ロールは常に 0。'>
      <CameraLimitsDemo />
    </DocSection>

    <DocSection
      title='当たり判定'
      lead='奥の対象ほど小さく見えても、押せる大きさは画面の px で保証する。'>
      <HitTargetDemo />
    </DocSection>

    <DocSection
      title='名札の最小サイズ'
      lead='文字は 3D の面に貼らず、常に正面を向く DOM の名札で描く。WebGL の中には描かない。'>
      <LabelSizeDemo />
    </DocSection>

    <DocSection
      title='動きを減らす設定'
      lead='prefers-reduced-motion と DS の設定（SpatialPreferences）のどちらかが「減らす」なら、自動の動きをすべて省き、結果へ直接切り替える。'>
      <ReducedMotionDemo />
      <Box sx={{ mt: 3 }}>
        <SimpleTable
          caption='spatialDuration（通常と、動きを減らすとき）'
          headers={['種類', '通常', '減らす']}
          rows={DURATION_KINDS.map((kind) => [
            <Code key='k'>{kind}</Code>,
            `${spatialDuration(kind, false)}ms`,
            `${spatialDuration(kind, true)}ms`,
          ])}
        />
      </Box>
    </DocSection>

    <DocSection
      title='描画の段（tier）'
      lead='端末の力で描き方を決め、意匠から先に省く。どの段でも情報は欠けない。ツールバーの「3D の段」で段を固定して確かめられる。'>
      <TierDemo />
    </DocSection>

    <DocSection
      title='3D 酔い'
      lead='酔いは「目に見える動き」と「体が感じる動き」の食い違いで起きる。原因ごとに上限で抑える。'>
      <SimpleTable
        caption='原因と抑え方'
        headers={['原因', '抑え方', '値']}
        rows={[
          [
            '予期しない視点の動き',
            '自動の移動は短く遅く。data の自動回転はしない',
            `回転 ${spatialMotion.maxRotateSpeed}°/s・傾き ${spatialMotion.maxPitchSpeed}°/s まで、${spatialMotion.flyMax}ms まで`,
          ],
          [
            '手を離した後も回り続ける',
            '回転と傾きに慣性を付けない',
            'spatialInertia.rotate / pitch = null',
          ],
          [
            '地平の傾き・上下の反転',
            'ロール 0、pitch の上限、真下へ回り込ませない',
            `roll ${spatialCamera.roll}°、pitch ≤ ${spatialCamera.pitch.max}°`,
          ],
          ['広い画角と周辺の流れ', 'FOV を固定する', `${spatialCamera.fov}°`],
          [
            '回転と拡大が同時に大きく動く',
            '回転量が大きいときは飛ばずに溶かす（crossfade）',
            `${spatialMotion.crossfadeAboveDeg}° を超えたら ${spatialMotion.crossfade}ms`,
          ],
          [
            'コマ落ち',
            'tier を自動で下げる',
            `${spatialTier.downgrade.minFps}fps 未満が ${spatialTier.downgrade.sustainMs}ms 続いたら 1 段下げる`,
          ],
          [
            '読んでいる最中に背景が動く',
            '意匠の動きは遅く小さく、止める',
            `${spatialDecor.maxRotateDegPerSec}°/s まで、${spatialDecor.autoStopMs}ms で止める`,
          ],
        ]}
      />
      <Box sx={{ mt: 3 }}>
        <ValueList
          items={TURN_EXAMPLES.map((deg) => {
            const ms = cameraTransitionMs(
              { pitch: 0, bearing: 0 },
              { pitch: 0, bearing: deg }
            )
            return {
              token: `cameraTransitionMs（向きを ${deg}° 回す）`,
              value: `${ms}ms`,
              note:
                deg > spatialMotion.crossfadeAboveDeg
                  ? '飛ばずに結果の視点へ溶かす'
                  : `${spatialMotion.maxRotateSpeed}°/s を超えない長さ`,
            }
          })}
        />
      </Box>
    </DocSection>

    <SpatialSeeAlso current='ergonomics' />
  </DocPage>
)

export const Overview: StoryObj = {
  name: 'Overview',
  render: () => <SpatialErgonomicsPage />,
}
