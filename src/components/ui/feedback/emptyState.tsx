import { Box, Typography, type SxProps, type Theme } from '@mui/material'
import type { ReactNode } from 'react'

interface EmptyStateBaseProps {
  /** 何が無いのかを述べる。「データがありません」で終わらせない */
  title: string
  /** 次に何をすればよいかを述べる */
  description?: string
  /** 次の一手。ボタンやリンクを渡す */
  action?: ReactNode
  /** 一覧の中に差し込むときは 'compact'、画面全体なら 'page' */
  size?: 'compact' | 'page'
  /**
   * 題名を見出しにするときの要素。画面にほかの見出しが無い（空の状態が
   * 画面の主題になる）ときは 'h1' を渡す。既定は見出しにしない
   */
  titleComponent?: 'h1' | 'h2' | 'h3' | 'p'
  sx?: SxProps<Theme>
}

/** アイコンで状態を示す（既定。compact でも出る） */
interface EmptyStateWithIcon extends EmptyStateBaseProps {
  /** 状態を表すアイコン。装飾なので支援技術からは隠す */
  icon?: ReactNode
  art?: never
}

/**
 * 意匠の絵（DepthStack など）で示す。icon とは同時に渡せない。
 * 画面全体（size='page'）のときだけ出す。一覧の中（compact）では作業面に
 * 意匠を置かない（1 画面 1 つ・作業の邪魔をしない）ので出さない
 */
interface EmptyStateWithArt extends EmptyStateBaseProps {
  art?: ReactNode
  icon?: never
}

export type EmptyStateProps = EmptyStateWithIcon | EmptyStateWithArt

const SIZE = {
  compact: { py: 6, iconSize: 40, titleVariant: 'subtitle1' as const },
  page: { py: 10, iconSize: 56, titleVariant: 'h5' as const },
}

/**
 * 空の状態。
 *
 * 一覧が 0 件になったときに、ただ何も出さないと「読み込み中なのか」
 * 「壊れているのか」「本当に無いのか」が区別できない。何が無いのかと、
 * 次に何をすればよいかを必ず出す。
 *
 * kaze-eats のカート／検索結果、saas-dashboard の未割当リストが
 * それぞれ独自に組んでいたものを 1 つにまとめた。
 *
 * 404 のような「経路の誤り」には NotFoundView を使う。こちらは
 * 「経路は正しいが中身が無い」ときのもの。
 */
export const EmptyState = ({
  title,
  description,
  icon,
  art,
  action,
  size = 'page',
  titleComponent = 'p',
  sx,
}: EmptyStateProps) => {
  const s = SIZE[size]
  // 意匠は画面全体のときだけ。compact では icon も art も無ければ何も出さない
  const showArt = Boolean(art) && size === 'page'

  return (
    <Box
      sx={[
        { textAlign: 'center', px: 3, py: s.py },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      {showArt && (
        <Box
          aria-hidden='true'
          data-empty-state-art=''
          sx={{ display: 'flex', justifyContent: 'center', mb: 3 }}>
          {art}
        </Box>
      )}
      {icon && !art && (
        <Box
          aria-hidden='true'
          sx={{
            color: 'text.disabled',
            mb: 2,
            lineHeight: 0,
            '& .MuiSvgIcon-root': { fontSize: s.iconSize },
          }}>
          {icon}
        </Box>
      )}
      <Typography
        variant={s.titleVariant}
        component={titleComponent}
        sx={{ fontWeight: 700, mb: description ? 1 : 0 }}>
        {title}
      </Typography>
      {description && (
        <Typography
          variant='body2'
          color='text.secondary'
          sx={{ maxWidth: 360, mx: 'auto', lineHeight: 1.8 }}>
          {description}
        </Typography>
      )}
      {action && <Box sx={{ mt: 3 }}>{action}</Box>}
    </Box>
  )
}
