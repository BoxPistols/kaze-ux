import { Box, Stack, Typography } from '@mui/material'
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'

import {
  CONTAINER_BIG_STEP,
  CONTAINER_GRID_CM,
  ContainerView3D,
  type ContainerItem,
} from '@/components/spatial/container'
import {
  SceneViewport,
  useReducerViewApi,
  ViewControls,
  type ViewControlPreset,
} from '@/components/spatial/core'
import { ToggleButtonGroup } from '@/components/ui/toggle-button'
import { cssEasingFn } from '@/themes/spatialMath'
import {
  spatialCamera,
  spatialInertia,
  spatialInput,
  spatialKeymap,
  type SpatialPointerAction,
} from '@/themes/spatialTokens'
import type { CameraChangeReason, SpatialNavigation } from '@/types/spatial'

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
 * 3D の入力と操作のガイド。foundations/spatial_design.md の第 1 部を、
 * 実際に触れるサンドボックスつきで示す。割り当ては spatialInput.bindings と
 * spatialKeymap から作り、表を手で書かない。
 */
const meta: Meta = {
  title: 'Guide/Spatial Interaction',
  parameters: {
    layout: 'padded',
    docs: { page: null },
  },
}

export default meta

// ---------------------------------------------------------------------------
// 対応表

type Slot = keyof typeof spatialInput.bindings.map

const SLOT_LABELS: Record<Slot, string> = {
  primaryDrag: 'マウスの左ドラッグ',
  secondaryDrag: 'マウスの右ドラッグ',
  modifiedPrimaryDrag: '修飾キー + 左ドラッグ（map は Ctrl/⌘、orbit は Shift）',
  wheel: 'ホイール（修飾キーなし）',
  touchOne: '1 本指のドラッグ',
  touchTwo: '2 本指（ピンチ・ひねり）',
}

const ACTION_LABELS: Record<SpatialPointerAction, string> = {
  pan: '移動',
  rotate: '回転',
  dolly: '拡大・縮小',
  none: 'ページへ譲る',
}

const SLOTS = Object.keys(spatialInput.bindings.map) as Slot[]

const embeddedOverride = (slot: Slot): SpatialPointerAction | undefined =>
  (
    spatialInput.bindings.embedded as Partial<
      Record<Slot, SpatialPointerAction>
    >
  )[slot]

const keyList = (keys: readonly string[]) =>
  keys.map((k) => (k === ' ' ? 'Space' : k)).join(' / ')

const KEY_ROWS: readonly (readonly [string, string, string])[] = [
  [
    '移動',
    `矢印（${spatialKeymap.map.panStep}px）`,
    `Shift + 矢印（${spatialKeymap.orbit.panStep}px）`,
  ],
  [
    '回転',
    `Shift + ←→（${spatialKeymap.map.bearingStep}°）`,
    `←→（${spatialKeymap.orbit.rotateStep}°）`,
  ],
  [
    '傾き',
    `Shift + ↑↓（${spatialKeymap.map.pitchStep}°）`,
    `↑↓（${spatialKeymap.orbit.pitchStep}°）`,
  ],
  [
    '拡大・縮小',
    `${keyList(spatialKeymap.zoom.in)} / ${keyList(spatialKeymap.zoom.out)}（${spatialKeymap.zoom.step} 段。Shift でも増やさない）`,
    '同左',
  ],
  ['既定の視点へ戻す', keyList(spatialKeymap.reset), '同左'],
  ['対象へ寄せる', keyList(spatialKeymap.frame), '同左'],
  [
    '巡回',
    `${keyList(spatialKeymap.next)} で次、${keyList(spatialKeymap.prev)} で前`,
    '同左',
  ],
  ['選ぶ', keyList(spatialKeymap.select), '同左'],
]

// ---------------------------------------------------------------------------
// サンドボックス

const SANDBOX_VALUES = [
  [3, 5, 2, 6],
  [7, 4, 8, 3],
  [2, 6, 5, 9],
  [4, 3, 7, 5],
]

const REASON_LABELS: Record<CameraChangeReason, string> = {
  user: 'ドラッグ・ホイール',
  keyboard: 'キー操作',
  preset: '名前付きの視点',
  reset: '元に戻す',
  follow: '追従',
  frame: '全体を表示',
  program: 'プログラム',
}

