import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import ViewInArIcon from '@mui/icons-material/ViewInAr'
import { Box, Stack, Typography } from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { useEffect, useRef, useState } from 'react'

import {
  cameraCssTransform,
  useSpatialReducedMotion,
} from '@/components/spatial/core'
import { AnimatedNumber } from '@/components/ui/animated-number'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/status-badge'
import { mapCamera, mapColumn, mapRoute } from '@/themes/mapTokens'
import { kazeEasing } from '@/themes/motion'
import {
  spatialDecor,
  spatialDuration,
  spatialEmphasis,
} from '@/themes/spatialTokens'

import {
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta: Meta = {
  title: 'Design Philosophy/Motion and Depth',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          '動くものを扱う画面で、動きと奥行きを「いま何が起きているか」を伝える手段として使うための原則。KazeLogistics の地図で組んだものを見本にした。',
      },
    },
  },
}

export default meta

const Section = ({
  title,
  lead,
  children,
}: {
  title: string
  lead: string
  children: React.ReactNode
}) => (
  <Box component='section' sx={{ mb: 10 }}>
    <Typography variant='h5' component='h2' sx={{ fontWeight: 700, mb: 1 }}>
      {title}
    </Typography>
    <Typography sx={{ color: 'text.secondary', mb: 4, maxWidth: 720 }}>
      {lead}
    </Typography>
    {children}
  </Box>
)

const Stage = ({ children }: { children: React.ReactNode }) => (
  <Box
    sx={{
      p: 4,
      border: 1,
      borderColor: 'divider',
      borderRadius: 2,
      bgcolor: 'background.paper',
      maxWidth: 720,
    }}>
    {children}
  </Box>
)

// --- 1. 動きは状態を表す / 済んだものと残りを描き分ける ---

const ROUTE_PATH = 'M 24 132 C 140 20, 230 190, 340 96 S 540 40, 616 108'

/** 走る時間（ms）。見本として 1 往路を短く再現する */
const TRIP_MS = 9000

const RouteDemo = () => {
  const theme = useTheme()
  // OS の設定と DS の設定（ツールバーの「3D の動き」を含む）の OR
  const reducedMotion = useSpatialReducedMotion()
  const pathRef = useRef<SVGPathElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0.35)
  const [length, setLength] = useState(0)

  useEffect(() => {
    if (pathRef.current) setLength(pathRef.current.getTotalLength())
  }, [])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const delta = (now - last) / TRIP_MS
      last = now
      setProgress((p) => (p + delta >= 1 ? 0 : p + delta))
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const point =
    pathRef.current && length > 0
      ? pathRef.current.getPointAtLength(length * progress)
      : { x: 24, y: 132 }
  const color = theme.palette.primary.main
  const flowing = playing && !reducedMotion

  return (
    <Stage>
      <Box
        component='svg'
        viewBox='0 0 640 200'
        role='img'
        aria-label={`経路の見本。全体の ${Math.round(progress * 100)}% まで走行`}
        sx={{
          width: '100%',
          height: 'auto',
          display: 'block',
          '@keyframes route-flow': { to: { strokeDashoffset: -22 } },
        }}>
        {/* 残り: 淡い破線。走っている間だけ進む向きへ流す */}
        <path
          ref={pathRef}
          d={ROUTE_PATH}
          fill='none'
          stroke={color}
          strokeOpacity={mapRoute.remaining.opacity}
          strokeWidth={mapRoute.remaining.width}
          strokeDasharray='10 12'
          style={{
            animation: flowing ? 'route-flow 900ms linear infinite' : 'none',
          }}
        />
        {/* 走った区間: にじみを敷いた濃い実線 */}
        {length > 0 && (
          <>
            <path
              d={ROUTE_PATH}
              fill='none'
              stroke={color}
              strokeOpacity={mapRoute.glow.opacity}
              strokeWidth={mapRoute.glow.width}
              strokeLinecap='round'
              strokeDasharray={`${length * progress} ${length}`}
            />
            <path
              d={ROUTE_PATH}
              fill='none'
              stroke={color}
              strokeOpacity={mapRoute.traveled.opacity}
              strokeWidth={mapRoute.traveled.width}
              strokeLinecap='round'
              strokeDasharray={`${length * progress} ${length}`}
            />
          </>
        )}
        {/* 対象: 影を落として、線より手前に置く */}
        <g
          transform={`translate(${point.x}, ${point.y})`}
          style={{
            filter: `drop-shadow(0 3px 4px ${alpha(theme.palette.common.black, 0.3)})`,
          }}>
          <circle
            r={14}
            fill={theme.palette.background.paper}
            stroke={color}
            strokeWidth={spatialEmphasis.selected.outline}
          />
          <LocalShippingIcon
            x={-9}
            y={-9}
            width={18}
            height={18}
            htmlColor={color}
          />
        </g>
      </Box>
      <Stack
        direction='row'
        spacing={3}
        sx={{ mt: 3, alignItems: 'center', flexWrap: 'wrap' }}
        useFlexGap>
        <Button
          variant='outline'
          size='sm'
          aria-pressed={playing}
          onClick={() => setPlaying((v) => !v)}>
          {playing ? (
            <PauseIcon sx={{ fontSize: 16, mr: 1 }} />
          ) : (
            <PlayArrowIcon sx={{ fontSize: 16, mr: 1 }} />
          )}
          {playing ? '止める' : '走らせる'}
        </Button>
        <StatusBadge
          label={playing ? '走行中' : '停止中'}
          tone={playing ? 'info' : 'neutral'}
        />
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          止めると、破線の流れも止まる
        </Typography>
      </Stack>
    </Stage>
  )
}

