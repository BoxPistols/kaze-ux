import AutoStoriesIcon from '@mui/icons-material/AutoStories'
import GitHubIcon from '@mui/icons-material/GitHub'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import RestaurantIcon from '@mui/icons-material/Restaurant'
import SpaceDashboardIcon from '@mui/icons-material/SpaceDashboard'
import StorefrontIcon from '@mui/icons-material/Storefront'
import { Box, Typography, alpha, useMediaQuery, useTheme } from '@mui/material'
import { motion, useInView, useScroll, useTransform } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { Columns3D } from '@/components/spatial/columns'
import {
  DecorStage,
  DepthCard,
  DepthStack,
  type DecorSceneId,
} from '@/components/spatial/decor'
import { KazeLogo } from '@/components/ui/logo'
import { KAZE_MCP_CURSOR_RULE, MCP_DIFFERENCES } from '@/constants/kazeMcp'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { parseColor } from '@/themes/contrast'
import { motionOf } from '@/themes/motion'
import { spatialDecor } from '@/themes/spatialTokens'
import { ANALYTICS_EVENTS, trackEvent } from '@/utils/analytics'
import {
  APP_LINKS,
  DEFAULT_PORTS,
  getDevPorts,
  saveDevPorts,
} from '@/utils/appLinks'
import type { DevPorts } from '@/utils/appLinks'

// アンビエント（オーブ・粒子・グロー）は同じ色を何段もの alpha で重ねるため、
// `rgba(r,g,b,` までを組んで末尾の alpha を呼び出し側が足す形にしている。
// 値を手打ちするとトークンと二重管理になるので、必ず色から導出する
const rgbaPrefix = (color: string) => {
  const { r, g, b } = parseColor(color)
  return `rgba(${r},${g},${b},`
}

// ヒーローの意匠 — 風の庭（DecorStage scene='kaze'）
// 取り除いても情報が減らない場所に 1 画面 1 つだけ置く。LCP は DOM の見出しが担い、
// 寸法は DecorStage のポスター（DepthStack）が先に確保する。
// md 未満は文字と重なるので WebGL を起こさず、静止画を文字の背後に薄く敷く
const HeroDecor = ({ narrow }: { narrow: boolean }) => {
  if (narrow) {
    return (
      <Box
        data-testid='hero-decor'
        sx={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
          zIndex: 0,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'flex-end',
          // 文字の背後に来る要素は不透明度の上限を守る
          opacity: spatialDecor.behindTextMaxOpacity,
        }}>
        <DepthStack scene='kaze' size='hero' sx={{ width: '90%' }} />
      </Box>
    )
  }
  return (
    <Box data-testid='hero-decor' sx={{ width: '100%', pointerEvents: 'none' }}>
      <DecorStage scene='kaze' size='hero' sx={{ ml: 'auto' }} />
    </Box>
  )
}

// プロダクトカードの型
interface ProductCardProps {
  title: string
  description: string
  icon: React.ReactNode
  href: string
  label: string
  index: number
  /** public/captures/ のファイル名の頭。ダークが無いものは light だけ使う */
  capture?: { id: string; hasDark: boolean }
  /**
   * そのプロダクト固有の作り方。全プロダクトに共通する技術（React / MUI /
   * Tailwind 等）はページ下部の Tech Stack で述べているので、ここには
   * **そのプロダクトだけが持つ性質**だけを書く
   */
  techNote?: string
  /** 別ホストのプロダクト。新規タブで開く（LP から離脱させない） */
  external?: boolean
  /** 添え絵の構図（製品ごとの基本立体）。ロゴ（アイコン）は平面のまま */
  scene: DecorSceneId
}

/** キャプチャの実寸。撮影時のビューポート (scripts/capture-products.mjs) と揃える */
const CAPTURE_SIZE = { width: 1440, height: 900 }

/**
 * プロダクトのキャプチャ。
 *
 * 画像が無い/読めない場合でもカードは成立する（画像は情報の補強で、
 * これが無いと意味が通らない作りにはしない）。alt は「何の画面か」を
 * 述べる。装飾ではないので空にはしない。
 */
const ProductCapture = ({
  title,
  capture,
  isDark,
}: {
  title: string
  capture: NonNullable<ProductCardProps['capture']>
  isDark: boolean
}) => {
  const scheme = isDark && capture.hasDark ? 'dark' : 'light'
  return (
    <Box
      sx={{
        mb: 3,
        borderRadius: 2,
        overflow: 'hidden',
        border: '1px solid',
        borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
        // 読み込み前に高さが確定していないと、カードが後からずれる
        aspectRatio: `${CAPTURE_SIZE.width} / ${CAPTURE_SIZE.height}`,
        bgcolor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
      }}>
      <Box
        component='img'
        src={`${import.meta.env.BASE_URL}captures/${capture.id}-${scheme}.webp`}
        alt={`${title} の画面`}
        loading='lazy'
        decoding='async'
        width={CAPTURE_SIZE.width}
        height={CAPTURE_SIZE.height}
        sx={{ display: 'block', width: '100%', height: 'auto' }}
      />
    </Box>
  )
}