/** ドラッグ 1px あたりの回転・傾き（度）。実演用の係数 */
const DRAG_DEG_PER_PX = 0.3

/** 押したボタン・修飾キー・指の数から、どの割り当てを使うか */
const slotOf = (
  e: ReactPointerEvent<HTMLElement>,
  navigation: SpatialNavigation,
  touches: number
): Slot => {
  if (e.pointerType === 'touch') return touches >= 2 ? 'touchTwo' : 'touchOne'
  if (e.button === 2) return 'secondaryDrag'
  const modified = navigation === 'map' ? e.ctrlKey || e.metaKey : e.shiftKey
  return modified ? 'modifiedPrimaryDrag' : 'primaryDrag'
}

const Sandbox = ({
  navigation,
  embedded,
}: {
  navigation: SpatialNavigation
  embedded: boolean
}) => {
  const encoding = navigation === 'map' ? 'geo' : 'compare'
  const { api, camera } = useReducerViewApi({ encoding, mode: 'spatial' })
  const [lastReason, setLastReason] = useState<CameraChangeReason | null>(null)
  const [lastAction, setLastAction] = useState<SpatialPointerAction | null>(
    null
  )
  const drag = useRef<{
    x: number
    y: number
    slot: Slot
    moved: boolean
  } | null>(null)
  const touches = useRef(0)

  useEffect(() => api.onMoveEnd((_c, reason) => setLastReason(reason)), [api])

  const actionOf = (slot: Slot): SpatialPointerAction =>
    (embedded ? embeddedOverride(slot) : undefined) ??
    spatialInput.bindings[navigation][slot]

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') touches.current += 1
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      slot: slotOf(e, navigation, touches.current),
      moved: false,
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    const slop =
      e.pointerType === 'touch'
        ? spatialInput.pointerSlop.touch
        : spatialInput.pointerSlop.mouse
    // 押してから離すまでの移動が遊びを超えるまでは「選ぶ」として扱う
    if (!d.moved && Math.hypot(dx, dy) < slop) return
    const action = actionOf(d.slot)
    setLastAction(action)
    if (action === 'none') return
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId)
    d.moved = true
    if (action === 'pan') api.panBy(-dx, -dy)
    if (action === 'rotate') {
      api.rotateBy(-dx * DRAG_DEG_PER_PX)
      api.pitchBy(dy * DRAG_DEG_PER_PX)
    }
    if (action === 'dolly') api.zoomBy(-dy / 100)
    d.x = e.clientX
    d.y = e.clientY
  }

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch')
      touches.current = Math.max(0, touches.current - 1)
    drag.current = null
  }

  const presets: readonly ViewControlPreset[] =
    navigation === 'map' ? [] : ['top', 'iso']
  const scale =
    navigation === 'map'
      ? 1 + (camera.zoom - spatialCamera.zoom.min) * 0.06
      : camera.zoom

  return (
    <Stack
      direction={{ xs: 'column', md: 'row' }}
      spacing={2}
      sx={{ alignItems: 'flex-start' }}>
      <SceneViewport
        label='操作のサンドボックス'
        kind={navigation === 'map' ? 'map' : 'scene'}
        navigation={navigation}
        api={api}
        embedded={embedded}
        onZoom={(steps) => api.zoomBy(steps)}
        count={SANDBOX_VALUES.flat().length}
        sx={{
          width: { xs: '100%', md: 480 },
          height: 320,
          overflow: 'hidden',
          border: 1,
          borderColor: 'divider',
          borderRadius: 2,
          // 埋め込みでは 1 本指のドラッグをページのスクロールへ譲る
          touchAction: embedded ? 'pan-x pan-y' : 'none',
        }}>
        <Box
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onContextMenu={(e) => e.preventDefault()}
          sx={{
            height: '100%',
            transform: `scale(${Math.max(0.4, Math.min(2.2, scale))}) translate(${-camera.center[0] * 30}px, ${camera.center[1] * 30}px)`,
            cursor: 'grab',
          }}>
          <CssColumnField
            values={SANDBOX_VALUES}
            camera={camera}
            height={320}
            label='4 × 4 の柱（実演用）'
          />
        </Box>
      </SceneViewport>
      <Stack spacing={1.5}>
        <ViewControls api={api} presets={presets} />
        <Box
          sx={{
            fontVariantNumeric: 'tabular-nums',
            fontSize: '0.875rem',
            color: 'text.secondary',
          }}>
          <div>
            pitch {Math.round(camera.pitch)}° / bearing{' '}
            {Math.round(camera.bearing)}°
          </div>
          <div>zoom {camera.zoom.toFixed(2)}</div>
          <div>
            最後の割り当て: {lastAction ? ACTION_LABELS[lastAction] : '—'}
          </div>
          <div>
            最後の視点の変化: {lastReason ? REASON_LABELS[lastReason] : '—'}
          </div>
        </Box>
      </Stack>
    </Stack>
  )
}