// --- 2. 奥行きは重なりの順で付ける / 視点は使う人が選ぶ ---

const LAYERS = [
  { name: '地', note: '読む対象ではない。最も淡く' },
  { name: '経路', note: '済んだ区間と残りを描き分ける' },
  { name: '名札', note: '対象に隠れない位置へ逃がす' },
  { name: '対象', note: '影を落とすのはここだけ' },
] as const

const DepthDemo = () => {
  const theme = useTheme()
  const reducedMotion = useSpatialReducedMotion()
  const [tilted, setTilted] = useState(false)
  const tilt = `${spatialDuration(tilted ? 'tilt' : 'flatten', reducedMotion)}ms ${kazeEasing.enter}`

  return (
    <Stage>
      <Box
        sx={{
          perspective: `${spatialDecor.perspective}px`,
          height: 300,
          display: 'grid',
        }}>
        <Box
          sx={{
            position: 'relative',
            placeSelf: 'center',
            width: 300,
            height: 170,
            transformStyle: 'preserve-3d',
            // 層が手前（上）へ離れるぶん、全体を少し下げて枠の中に収める
            transform: tilted
              ? `translateY(56px) ${cameraCssTransform({ ...mapCamera.tilted, zoom: 1, center: [0, 0] })}`
              : 'none',
            transition: `transform ${tilt}`,
          }}>
          {LAYERS.map((layer, i) => {
            const isSubject = i === LAYERS.length - 1
            return (
              <Box
                key={layer.name}
                sx={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 2,
                  border: 1,
                  borderColor: isSubject ? 'primary.main' : 'divider',
                  bgcolor: alpha(theme.palette.primary.main, 0.04 + i * 0.05),
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  p: 2,
                  boxShadow: isSubject && tilted ? theme.shadows[6] : 'none',
                  // 真上からは重なって 1 枚に見える。角度を付けると順が現れる
                  transform: tilted
                    ? `translateZ(${i * spatialDecor.layerGap}px)`
                    : `translate(${i * 6}px, ${i * -6}px)`,
                  transition: `transform ${tilt}, box-shadow ${tilt}`,
                }}>
                <Typography variant='body2' sx={{ fontWeight: 700 }}>
                  {layer.name}
                </Typography>
                {isSubject && (
                  <Typography variant='caption' color='text.secondary'>
                    手前
                  </Typography>
                )}
              </Box>
            )
          })}
        </Box>
      </Box>
      <Stack
        direction='row'
        spacing={3}
        sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        useFlexGap>
        <Button
          variant='outline'
          size='sm'
          aria-pressed={tilted}
          onClick={() => setTilted((v) => !v)}>
          <ViewInArIcon sx={{ fontSize: 16, mr: 1 }} />
          立体表示
        </Button>
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          既定は読みやすい真上。俯瞰は使う人が切り替える
        </Typography>
      </Stack>
      <Box component='ol' sx={{ mt: 4, mb: 0, pl: 5, color: 'text.secondary' }}>
        {[...LAYERS].reverse().map((layer) => (
          <Typography component='li' variant='body2' key={layer.name}>
            <Box
              component='span'
              sx={{ fontWeight: 700, color: 'text.primary' }}>
              {layer.name}
            </Box>
            ：{layer.note}
          </Typography>
        ))}
      </Box>
    </Stage>
  )
}