// インタラクティブなプロダクトカード
const ProductCard = ({
  title,
  description,
  icon,
  href,
  label,
  index,
  capture,
  techNote,
  external = false,
  scene,
}: ProductCardProps) => {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: '-50px' })
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  // 包み（DepthCard）の影をカードの角丸（borderRadius: 3）に合わせる
  const cardRadius = `calc(${
    typeof theme.shape.borderRadius === 'number'
      ? `${theme.shape.borderRadius}px`
      : theme.shape.borderRadius
  } * 3)`

  // 実際に描画する行数から span を出す。固定値にすると、capture や techNote を
  // 持たないプロダクトを足したときに行が 1 つ余り、そこから下が全部ずれる
  // （揃えるための subgrid が、逆にずれの原因になる）
  const ALWAYS_ROWS = 3 // アイコン / タイトル / 説明
  const rowCount = ALWAYS_ROWS + (capture ? 1 : 0) + (techNote ? 1 : 0)
  const subgridSx = {
    display: 'grid',
    gridTemplateRows: 'subgrid',
    gridRow: `span ${rowCount}`,
    rowGap: 0,
  } as const

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 40 }}
      animate={isInView ? { opacity: 1, y: 0 } : {}}
      transition={{
        duration: 0.6,
        delay: index * 0.15,
        ease: [0.25, 0.1, 0, 1],
      }}
      // subgrid は親グリッドの行を継承する仕組みなので、間にある要素も
      // グリッドで繋いでおかないと連鎖が切れてカード内の行が揃わない。
      // rowGap: 0 が要る — 継承した行間に親の gap(24px) が全行に入り、
      // 要素の margin と二重になって間延びする
      style={subgridSx}>
      {/* 意匠の奥行き（浮きと傾き）だけを足す包み。subgrid の連鎖を切らないよう
          同じ grid 指定を渡す。影は DepthCard の elevation の 1 つだけにし
          （影を重ねない）、中の a のホバーは枠色だけを変える */}
      <DepthCard
        variant='tilt'
        style={{ ...subgridSx, borderRadius: cardRadius }}>
        <Box
          component='a'
          href={href}
          {...(external
            ? { target: '_blank', rel: 'noopener noreferrer' }
            : {})}
          onClick={() =>
            trackEvent(ANALYTICS_EVENTS.PRODUCT_OPENED, {
              product: title,
              href,
            })
          }
          sx={{
            // カード内も subgrid にして、キャプチャ・アイコン・タイトル・説明・
            // techNote の各行を**カード間で**揃える。行数が違うカードが混ざっても
            // 説明の開始位置がずれない（グリッドの行を親から継承する）
            ...subgridSx,
            alignContent: 'start',
            textDecoration: 'none',
            color: 'inherit',
            p: { xs: 3, md: 4 },
            borderRadius: 3,
            border: '1px solid',
            borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
            bgcolor: isDark
              ? 'rgba(255,255,255,0.02)'
              : 'rgba(255,255,255,0.7)',
            backdropFilter: 'blur(8px)',
            transition: motionOf(['border-color'], 'short'),
            cursor: 'pointer',
            position: 'relative',
            overflow: 'hidden',
            '&:hover': {
              borderColor: 'primary.main',
            },
          }}>
          {/* ラベルバッジ */}
          <Box
            className='card-label'
            sx={{
              position: 'absolute',
              top: 20,
              right: 20,
              px: 1.5,
              py: 0.5,
              borderRadius: 2,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              fontSize: '0.95rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              opacity: 1,
            }}>
            {label}
          </Box>

          {capture && (
            <ProductCapture title={title} capture={capture} isDark={isDark} />
          )}

          <Box
            className='card-icon'
            sx={{
              mb: 3,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              '& .MuiSvgIcon-root': { fontSize: 36 },
            }}>
            {icon}
            {/* 製品の世界観を表す基本立体（CSS 3D・aria-hidden）。情報は持たない */}
            <DepthStack scene={scene} size='card' />
          </Box>

          <Typography
            component='h3'
            sx={{
              fontSize: '1.25rem',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              mb: 1.5,
            }}>
            {title}
          </Typography>
          <Typography
            sx={{
              fontSize: '1rem',
              color: 'text.secondary',
              lineHeight: 1.8,
            }}>
            {description}
          </Typography>

          {techNote && (
            <Box
              sx={{
                mt: 2,
                pt: 2,
                borderTop: '1px solid',
                borderColor: isDark
                  ? 'rgba(255,255,255,0.08)'
                  : 'rgba(0,0,0,0.08)',
              }}>
              <Typography
                sx={{
                  // 14px 基準なので 0.9rem = 12.6px。0.85rem だと 11.9px となり
                  // 「12px 未満を使わない」に反する（typography-usage.test.ts が検出）
                  fontSize: '0.9rem',
                  color: 'text.secondary',
                  lineHeight: 1.7,
                }}>
                {techNote}
              </Typography>
            </Box>
          )}
        </Box>
      </DepthCard>
    </motion.div>
  )
}

// 特徴セクションの項目
const FeatureItem = ({
  number,
  title,
  desc,
  index,
}: {
  number: string
  title: string
  desc: string
  index: number
}) => {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: '-30px' })

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: -20 }}
      animate={isInView ? { opacity: 1, x: 0 } : {}}
      transition={{ duration: 0.5, delay: index * 0.1 }}>
      <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start', mb: 5 }}>
        <Typography
          sx={{
            fontSize: '0.9rem',
            fontWeight: 700,
            color: 'primary.textContrast',
            fontFamily: 'monospace',
            pt: 0.5,
            flexShrink: 0,
            letterSpacing: '0.05em',
          }}>
          {number}
        </Typography>
        <Box>
          <Typography
            component='h3'
            sx={{
              fontWeight: 700,
              fontSize: '1.2rem',
              mb: 0.75,
              letterSpacing: '-0.01em',
            }}>
            {title}
          </Typography>
          <Typography
            sx={{
              fontSize: '0.95rem',
              color: 'text.secondary',
              lineHeight: 1.8,
            }}>
            {desc}
          </Typography>
        </Box>
      </Box>
    </motion.div>
  )
}

// バウハウス風の幾何学セパレーター — セクション間に視覚的な呼吸を与える
const BauhausDivider = ({
  variant = 'a',
  flip = false,
}: {
  variant?: 'a' | 'b' | 'c'
  flip?: boolean
}) => {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  // Kaze 骨格 3 色。ブランド青が主役 + asagi/beni をアクセントに（画面 5% 以下）
  const brand = rgbaPrefix(theme.palette.primary.main)
  const asagi = rgbaPrefix('#5B8FB9')
  const beni = rgbaPrefix('#E34E3A')
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  })
  // スクロール連動の移動は MotionConfig では止まらない（motion value を
  // 直接 style に渡しているため）。動きを減らす設定では移動量を 0 にする
  const reduceMotion = useReducedMotion()
  const x1 = useTransform(
    scrollYProgress,
    [0, 1],
    reduceMotion ? [0, 0] : [flip ? 60 : -60, flip ? -20 : 20]
  )
  const x2 = useTransform(
    scrollYProgress,
    [0, 1],
    reduceMotion ? [0, 0] : [flip ? -40 : 40, flip ? 20 : -20]
  )

  const shapes: Record<string, React.ReactNode> = {
    a: (
      <>
        <motion.div style={{ x: x1 }}>
          <Box
            sx={{
              width: { xs: 120, md: 200 },
              height: { xs: 120, md: 200 },
              border: `2px solid ${brand}${isDark ? '0.12' : '0.08'})`,
              position: 'absolute',
              left: flip ? 'auto' : '8%',
              right: flip ? '8%' : 'auto',
              top: -40,
            }}
          />
        </motion.div>
        <motion.div style={{ x: x2 }}>
          <Box
            sx={{
              width: { xs: 60, md: 100 },
              height: { xs: 60, md: 100 },
              borderRadius: '50%',
              bgcolor: `${asagi}${isDark ? '0.12' : '0.1'})`,
              position: 'absolute',
              left: flip ? 'auto' : '18%',
              right: flip ? '18%' : 'auto',
              top: { xs: 30, md: 20 },
            }}
          />
        </motion.div>
        <Box
          sx={{
            position: 'absolute',
            left: flip ? 'auto' : { xs: '5%', md: '6%' },
            right: flip ? { xs: '5%', md: '6%' } : 'auto',
            top: '50%',
            width: { xs: 80, md: 140 },
            height: 2,
            bgcolor: `${brand}${isDark ? '0.1' : '0.06'})`,
          }}
        />
      </>
    ),
    b: (
      <>
        <motion.div style={{ x: x1 }}>
          <Box
            sx={{
              width: { xs: 80, md: 140 },
              height: { xs: 80, md: 140 },
              bgcolor: `${asagi}${isDark ? '0.08' : '0.06'})`,
              position: 'absolute',
              right: flip ? 'auto' : '12%',
              left: flip ? '12%' : 'auto',
              top: -20,
              transform: 'rotate(45deg)',
            }}
          />
        </motion.div>
        <motion.div style={{ x: x2 }}>
          <Box
            sx={{
              width: { xs: 40, md: 64 },
              height: { xs: 40, md: 64 },
              border: `2px solid ${brand}${isDark ? '0.14' : '0.1'})`,
              borderRadius: '50%',
              position: 'absolute',
              right: flip ? 'auto' : '22%',
              left: flip ? '22%' : 'auto',
              top: { xs: 40, md: 50 },
            }}
          />
        </motion.div>
      </>
    ),
    c: (
      <>
        <motion.div style={{ x: x1 }}>
          <Box
            sx={{
              width: { xs: 160, md: 280 },
              height: 2,
              bgcolor: `${brand}${isDark ? '0.08' : '0.05'})`,
              position: 'absolute',
              left: '50%',
              top: 20,
              transform: 'translateX(-50%)',
            }}
          />
        </motion.div>
        <Box
          sx={{
            width: { xs: 12, md: 16 },
            height: { xs: 12, md: 16 },
            borderRadius: '50%',
            bgcolor: `${beni}${isDark ? '0.75' : '0.7'})`,
            position: 'absolute',
            left: '50%',
            top: 12,
            transform: 'translateX(-50%)',
          }}
        />
        <motion.div style={{ x: x2 }}>
          <Box
            sx={{
              width: { xs: 50, md: 80 },
              height: { xs: 50, md: 80 },
              border: `1.5px solid ${brand}${isDark ? '0.08' : '0.05'})`,
              position: 'absolute',
              left: '50%',
              top: -10,
              transform: 'translateX(-50%) rotate(45deg)',
            }}
          />
        </motion.div>
      </>
    ),
  }

  return (
    <Box
      ref={ref}
      sx={{
        position: 'relative',
        height: { xs: 80, md: 120 },
        overflow: 'visible',
        ...CONTAINER_SX,
      }}>
      {shapes[variant]}
    </Box>
  )
}

