import { Box, Skeleton, type SxProps, type Theme } from '@mui/material'

export interface PageLoadingProps {
  /** 支援技術に伝える文言。何を待っているのかを述べる */
  label?: string
  /**
   * 骨組みの形。これから出る画面に近いものを選ぶと、表示が切り替わる
   * ときのがたつきが小さい
   * - 'page': 見出し + 本文ブロック（一覧・フォームなど）
   * - 'fill': 親の領域を 1 枚で埋める（地図・全面ビューなど）
   */
  variant?: 'page' | 'fill'
  sx?: SxProps<Theme>
}

const DEFAULT_LABEL = '読み込み中'
/** 本文ブロックの高さ。上から順に小さくし、画面の重心を上に置く */
const BLOCK_HEIGHTS = [160, 120, 120] as const

/**
 * 画面の読み込み中に出す骨組み。
 *
 * 画面ごとにコードを分割すると、初めて開く画面では取得を待つ時間が
 * 生まれる。その間を白紙にすると「壊れたのか」と区別できないため、
 * これから出る画面の形だけを先に置く。
 *
 * 回転する輪（スピナー）ではなく骨組みにしているのは、待ち時間が
 * 短いときに一瞬だけ輪が出て消えるほうが目障りなため。
 *
 * 一覧が 0 件のときは EmptyState、経路の誤りは NotFoundView を使う。
 */
export const PageLoading = ({
  label = DEFAULT_LABEL,
  variant = 'page',
  sx,
}: PageLoadingProps) => {
  if (variant === 'fill') {
    return (
      <Box
        role='status'
        aria-label={label}
        aria-busy='true'
        // sx は関数・配列でも渡せるので、展開せず配列で合成する
        sx={[
          { flex: 1, minHeight: 240, display: 'flex' },
          ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
        ]}>
        <Skeleton
          variant='rectangular'
          animation='wave'
          sx={{ flex: 1, height: 'auto' }}
        />
      </Box>
    )
  }

  return (
    <Box role='status' aria-label={label} aria-busy='true' sx={sx}>
      <Skeleton variant='text' width='32%' sx={{ fontSize: '2rem' }} />
      <Skeleton variant='text' width='56%' sx={{ mb: 3 }} />
      {BLOCK_HEIGHTS.map((height, index) => (
        <Skeleton
          // 並びが固定の飾りなので index を key にしてよい
          key={index}
          variant='rounded'
          height={height}
          sx={{ mb: 2 }}
        />
      ))}
    </Box>
  )
}