// --- 3. 量は高さでも示し、数字を必ず添える ---

const HUB_SAMPLES = [
  { city: '東京', count: 5 },
  { city: '名古屋', count: 2 },
  { city: '大阪', count: 3 },
  { city: '金沢', count: 0 },
] as const

const ColumnDemo = () => {
  const reducedMotion = useSpatialReducedMotion()
  const [raised, setRaised] = useState(true)
  return (
    <Stage>
      <Stack
        direction='row'
        spacing={6}
        sx={{ alignItems: 'flex-end', height: 190, px: 2 }}>
        {HUB_SAMPLES.map((hub, i) => (
          <Stack key={hub.city} spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant='body2' sx={{ fontWeight: 700 }}>
              {hub.count}件
            </Typography>
            <Box
              aria-hidden='true'
              sx={{
                width: 36,
                // 0 件でも位置が分かるように台座を残す
                height: raised ? 8 + hub.count * 24 : 8,
                borderRadius: 1,
                bgcolor: 'primary.main',
                opacity: mapColumn.opacity,
                // 立ち上がりは rise、沈むのは sink。1 本ずつ riseStagger ずらす
                transition: `height ${spatialDuration(raised ? 'rise' : 'sink', reducedMotion)}ms ${kazeEasing.enter} ${spatialDuration('riseStagger', reducedMotion) * i}ms`,
              }}
            />
            <Typography variant='body2' color='text.secondary'>
              {hub.city}
            </Typography>
          </Stack>
        ))}
      </Stack>
      <Stack
        direction='row'
        spacing={3}
        sx={{ mt: 3, alignItems: 'center', flexWrap: 'wrap' }}
        useFlexGap>
        <Button
          variant='outline'
          size='sm'
          aria-pressed={raised}
          onClick={() => setRaised((v) => !v)}>
          柱を立てる
        </Button>
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          高さは比べるため、数字は読むため。片方だけにしない
        </Typography>
      </Stack>
    </Stage>
  )
}

// --- 4. 変わった数字は送って見せる ---