// 開発用ポート設定パネル（DEV モードのみ）
const DevPortSettings = () => {
  const [ports, setPorts] = useState<DevPorts>(getDevPorts)
  const [saved, setSaved] = useState(false)
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'

  const handleSave = () => {
    saveDevPorts(ports)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    window.location.reload()
  }

  return (
    <Box
      sx={{
        ...CONTAINER_SX,
        my: 2,
        p: 2,
        borderRadius: 2,
        border: '1px dashed',
        borderColor: 'warning.main',
        bgcolor: isDark ? 'rgba(255,152,0,0.05)' : 'rgba(255,152,0,0.04)',
      }}>
      <Typography
        sx={{
          fontSize: '1rem',
          fontWeight: 700,
          color: 'warning.textContrast',
          mb: 1,
        }}>
        DEV — ポート設定（ローカルのみ表示）
      </Typography>
      <Box
        sx={{
          display: 'flex',
          gap: 1.5,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}>
        {(Object.keys(DEFAULT_PORTS) as Array<keyof DevPorts>).map((key) => (
          <Box
            key={key}
            sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Typography
              sx={{
                fontSize: '0.9rem',
                color: 'text.primary',
                minWidth: 60,
              }}>
              {key}:
            </Typography>
            <Box
              component='input'
              type='number'
              value={ports[key]}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setPorts((prev) => ({ ...prev, [key]: Number(e.target.value) }))
              }
              sx={{
                width: 70,
                padding: '2px 6px',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                fontSize: '0.9rem',
                fontFamily: 'monospace',
                bgcolor: 'background.paper',
                color: 'text.primary',
              }}
            />
          </Box>
        ))}
        <Box
          component='button'
          onClick={handleSave}
          sx={{
            px: 2,
            py: 0.5,
            borderRadius: 1,
            border: 'none',
            bgcolor: saved ? 'success.main' : 'warning.main',
            color: saved ? 'success.contrastText' : 'warning.contrastText',
            fontSize: '0.9rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}>
          {saved ? '✓ Saved' : 'Save & Reload'}
        </Box>
      </Box>
    </Box>
  )
}

// コンテンツ最大幅 + 左右余白の共通定義
const CONTAINER_SX = {
  maxWidth: 1120,
  mx: 'auto',
  px: { xs: 2.5, sm: 3, md: 4 },
} as const

// Kaze 骨格 — section eyebrow (小さい uppercase ラベル、Plex Mono)
const EYEBROW_SX = {
  fontFamily: 'var(--kaze-font-mono)',
  fontSize: '0.86rem',
  fontWeight: 400,
  letterSpacing: '0.24em',
  textTransform: 'uppercase',
  color: 'primary.textContrast',
  mb: 2,
} as const

// 大型見出し。本文と同じグロテスク系で、太さで階層を作る。
// 以前は可変明朝の SOFT/WONK 軸で字面を波打たせていたが、読みにくいうえ
// 装飾が意味を持っていなかったのでやめた
const DISPLAY_SX = {
  fontFamily: 'var(--kaze-font-display)',
  fontSize: { xs: '2.5rem', md: '3.6rem' },
  fontWeight: 700,
  letterSpacing: '-0.03em',
  lineHeight: 1.02,
  mb: 1.5,
} as const

const FOOTER_NAV_LABEL = 'フッター'

// 文字だけのリンクは行の高さ（約 20px）しか押せないので、指で押せる高さを確保する
const TEXT_LINK_TAP_SX = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 44,
} as const

// Kaze 骨格 — section sub-copy (日本語 / 英語 lead)
const SECTION_LEAD_SX = {
  fontFamily: 'var(--kaze-font-body)',
  fontSize: { xs: '0.9rem', md: '0.95rem' },
  fontWeight: 400,
  color: 'text.secondary',
  letterSpacing: '0.02em',
  lineHeight: 1.7,
  mb: 6,
} as const

// MCP の節の説明文
const MCP_NOTE_SX = {
  fontSize: '0.9rem',
  color: 'text.secondary',
  lineHeight: 1.9,
} as const

type CommandBlockProps = {
  children: ReactNode
  // 文章を入れるときは折り返す。コマンドは横スクロールのまま写せるようにする
  wrap?: boolean
}

const CommandBlock = ({ children, wrap = false }: CommandBlockProps) => {
  const isDark = useTheme().palette.mode === 'dark'
  return (
    <Box
      component='pre'
      sx={{
        m: 0,
        p: 2.5,
        borderRadius: 2,
        overflowX: 'auto',
        whiteSpace: wrap ? 'pre-wrap' : 'pre',
        fontSize: '0.86rem',
        lineHeight: 1.9,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        color: 'text.primary',
        border: '1px solid',
        borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)',
        bgcolor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
      }}>
      {children}
    </Box>
  )
}