const SandboxPanel = () => {
  const [navigation, setNavigation] = useState<SpatialNavigation>('orbit')
  const [embedded, setEmbedded] = useState(true)
  return (
    <DemoFrame
      caption={
        <>
          図を押してフォーカスすると、矢印・Shift + 矢印・+ / -・Home が効く。
          埋め込み（既定）では修飾キーなしのホイールと 1
          本指はページのスクロールに 譲り、案内を{' '}
          {spatialInput.cooperative.hintMs}ms だけ重ねる。Ctrl / ⌘ + ホイールで
          拡大する。視点はどの経路でも clampCamera を通るので、pitch は{' '}
          {navigation === 'map'
            ? spatialCamera.pitch.max
            : spatialCamera.orbit.pitch.max}
          ° を超えない。
        </>
      }>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ mb: 2 }}
        useFlexGap
        flexWrap='wrap'>
        <ToggleButtonGroup
          exclusive
          size='small'
          value={navigation}
          aria-label='動かし方'
          onChange={(next) => {
            if (next === 'map' || next === 'orbit') setNavigation(next)
          }}
          options={[
            { value: 'orbit', label: 'orbit（物を回して見る）' },
            { value: 'map', label: 'map（地面をつかむ）' },
          ]}
        />
        <ToggleButtonGroup
          exclusive
          size='small'
          value={embedded ? 'embedded' : 'fullscreen'}
          aria-label='置き方'
          onChange={(next) => {
            if (next === 'embedded' || next === 'fullscreen')
              setEmbedded(next === 'embedded')
          }}
          options={[
            { value: 'embedded', label: 'ページに埋め込み' },
            { value: 'fullscreen', label: '全画面' },
          ]}
        />
      </Stack>
      {/* 流儀を変えたら視点の状態を作り直す（useReducerViewApi は最初の値で固定） */}
      <Sandbox
        key={`${navigation}-${embedded}`}
        navigation={navigation}
        embedded={embedded}
      />
    </DemoFrame>
  )
}

// ---------------------------------------------------------------------------
// 慣性の曲線

const InertiaCurve = () => {
  const ease = cssEasingFn(spatialInertia.pan.easing)
  const points = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40
    return `${10 + t * 180},${110 - ease(t) * 100}`
  }).join(' ')
  return (
    <Box
      component='svg'
      viewBox='0 0 200 120'
      role='img'
      aria-label={`パンの慣性の減速曲線（${spatialInertia.pan.easing}、最長 ${spatialInertia.pan.maxDuration}ms）`}
      sx={{ width: '100%', maxWidth: 360, color: 'primary.main' }}>
      <line
        x1={10}
        y1={110}
        x2={190}
        y2={110}
        stroke='currentColor'
        strokeOpacity={0.3}
      />
      <line
        x1={10}
        y1={10}
        x2={10}
        y2={110}
        stroke='currentColor'
        strokeOpacity={0.3}
      />
      <polyline
        points={points}
        fill='none'
        stroke='currentColor'
        strokeWidth={2.5}
      />
    </Box>
  )
}

// ---------------------------------------------------------------------------
// MoveMode

const BAY = { width: 240, depth: 160, height: 160 }