const NumberDemo = () => {
  const [pending, setPending] = useState(7)
  return (
    <Stage>
      <Stack direction='row' spacing={6} sx={{ alignItems: 'center' }}>
        <Typography sx={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>
          <AnimatedNumber value={pending} />
          <Box component='span' sx={{ fontSize: '0.5em', ml: 0.5 }}>
            件
          </Box>
        </Typography>
        <Stack direction='row' spacing={2}>
          <Button
            variant='outline'
            size='sm'
            disabled={pending === 0}
            onClick={() => setPending((n) => Math.max(0, n - 1))}>
            1 件を配車
          </Button>
          <Button variant='outline' size='sm' onClick={() => setPending(7)}>
            戻す
          </Button>
        </Stack>
      </Stack>
      <Typography variant='body2' sx={{ color: 'text.secondary', mt: 3 }}>
        初回の表示では動かさない。0 からの数え上げは状態を表さない
      </Typography>
    </Stage>
  )
}

// --- 5. 動きを減らす設定に従う ---

const ReducedMotionNote = () => {
  const reducedMotion = useSpatialReducedMotion()
  return (
    <Stage>
      <Stack direction='row' spacing={3} sx={{ alignItems: 'center', mb: 3 }}>
        <Typography variant='body2'>この端末の設定</Typography>
        <StatusBadge
          label={reducedMotion ? '動きを減らす' : '動きを減らさない'}
          tone={reducedMotion ? 'info' : 'neutral'}
        />
      </Stack>
      <Box component='ul' sx={{ m: 0, pl: 5, color: 'text.secondary' }}>
        {[
          '破線の流れを止める（走った区間と残りの描き分けは残す）',
          '視点の移動・柱の立ち上がりは、途中を見せずに結果だけを出す',
          '数字は送らず、即時に替える',
        ].map((text) => (
          <Typography component='li' variant='body2' key={text}>
            {text}
          </Typography>
        ))}
      </Box>
    </Stage>
  )
}

const MotionAndDepthPage = () => (
  <Box sx={{ maxWidth: 960 }}>
    <Typography variant='h4' component='h1' sx={{ fontWeight: 700, mb: 2 }}>
      動きと奥行き
    </Typography>
    <Typography sx={{ color: 'text.secondary', mb: 10, maxWidth: 720 }}>
      配送・追跡・進行中の処理のように「動くもの」を扱う画面では、動きと奥行きが
      いま何が起きているかを伝える。ここで扱うのは情報の動きと奥行きで、意匠としての
      奥行きは Spatial Design で決めた場所にだけ置く（混ぜない）。時間と角度は
      spatialTokens / mapTokens から読んでいる（値の一覧は{' '}
      <StoryLink storyId={SPATIAL_STORY_IDS.tokens}>
        Design Tokens/Spatial
      </StoryLink>{' '}
      と <StoryLink storyId={SPATIAL_STORY_IDS.mapAnd3D}>Map and 3D</StoryLink>
      ）。
    </Typography>

    <Section
      title='動きは状態を表す'
      lead='動いているのは、実際に進んでいるものだけにする。走った区間は濃い実線、残りは淡い破線で描き分けると、長さの比で進み具合が読める。'>
      <RouteDemo />
    </Section>

    <Section
      title='奥行きは重なりの順で付ける'
      lead='手前から「対象 → 名札 → 経路 → 地」。影は対象にだけ落とす。俯瞰は切替にして、既定は読みやすい真上に置く。'>
      <DepthDemo />
    </Section>

    <Section
      title='量は高さでも示し、数字を添える'
      lead='立体にしたとき、拠点に溜まっている荷物の数を柱の高さで示す。高さだけでは正確な数が読めないので、名札に件数も出す。'>
      <ColumnDemo />
    </Section>

    <Section
      title='変わった数字は送って見せる'
      lead='数字が瞬時に入れ替わると、どれが変わったのかを見落とす。前の値から新しい値へ短く送る。'>
      <NumberDemo />
    </Section>

    <Section
      title='動きを減らす設定に従う'
      lead='prefers-reduced-motion は利用者の明示的な要求であり、意匠より優先する。状態を伝える描き分けは残し、動きだけを止める。'>
      <ReducedMotionNote />
    </Section>

    <SpatialSeeAlso
      current='motionAndDepth'
      title='3D の指針（続き）'
      keys={[
        'design',
        'interaction',
        'ergonomics',
        'tokens',
        'mapAnd3D',
        'flatAnd3D',
      ]}
    />
  </Box>
)

export const Principles: StoryObj = {
  name: '原則と見本',
  render: () => <MotionAndDepthPage />,
}