// 「立体で読む」の見本データ — 架空の値。実在の店舗・注文とは関係しない
const SAMPLE_DAYS = ['月', '火', '水', '木', '金', '土', '日']
const SAMPLE_SLOTS = ['11時', '12時', '13時', '18時', '19時', '20時']
// 値なし（null）と 0 も混ぜ、平面・立体・一覧でどう読めるかを見せる
const SAMPLE_ORDERS: (number | null)[][] = [
  [18, 42, 26, 22, 35, 20],
  [16, 39, 24, 25, 38, 21],
  [20, 44, 27, null, 40, 24],
  [17, 41, 25, 27, 43, 26],
  [22, 48, 30, 36, 58, 47],
  [30, 55, 41, 44, 66, 52],
  [28, 51, 38, 0, 61, 45],
]
/** 厨房が 1 時間に捌ける件数（基準板）。これを超える枠が一目で分かる */
const SAMPLE_CAPACITY = 50

/** Storybook の 3D 操作ガイド（Guide/Spatial Interaction） */
const SPATIAL_GUIDE_PATH = '?path=/story/guide-spatial-interaction--overview'

/**
 * 立体で読む / Read in 3D — 機能としての 3D の実演。
 *
 * 既定は平面のヒートマップで、three は読み込まない。利用者が「立体」を
 * 選んだときだけ runtime を遅延で読む。どの表示でも数値は表と一覧で読める
 */
const ReadIn3DSection = () => (
  <Box
    component='section'
    aria-labelledby='read-in-3d-heading'
    sx={{ py: { xs: 8, md: 12 } }}>
    <Box sx={{ ...CONTAINER_SX }}>
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}>
        <Typography sx={EYEBROW_SX}>Read in 3D</Typography>
        <Typography id='read-in-3d-heading' component='h2' sx={DISPLAY_SX}>
          立体で読む
        </Typography>
        <Typography sx={{ ...SECTION_LEAD_SX, mb: 2, maxWidth: '62ch' }}>
          行と列の 2 つの軸に量が乗るとき、柱の高さで山と谷を一度に見渡せます。
          既定は平面のヒートマップで、「立体」を選んだときだけ
          three.js（WebGL）を
          読み込みます。数値はどの表示でも表と一覧で読めます。
        </Typography>
        <Typography sx={{ ...SECTION_LEAD_SX, mb: 4, maxWidth: '62ch' }}>
          キーボードでは ] / [ で柱を巡り、Enter で寄せ、Esc で選択を外せます。
        </Typography>
      </motion.div>

      <Columns3D
        title='曜日と時間帯ごとの注文数（見本データ）'
        titleComponent='h3'
        rows={SAMPLE_DAYS}
        columns={SAMPLE_SLOTS}
        values={SAMPLE_ORDERS}
        unit='件'
        reference={SAMPLE_CAPACITY}
        viewId='lp-read-in-3d'
        embedded
      />
      <Typography
        sx={{
          mt: 1.5,
          fontSize: '0.9rem',
          color: 'text.secondary',
          lineHeight: 1.7,
        }}>
        ※ 架空の見本データです。基準（{SAMPLE_CAPACITY}
        件）は厨房が 1 時間に捌ける件数を想定しています。
      </Typography>

      <Box
        component='a'
        href={`${APP_LINKS.storybook()}${SPATIAL_GUIDE_PATH}`}
        sx={{
          ...TEXT_LINK_TAP_SX,
          gap: 1,
          mt: 1,
          fontSize: '0.9rem',
          fontWeight: 700,
          color: 'primary.textContrast',
          textDecoration: 'none',
          '&:hover': { textDecoration: 'underline' },
        }}>
        3D の操作ガイドを見る（Spatial Interaction） →
      </Box>
    </Box>
  </Box>
)