const MOVE_ITEMS: ContainerItem[] = [
  {
    id: 'a',
    label: '箱 A',
    size: { width: 80, depth: 60, height: 60 },
    position: { x: 0, y: 0, z: 0 },
    weightKg: 24,
  },
  {
    id: 'b',
    label: '箱 B',
    size: { width: 60, depth: 60, height: 40 },
    position: { x: 100, y: 0, z: 0 },
    weightKg: 12,
  },
  {
    id: 'c',
    label: '箱 C',
    size: { width: 60, depth: 40, height: 40 },
    position: { x: 0, y: 0, z: 90 },
    weightKg: 9,
  },
]

const ESCAPE_LABELS: Record<
  (typeof spatialKeymap.escapeOrder)[number],
  string
> = {
  cancelDrag: 'ドラッグ・移動を取り消す（元の位置へ）',
  clearSelection: '選択を外す',
  exitFullscreen: '全画面を出る',
}

const SpatialInteractionPage = () => (
  <DocPage
    eyebrow='Guide'
    title='3D の入力と操作'
    lead={
      <>
        3D
        の視点は「注視点のまわりを回る」周回カメラだけにする。地図（MapLibre）
        と three は同じ SpatialViewApi
        で動き、ボタン・キー・ジェスチャーの効きは どの部品でも同じ。考え方は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.design}>Spatial Design</StoryLink>
        、上限の根拠は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.ergonomics}>
          Spatial Ergonomics
        </StoryLink>{' '}
        にある。
      </>
    }>
    <DocSection
      title='入力機器ごとの対応表'
      lead='割り当ては spatialInput.bindings の 1 か所だけにある。map は地面をつかんで動かし、orbit は物を回して見る。中ボタンには何も割り当てない（トラックパッドに無いため）。'>
      <SimpleTable
        caption='ポインタとタッチの割り当て'
        headers={['入力', 'map', 'orbit', 'ページに埋め込んだとき']}
        rows={SLOTS.map((slot) => {
          const over = embeddedOverride(slot)
          return [
            SLOT_LABELS[slot],
            ACTION_LABELS[spatialInput.bindings.map[slot]],
            ACTION_LABELS[spatialInput.bindings.orbit[slot]],
            over ? ACTION_LABELS[over] : '同じ',
          ]
        })}
      />
      <Box sx={{ mt: 3 }}>
        <SimpleTable
          caption='キーボード（視点の領域にフォーカスがあるときだけ効く）'
          headers={['操作', 'map', 'orbit']}
          rows={KEY_ROWS}
        />
      </Box>
      <Typography variant='body2' color='text.secondary' sx={{ mt: 1.5 }}>
        1 文字のキーは視点の領域にフォーカスがあるときだけ効かせ、
        aria-keyshortcuts に載せる（WCAG 2.1.4）。IME の変換中のキーは扱わない（
        <Code>spatialKeymap.ignoreWhileComposing</Code>）。
      </Typography>
    </DocSection>

    <DocSection
      title='サンドボックス'
      lead='実際の割り当てと上限で動く。three を使わず CSS 3D で描いているが、視点の計算（cameraReducer・clampCamera）とボタン・キーは本物と同じ。'>
      <SandboxPanel />
    </DocSection>

    <DocSection
      title='クリックとドラッグ'
      lead='押してから離すまでの移動で見分ける。遊び未満なら「選ぶ」、以上なら「視点を動かす」。指は揺れるのでマウスより広く取る。'>
      <ValueList
        items={[
          {
            token: 'spatialInput.pointerSlop.mouse',
            value: `${spatialInput.pointerSlop.mouse}px`,
          },
          {
            token: 'spatialInput.pointerSlop.touch',
            value: `${spatialInput.pointerSlop.touch}px`,
          },
          {
            token: 'spatialInput.longPress',
            value: `${spatialInput.longPress}ms`,
            note: '方位磁針の長押しで真上へ。視点の操作そのものには使わない',
          },
        ]}
      />
    </DocSection>

    <DocSection
      title='慣性'
      lead='慣性はパンにだけ付ける。回転と傾きは手を離した瞬間に止める。手を離した後も視界が回り続けると酔う。'>
      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
          alignItems: 'center',
        }}>
        <InertiaCurve />
        <ValueList
          items={[
            {
              token: 'spatialInertia.pan.maxSpeed',
              value: `${spatialInertia.pan.maxSpeed}px/s`,
            },
            {
              token: 'spatialInertia.pan.deceleration',
              value: `${spatialInertia.pan.deceleration}px/s²`,
            },
            {
              token: 'spatialInertia.pan.maxDuration',
              value: `${spatialInertia.pan.maxDuration}ms`,
            },
            {
              token: 'spatialInertia.rotate',
              value: String(spatialInertia.rotate),
              note: '慣性なし',
            },
            {
              token: 'spatialInertia.pitch',
              value: String(spatialInertia.pitch),
              note: '慣性なし',
            },
          ]}
        />
      </Box>
    </DocSection>

    <DocSection
      title='リセットと北への吸着'
      lead='既定の視点へは常に 1 手で戻れる。勝手に戻す自動リセットはしない。'>
      <Stack component='ul' spacing={0.75} sx={{ m: 0, pl: 2.5 }}>
        <Typography component='li' variant='body2'>
          ViewControls
          の「元の視点に戻す」は既定の視点にいないときだけ押せる。キーは{' '}
          {keyList(spatialKeymap.reset)}。
        </Typography>
        <Typography component='li' variant='body2'>
          方位磁針を押すと北向き、長押し（{spatialInput.longPress}ms）か Shift +
          押すで真上にも戻す。
        </Typography>
        <Typography component='li' variant='body2'>
          北から <Code>spatialCamera.bearingSnap</Code>（
          {spatialCamera.bearingSnap}°）以内で手を離したら北へ寄せる。
        </Typography>
      </Stack>
    </DocSection>

    <DocSection
      title='協調ジェスチャー'
      lead='ページに埋め込んだ 3D は、修飾キーなしのホイールと 1 本指をページのスクロールに譲る。スクロールの途中で図に入っても、ページが止まらない。'>
      <SimpleTable
        caption='置き方ごとの扱い（spatialInput.cooperative）'
        headers={['置き方', '協調ジェスチャー', '拡大の操作']}
        rows={[
          [
            'ページに埋め込み',
            spatialInput.cooperative.embedded ? 'あり' : 'なし',
            'Ctrl / ⌘ + ホイール、2 本指のピンチ',
          ],
          [
            '全画面・「大きく開く」のダイアログ',
            spatialInput.cooperative.fullscreen ? 'あり' : 'なし',
            'ホイール、ピンチ',
          ],
        ]}
      />
      <Typography variant='body2' color='text.secondary' sx={{ mt: 1.5 }}>
        受け付けなかったときは GestureHint を {spatialInput.cooperative.hintMs}
        ms 重ねる。preventDefault はしない。
        上のサンドボックスを「ページに埋め込み」にして、修飾キーなしでホイールを回すと確かめられる。
      </Typography>
    </DocSection>

    <DocSection
      title='Esc'
      lead='Esc を押すたびに 1 段ずつ戻す。1 回で全部を閉じない。'>
      <Stack component='ol' spacing={0.75} sx={{ m: 0, pl: 2.5 }}>
        {spatialKeymap.escapeOrder.map((step) => (
          <Typography component='li' variant='body2' key={step}>
            {ESCAPE_LABELS[step]}（<Code>{step}</Code>）
          </Typography>
        ))}
      </Stack>
    </DocSection>

    <DocSection
      title='MoveMode（ドラッグの代わり）'
      lead={
        <>
          立体の中で物を動かすドラッグには、必ずキーボードの代わりを付ける（WCAG
          2.5.7）。荷物を選んで Enter で入り、矢印で {CONTAINER_GRID_CM}
          cm、Shift + 矢印で {CONTAINER_GRID_CM * CONTAINER_BIG_STEP}cm、PageUp
          / PageDown で上下、Enter で確定、Esc
          で取り消す。タッチでは操作メニューから入り、 一覧の数値でも動かせる。
        </>
      }>
      <DemoFrame caption='平面（2 面図）でも立体でも同じキーで動く。重なる位置・荷台の外では確定しない。'>
        <ContainerView3D
          title='MoveMode の見本'
          bay={BAY}
          items={MOVE_ITEMS}
          editable
          viewId='doc-spatial-interaction-move'
          height={300}
          titleComponent='h3'
        />
      </DemoFrame>
    </DocSection>

    <SpatialSeeAlso current='interaction' />
  </DocPage>
)

export const Overview: StoryObj = {
  name: 'Overview',
  render: () => <SpatialInteractionPage />,
}