// メインLPコンポーネント
export const LandingPage = () => {
  // 未設定なら null。ソース公開先への導線は既定で出さない
  const repositoryUrl = APP_LINKS.repository()
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const containerRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: containerRef })
  const heroOpacity = useTransform(scrollYProgress, [0, 0.15], [1, 0])
  // OS の設定とアプリ内の設定（SpatialSettingsProvider）の両方に従う
  const reduceMotion = useReducedMotion()
  // md 未満は文字と意匠が重なるため、意匠を静止画にして文字の背後へ回す。
  // noSsr で初回から実際の幅を読み、広い幅の器を一瞬作ってから捨てない
  const heroNarrow = useMediaQuery(theme.breakpoints.down('md'), {
    noSsr: true,
  })
  // スクロールでは見出しの不透明度と拡縮だけを変える（意匠のカメラは動かさない）
  const heroScale = useTransform(
    scrollYProgress,
    [0, 0.15],
    reduceMotion ? [1, 1] : [1, 0.96]
  )
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // TODO: useDevPorts() でポート検出し、未起動アプリをグレーアウト/バッジ表示する
  const products = [
    {
      title: 'Storybook',
      description:
        'コンポーネントカタログ・デザインガイド・AIチャットアシスタント',
      icon: <AutoStoriesIcon sx={{ color: 'primary.textContrast' }} />,
      href: APP_LINKS.storybook(),
      label: 'Documentation',
      // Storybook のテーマはツールバーの globals で持つため light のみ
      capture: { id: 'storybook', hasDark: false },
      techNote: 'Kaze DS の定義元。トークンと部品はここが単一ソース',
      scene: 'kaze' as const,
    },
    {
      title: 'SaaS Dashboard',
      description:
        'CRUD操作・データテーブル・カレンダー・マップ・フォームパターン',
      icon: <SpaceDashboardIcon sx={{ color: 'secondary.main' }} />,
      href: APP_LINKS.saas(),
      label: 'Product Demo',
      capture: { id: 'saas', hasDark: true },
      techNote: 'Kaze DS を workspace 参照で直接 import',
      scene: 'neutral' as const,
    },
    {
      title: 'KazeEats',
      description: 'レストラン検索・カート・注文フロー・レビュー・配達状況',
      icon: <RestaurantIcon sx={{ color: 'warning.main' }} />,
      href: APP_LINKS.kazeEats(),
      label: 'Product Demo',
      capture: { id: 'kaze-eats', hasDark: true },
      techNote: 'Kaze DS を workspace 参照で直接 import',
      scene: 'eats' as const,
    },
    {
      title: 'KazeLogistics',
      // 立体は「量・形・道のり」を読むためだけに使う（飾りの 3D 地図ではない）
      description:
        '配送ルート最適化・物流拠点管理・拠点の柱で量を読む地図・積み付けの立体表示',
      icon: <LocalShippingIcon sx={{ color: 'info.main' }} />,
      href: APP_LINKS.skyKaze(),
      label: 'Product Demo',
      capture: { id: 'sky-kaze', hasDark: true },
      techNote: 'Kaze DS を workspace 参照で直接 import',
      scene: 'logistics' as const,
    },
    {
      title: 'kaze-ec',
      description: 'CtoC フリマサイト・出品検索・決済 × 暗号資産ウォレット',
      icon: <StorefrontIcon sx={{ color: 'success.main' }} />,
      // 他の 4 つと違い**別ホスト**にあるため APP_LINKS を通さない。
      // APP_LINKS.resolve は現在の origin からの相対で解決するので、
      // ここで使うと kaze-ux 側の 404 になる。
      // （リポジトリ URL が env 制御なのは個人へ辿れる導線を残さないためで、
      //   デモの公開ホストである以下は既存の公開パスと同じ扱いでよい）
      href: 'https://kaze-ec.vercel.app/',
      external: true,
      label: 'MCP Demo',
      capture: { id: 'kaze-ec', hasDark: true },
      techNote: 'kaze MCP 経由で作成。仕様↔実装のドリフトを CI で検査',
      scene: 'neutral' as const,
    },
  ]

  // ヒーローから直接行ける先。Storybook は最初に Overview（AI への配り方と
  // 検査の範囲）を開くので、仕様の入口として強調する
  const heroDestinations = [
    {
      title: 'Storybook',
      description: '仕様の定義元。MCP と検査の概要',
      href: APP_LINKS.storybook(),
      icon: <AutoStoriesIcon sx={{ fontSize: 18 }} />,
      primary: true,
    },
    {
      title: 'SaaS Dashboard',
      description: 'CRUD・テーブル・カレンダー',
      href: APP_LINKS.saas(),
      icon: <SpaceDashboardIcon sx={{ fontSize: 18 }} />,
      primary: false,
    },
    {
      title: 'KazeEats',
      description: '検索・カート・注文フロー',
      href: APP_LINKS.kazeEats(),
      icon: <RestaurantIcon sx={{ fontSize: 18 }} />,
      primary: false,
    },
    {
      title: 'KazeLogistics',
      description: '配送監視・地図・ダッシュボード',
      href: APP_LINKS.skyKaze(),
      icon: <LocalShippingIcon sx={{ fontSize: 18 }} />,
      primary: false,
    },
  ]

  const features = [
    {
      number: '01',
      title: 'Design Tokens',
      desc: 'カラー・文字・余白・影を JSON で一元管理。テーマ変更が全体に反映されます',
    },
    {
      number: '02',
      title: 'Multi-Scheme Theme',
      desc: 'Light / Dark モードと複数カラースキームをワンクリックで切り替えられます',
    },
    {
      number: '03',
      title: 'AI-Powered Storybook',
      desc: '今見ているページについて AI に質問できます。使い方や設計意図をその場で確認',
    },
    {
      number: '04',
      // DS は Web（Storybook）で完結させる方針なので、外部デザインツールとの
      // 連携ではなく、実装が DS から外れないことを保証する仕組みを挙げる
      title: 'DS-First Guard',
      desc: 'DS に同等品がある部品の直接 import を ESLint が止め、アプリごとの準拠率を計測します',
    },
    {
      number: '05',
      title: 'Components',
      desc: 'ボタン・フォーム・テーブル・カレンダーなど、実務で使う UI を揃えています',
    },
    {
      number: '06',
      title: 'CLI Export',
      desc: 'コマンドひとつでテーマファイルからトークン JSON を書き出せます',
    },
    {
      number: '07',
      title: 'Spatial (3D)',
      desc: 'three.js と React Three Fiber（WebGL）を正式採用。既定は平面で、立体は選んだときだけ遅延で読み込み、操作・人間工学・意匠の決まりを DS として揃えています',
    },
  ]

  return (
    <Box
      ref={containerRef}
      sx={{
        minHeight: '100vh',
        bgcolor: 'background.default',
        color: 'text.primary',
        overflowX: 'hidden',
      }}>
      {/* ===== ヒーロー ===== */}
      <motion.div style={{ opacity: heroOpacity, scale: heroScale }}>
        <Box
          sx={{
            position: 'relative',
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            py: 8,
          }}>
          {heroNarrow && <HeroDecor narrow />}

          <Box
            sx={{
              ...CONTAINER_SX,
              position: 'relative',
              zIndex: 1,
              maxWidth: 1120,
            }}>
            {/* md 以上は左に文字、右半分に意匠。文字と意匠を重ねない */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  md: 'minmax(0, 1.15fr) minmax(0, 1fr)',
                },
                columnGap: { md: 4 },
                alignItems: 'center',
              }}>
              <Box>
                {/* ロゴ + ブランド */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={mounted ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.8, ease: [0.25, 0.1, 0, 1] }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 2,
                      mb: 4,
                    }}>
                    <Box
                      sx={{
                        width: 48,
                        height: 48,
                        // favicon と同じロックアップ。単色の正方形に白のシンボル。
                        // グラデーション・角丸・色付きの光彩はレギュレーションで排す
                        bgcolor: 'primary.main',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <KazeLogo size={28} tone='inverse' title='' />
                    </Box>
                    <Typography
                      sx={{
                        fontFamily: 'var(--kaze-font-mono)',
                        fontSize: '0.86rem',
                        fontWeight: 400,
                        letterSpacing: '0.24em',
                        textTransform: 'uppercase',
                        color: 'primary.textContrast',
                      }}>
                      Kaze Design System · v0
                    </Typography>
                  </Box>
                </motion.div>

                {/* メインコピー */}
                <motion.div
                  initial={{ opacity: 0, y: 40 }}
                  animate={mounted ? { opacity: 1, y: 0 } : {}}
                  transition={{
                    duration: 0.8,
                    delay: 0.15,
                    ease: [0.25, 0.1, 0, 1],
                  }}>
                  <Typography
                    component='h1'
                    sx={{
                      fontFamily: 'var(--kaze-font-display)',
                      // md は右半分に意匠が入るので一段小さくする
                      fontSize: {
                        xs: '2.6rem',
                        sm: '4rem',
                        md: '3.4rem',
                        lg: '4.75rem',
                      },
                      fontWeight: 700,
                      lineHeight: 1,
                      letterSpacing: '-0.035em',
                      mb: 3,
                    }}>
                    A design system
                    <br />
                    <Box
                      component='span'
                      sx={{
                        // 強調は色だけで作る。斜体と可変軸は使わない
                        color: 'primary.textContrast',
                      }}>
                      AI agents
                    </Box>{' '}
                    can follow.
                  </Typography>
                  <Typography
                    sx={{
                      fontFamily: 'var(--kaze-font-body)',
                      fontSize: { xs: '1rem', md: '1.15rem' },
                      fontWeight: 700,
                      lineHeight: 1.7,
                      maxWidth: '40em',
                      mb: 1.5,
                    }}>
                    部品・トークン・禁止パターンを MCP で Claude Code や Cursor
                    に配り、守られているかを CI
                    が実際に描画して測るデザインシステム
                  </Typography>
                </motion.div>

                {/* サブコピー */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={mounted ? { opacity: 1, y: 0 } : {}}
                  transition={{
                    duration: 0.8,
                    delay: 0.3,
                    ease: [0.25, 0.1, 0, 1],
                  }}>
                  <Typography
                    sx={{
                      fontFamily: 'var(--kaze-font-body)',
                      fontSize: { xs: '0.95rem', md: '1.05rem' },
                      fontWeight: 400,
                      color: 'text.secondary',
                      letterSpacing: '0.02em',
                      lineHeight: 1.75,
                      maxWidth: '40em',
                      mb: 4,
                    }}>
                    {
                      'MUI + Tailwind CSS + Storybook で構築。同じ部品とトークンで、業種の違う 3 つのプロダクトを動かしています。'
                    }
                  </Typography>
                </motion.div>
              </Box>
              {!heroNarrow && <HeroDecor narrow={false} />}
            </Box>

            {/* 行き先 — ファーストビューで仕様（Storybook）と実物（3 アプリ）の両方に届くようにする */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={mounted ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.45 }}>
              <Box
                component='nav'
                aria-label='デモ'
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, 1fr)',
                    md: 'repeat(4, 1fr)',
                  },
                  gap: 1.5,
                }}>
                {heroDestinations.map((d) => (
                  <Box
                    key={d.title}
                    component='a'
                    href={d.href}
                    onClick={() =>
                      trackEvent(ANALYTICS_EVENTS.PRODUCT_OPENED, {
                        product: d.title,
                        href: d.href,
                      })
                    }
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 0.5,
                      minHeight: 44,
                      px: 2,
                      py: 1.75,
                      borderRadius: 2,
                      border: '1px solid',
                      borderColor: d.primary ? 'primary.main' : 'divider',
                      bgcolor: d.primary ? 'primary.main' : 'background.paper',
                      color: d.primary
                        ? 'primary.contrastText'
                        : 'text.primary',
                      textDecoration: 'none',
                      transition: motionOf(
                        ['border-color', 'transform'],
                        'short'
                      ),
                      '&:hover': {
                        borderColor: d.primary
                          ? 'primary.dark'
                          : 'primary.main',
                        transform: 'translateY(-2px)',
                      },
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: 2,
                      },
                    }}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        fontWeight: 700,
                        fontSize: '0.95rem',
                      }}>
                      {d.icon}
                      {d.title}
                    </Box>
                    <Box
                      component='span'
                      sx={{
                        fontSize: '0.86rem',
                        lineHeight: 1.5,
                        color: d.primary ? 'inherit' : 'text.secondary',
                      }}>
                      {d.description}
                    </Box>
                  </Box>
                ))}
              </Box>
              {repositoryUrl && (
                <Box
                  component='a'
                  href={repositoryUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 1,
                    minHeight: 44,
                    mt: 2,
                    color: 'text.secondary',
                    fontWeight: 700,
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                    '&:hover': { color: 'primary.textContrast' },
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                      outlineOffset: 2,
                    },
                  }}>
                  <GitHubIcon sx={{ fontSize: 18 }} />
                  GitHub
                </Box>
              )}
            </motion.div>
          </Box>
        </Box>
      </motion.div>

      {/* ===== プロダクト ===== */}
      <Box sx={{ py: { xs: 8, md: 12 } }}>
        <Box sx={{ ...CONTAINER_SX }}>
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}>
            <Typography sx={EYEBROW_SX}>Products</Typography>
            <Typography component='h2' sx={DISPLAY_SX}>
              Built with Kaze
            </Typography>
            {/* 1 行が長いと目が戻れなくなるので、読み物の幅に制限する */}
            <Typography sx={{ ...SECTION_LEAD_SX, mb: 2, maxWidth: '62ch' }}>
              業種の違う 4
              プロダクトが、同じトークンと同じ部品定義で動いています。
              色・余白・文字・角丸はすべて Storybook が単一ソースで、変えれば
              全プロダクトに同時に反映されます。
            </Typography>
            <Typography sx={{ ...SECTION_LEAD_SX, mb: 4, maxWidth: '62ch' }}>
              取り込み方は 2 通りあります。workspace 参照で部品を直接 import
              するか（3 プロダクト）、別リポジトリから kaze MCP で仕様だけを
              引いて再生成するか（kaze-ec）。後者は仕様と実装のずれを CI
              で検査しています。
            </Typography>
          </motion.div>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
              // カード内の各行（キャプチャ / アイコン / タイトル / 説明 /
              // techNote）を subgrid で継承させるため、行の高さは中身の最大に
              // 合わせる。これで説明文の行数が違ってもカード間で行頭が揃う。
              // 行数はカード側が実際の描画内容から算出するので、ここは
              // 「暗黙の行はすべて auto」とだけ言えばよい（本数を固定しない）
              gridAutoRows: 'auto',
              gap: 3,
            }}>
            {products.map((product, i) => (
              <ProductCard key={product.title} {...product} index={i} />
            ))}
          </Box>
        </Box>
      </Box>

      {/* ===== 立体で読む（機能としての 3D の実演） ===== */}
      <ReadIn3DSection />

      {/* セパレーター */}
      <BauhausDivider variant='a' />

      {/* ===== 特徴 ===== */}
      <Box sx={{ py: { xs: 10, md: 16 } }}>
        <Box sx={{ ...CONTAINER_SX }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: { xs: 4, md: 10 },
            }}>
            <Box>
              <motion.div
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}>
                <Typography sx={EYEBROW_SX}>Architecture</Typography>
                <Typography component='h2' sx={DISPLAY_SX}>
                  Architecture
                </Typography>
                <Typography sx={{ ...SECTION_LEAD_SX, mb: 4 }}>
                  トークン・テーマ・AIチャットで構成する設計基盤
                </Typography>
              </motion.div>
            </Box>
            <Box>
              {features.map((f, i) => (
                <FeatureItem key={f.number} {...f} index={i} />
              ))}
            </Box>
          </Box>
        </Box>
      </Box>

      {/* セパレーター */}
      <BauhausDivider variant='b' flip />

      {/* ===== テックスタック ===== */}
      <Box sx={{ py: { xs: 8, md: 14 } }}>
        <Box sx={{ ...CONTAINER_SX }}>
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}>
            <Typography sx={EYEBROW_SX}>Tech Stack</Typography>
            <Typography component='h2' sx={DISPLAY_SX}>
              Tech Stack
            </Typography>
            <Typography sx={{ ...SECTION_LEAD_SX, mb: 4 }}>
              使用している技術とツール
            </Typography>
          </motion.div>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' },
              gap: 2,
            }}>
            {[
              { label: 'React', desc: 'UI ライブラリ' },
              { label: 'MUI', desc: 'コンポーネントフレームワーク' },
              { label: 'Tailwind CSS', desc: 'ユーティリティ CSS' },
              { label: 'TypeScript', desc: '型安全' },
              { label: 'Storybook', desc: 'コンポーネントドキュメント' },
              { label: 'kaze MCP', desc: '設計知識を AI へ供給' },
              { label: 'Vite', desc: 'ビルドツール' },
              { label: 'Vitest', desc: 'テストフレームワーク' },
              { label: 'three.js', desc: '3D の描画（WebGL）' },
              { label: 'React Three Fiber', desc: 'three を React で組む' },
              { label: 'WebGL', desc: '立体は必要なときだけ遅延で読む' },
              { label: 'MapLibre GL', desc: '地図と拠点の柱' },
            ].map((tech, i) => (
              <motion.div
                key={tech.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}>
                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor: isDark
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(0,0,0,0.06)',
                    bgcolor: isDark
                      ? 'rgba(255,255,255,0.02)'
                      : 'rgba(255,255,255,0.5)',
                  }}>
                  <Typography
                    component='h3'
                    sx={{
                      fontSize: '1rem',
                      fontWeight: 700,
                      mb: 0.5,
                    }}>
                    {tech.label}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: '0.9rem',
                      color: 'text.secondary',
                    }}>
                    {tech.desc}
                  </Typography>
                </Box>
              </motion.div>
            ))}
          </Box>
        </Box>
      </Box>

      {/* セパレーター */}
      <BauhausDivider variant='c' />

      {/* ===== MCP Server ===== */}
      <Box sx={{ py: { xs: 8, md: 14 } }}>
        <Box sx={{ ...CONTAINER_SX }}>
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}>
            <Typography sx={EYEBROW_SX}>MCP Server</Typography>
            <Typography component='h2' sx={DISPLAY_SX}>
              AI に設計知識を配る
            </Typography>
            <Typography sx={{ ...SECTION_LEAD_SX, mb: 4 }}>
              トークン・部品仕様・禁止ルールを MCP
              で供給する。別のリポジトリでも AI が Kaze
              に準拠したコードを書けるようになる
            </Typography>
          </motion.div>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: { xs: 3, md: 6 },
              alignItems: 'start',
            }}>
            {/* 導入 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}>
              <Typography
                component='h3'
                sx={{ fontSize: '0.9rem', fontWeight: 700, mb: 1.5 }}>
                Claude Code なら 2 コマンド
              </Typography>
              <CommandBlock>
                {'/plugin marketplace add BoxPistols/kaze-ux\n'}
                {'/plugin install kaze-design@kaze-ux'}
              </CommandBlock>
              <Typography sx={{ ...MCP_NOTE_SX, mt: 2 }}>
                MCP に加えて Skills・レビュー用の SubAgent・禁止パターンを止める
                Hook が一度に入る
              </Typography>
              <Typography
                component='h3'
                sx={{ fontSize: '0.9rem', fontWeight: 700, mt: 4, mb: 1.5 }}>
                Cursor なら MCP だけ使える
              </Typography>
              <Typography sx={{ ...MCP_NOTE_SX, mb: 2 }}>
                <Box component='code' sx={{ mr: 0.5 }}>
                  .cursor/mcp.json
                </Box>
                に登録する。登録しても AI が MCP を使わないときは、次の文を
                Cursor のルールに加える
              </Typography>
              <CommandBlock wrap>{KAZE_MCP_CURSOR_RULE}</CommandBlock>
            </motion.div>

            {/* 何が引けるか */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.1 }}>
              <Typography
                component='h3'
                sx={{ fontSize: '0.9rem', fontWeight: 700, mb: 1.5 }}>
                エージェントが引けるもの
              </Typography>
              <Box sx={{ display: 'grid', gap: 1.5 }}>
                {[
                  {
                    name: 'get_token',
                    desc: 'デザイントークンをドットパスで取得',
                  },
                  {
                    name: 'get_component',
                    desc: '部品の props・a11y・import 元',
                  },
                  {
                    name: 'check_rule',
                    desc: '書いたコードを禁止パターンに照合',
                  },
                  { name: 'search', desc: 'トークンと部品を横断検索' },
                ].map((tool) => (
                  <Box
                    key={tool.name}
                    sx={{
                      display: 'flex',
                      gap: 1.5,
                      alignItems: 'baseline',
                      flexWrap: 'wrap',
                    }}>
                    <Box
                      component='code'
                      sx={{
                        fontSize: '0.86rem',
                        fontWeight: 700,
                        color: 'primary.main',
                        fontFamily:
                          'ui-monospace, SFMono-Regular, Menlo, monospace',
                      }}>
                      {tool.name}
                    </Box>
                    <Typography
                      sx={{ fontSize: '0.9rem', color: 'text.secondary' }}>
                      {tool.desc}
                    </Typography>
                  </Box>
                ))}
              </Box>
              <Box
                component='a'
                href={`${APP_LINKS.storybook()}?path=/story/guide-mcp-server--overview`}
                sx={{
                  ...TEXT_LINK_TAP_SX,
                  gap: 1,
                  mt: 2,
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  color: 'primary.main',
                  textDecoration: 'none',
                  transition: motionOf(['opacity'], 'macro'),
                  '&:hover': { opacity: 0.7 },
                }}>
                導入手順と仕組みを見る →
              </Box>
            </motion.div>
          </Box>

          {/* 公式の MCP との違い */}
          <Box sx={{ mt: { xs: 6, md: 8 } }}>
            <Typography
              component='h3'
              sx={{ fontSize: '0.9rem', fontWeight: 700, mb: 1.5 }}>
              MUI・Storybook の公式の MCP との違い
            </Typography>
            <Typography sx={{ ...MCP_NOTE_SX, mb: 2 }}>
              できることが違うので、一緒に登録して使える
            </Typography>
            <Box component='dl' sx={{ m: 0 }}>
              {MCP_DIFFERENCES.map((mcp) => (
                <Box
                  key={mcp.name}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '200px 1fr' },
                    gap: { xs: 0.5, md: 3 },
                    alignItems: 'baseline',
                    py: 1.5,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                  }}>
                  <Typography
                    component='dt'
                    sx={{ fontSize: '0.9rem', fontWeight: 700 }}>
                    {mcp.name}
                  </Typography>
                  <Typography component='dd' sx={{ ...MCP_NOTE_SX, m: 0 }}>
                    {mcp.desc}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </Box>

      {/* セパレーター */}
      <BauhausDivider variant='b' />

      {/* ===== 使い方 ===== */}
      <Box sx={{ py: { xs: 8, md: 14 } }}>
        <Box sx={{ ...CONTAINER_SX }}>
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}>
            <Typography sx={EYEBROW_SX}>Getting Started</Typography>
            <Typography component='h2' sx={DISPLAY_SX}>
              Getting Started
            </Typography>
            <Typography sx={{ ...SECTION_LEAD_SX, mb: 4 }}>
              3ステップではじめる
            </Typography>
          </motion.div>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
              gap: 3,
            }}>
            {[
              {
                step: '01',
                title: 'Storybook を見る',
                desc: 'コンポーネントの見た目と使い方を Storybook で確認。AI チャットで質問もできます。',
                link: APP_LINKS.storybook(),
                linkLabel: 'Storybook を開く',
              },
              {
                step: '02',
                title: 'プロダクトを触る',
                desc: 'SaaS Dashboard や KazeEats で、同じコンポーネントが実際にどう使われているか体験。',
                link: APP_LINKS.saas(),
                linkLabel: 'SaaS Demo を開く',
              },
              {
                step: '03',
                title: 'コードを書く',
                desc: 'pnpm install して開発開始。CLAUDE.md を読めば AI エージェントも DS 準拠コードを生成できます。',
                link: repositoryUrl,
                linkLabel: repositoryUrl ? 'GitHub' : undefined,
              },
            ].map((item, i) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}>
                <Box
                  sx={{
                    p: { xs: 3, md: 4 },
                    borderRadius: 3,
                    border: '1px solid',
                    borderColor: isDark
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(0,0,0,0.06)',
                    bgcolor: isDark
                      ? 'rgba(255,255,255,0.02)'
                      : 'rgba(255,255,255,0.5)',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                  }}>
                  <Typography
                    sx={{
                      fontSize: '0.9rem',
                      fontWeight: 700,
                      color: 'primary.textContrast',
                      fontFamily: 'monospace',
                      mb: 1.5,
                    }}>
                    {item.step}
                  </Typography>
                  <Typography
                    component='h3'
                    sx={{ fontSize: '1rem', fontWeight: 700, mb: 1 }}>
                    {item.title}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: '1rem',
                      color: 'text.secondary',
                      lineHeight: 1.8,
                      mb: 2,
                      flex: 1,
                    }}>
                    {item.desc}
                  </Typography>
                  {item.link && (
                    <Box
                      component='a'
                      href={item.link}
                      {...(item.link.startsWith('http')
                        ? { target: '_blank', rel: 'noopener noreferrer' }
                        : {})}
                      sx={{
                        ...TEXT_LINK_TAP_SX,
                        fontSize: '0.95rem',
                        fontWeight: 700,
                        color: 'primary.textContrast',
                        textDecoration: 'none',
                        '&:hover': { textDecoration: 'underline' },
                      }}>
                      {item.linkLabel} →
                    </Box>
                  )}
                </Box>
              </motion.div>
            ))}
          </Box>
        </Box>
      </Box>

      {/* セパレーター */}
      <BauhausDivider variant='a' flip />

      {/* ===== AI Chat 紹介 ===== */}
      <Box sx={{ py: { xs: 8, md: 14 } }}>
        <Box sx={{ ...CONTAINER_SX }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: { xs: 4, md: 8 },
              alignItems: 'center',
            }}>
            <motion.div
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}>
              <Typography sx={EYEBROW_SX}>Storybook AI Chat</Typography>
              <Typography component='h2' sx={DISPLAY_SX}>
                AI Concierge
              </Typography>
              <Typography
                sx={{
                  fontSize: '1rem',
                  color: 'text.secondary',
                  mb: 1,
                }}>
                各ページに常駐するAIアシスタント
              </Typography>
              <Typography
                sx={{
                  fontSize: '0.9rem',
                  color: 'text.secondary',
                  lineHeight: 1.8,
                  mb: 3,
                }}>
                Storybook の各ページに AI チャットを搭載。
                今見ているコンポーネントの使い方、設計意図、コード例をその場で質問できます。
                API キーがなくてもオフライン FAQ で基本的な質問に回答します。
              </Typography>
              <Box
                component='a'
                href={APP_LINKS.storybook()}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 1,
                  px: 3,
                  py: 1.25,
                  borderRadius: 2,
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  fontWeight: 700,
                  fontSize: '1rem',
                  textDecoration: 'none',
                  transition: motionOf(['transform', 'box-shadow']),
                  '&:hover': {
                    boxShadow: (t) =>
                      `0 4px 16px ${alpha(t.palette.primary.main, 0.25)}`,
                  },
                }}>
                Storybook で試す
              </Box>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}>
              <Box
                sx={{
                  p: 3,
                  borderRadius: 3,
                  border: '1px solid',
                  borderColor: isDark
                    ? 'rgba(255,255,255,0.06)'
                    : 'rgba(0,0,0,0.06)',
                  bgcolor: isDark
                    ? 'rgba(255,255,255,0.02)'
                    : 'rgba(255,255,255,0.5)',
                }}>
                {[
                  {
                    q: 'このコンポーネントは何？',
                    a: 'ページ文脈から自動で回答',
                  },
                  {
                    q: 'Figma でいうとどう作る？',
                    a: 'デザイナー向けに翻訳して説明',
                  },
                  { q: 'コード例を見せて', a: 'tsx のサンプルコードを生成' },
                  {
                    q: 'ダークモードの色は？',
                    a: 'テーマトークンから即座に回答',
                  },
                ].map((item) => (
                  <Box key={item.q} sx={{ mb: 2, '&:last-child': { mb: 0 } }}>
                    <Typography
                      sx={{
                        fontSize: '0.95rem',
                        fontWeight: 700,
                        color: 'primary.textContrast',
                        mb: 0.5,
                      }}>
                      Q: {item.q}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: '0.95rem',
                        color: 'text.secondary',
                      }}>
                      → {item.a}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </motion.div>
          </Box>
        </Box>
      </Box>

      {/* ===== 開発用ポート設定（DEV のみ表示） ===== */}
      {import.meta.env.DEV && <DevPortSettings />}

      {/* ===== フッター ===== */}
      <Box
        component='footer'
        sx={{
          borderTop: '1px solid',
          borderColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)',
        }}>
        <Box
          sx={{
            ...CONTAINER_SX,
            py: 4,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 2,
          }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <KazeLogo size={18} tone='outline' title='' />
            <Typography sx={{ fontSize: '0.95rem', fontWeight: 700 }}>
              Kaze Design System
            </Typography>
          </Box>
          <Box
            component='nav'
            aria-label={FOOTER_NAV_LABEL}
            sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 3 }}>
            {[
              { label: 'Storybook', href: APP_LINKS.storybook() },
              { label: 'SaaS Demo', href: APP_LINKS.saas() },
              { label: 'KazeEats', href: APP_LINKS.kazeEats() },
              { label: 'KazeLogistics', href: APP_LINKS.skyKaze() },
              // 公開先が設定されている時だけ出す（既定は出さない）
              ...(repositoryUrl
                ? [{ label: 'Source', href: repositoryUrl }]
                : []),
            ].map((link) => (
              <Box
                key={link.label}
                component='a'
                href={link.href}
                {...(link.href.startsWith('http')
                  ? { target: '_blank', rel: 'noopener noreferrer' }
                  : {})}
                sx={{
                  ...TEXT_LINK_TAP_SX,
                  fontSize: '0.9rem',
                  color: 'text.secondary',
                  textDecoration: 'none',
                  transition: motionOf(['color'], 'short'),
                  '&:hover': { color: 'primary.textContrast' },
                }}>
                {link.label}
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
