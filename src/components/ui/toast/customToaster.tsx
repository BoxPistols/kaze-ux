// src/components/ui/toast/customToaster.tsx
import { useTheme } from '@mui/material'
import { useEffect, useState } from 'react'
import { Toaster } from 'sonner'

import { useDsMessages } from '@/locale'

export interface CustomToasterProps {
  /** 重ねて出す通知の上限。超えた分は古い順に隠れる */
  visibleToasts?: number
  /** リッチカラーを使用 */
  richColors?: boolean
  /** 表示位置 */
  position?:
    | 'top-left'
    | 'top-center'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-center'
    | 'bottom-right'
  /** トーストの表示時間（ミリ秒） */
  duration?: number
  /**
   * 明暗。省略時は MUI テーマの `palette.mode` に合わせる
   * （暗い画面に明るいトーストだけが浮かないように）
   */
  theme?: 'light' | 'dark' | 'system'
  /**
   * 画面の端からの距離（px）。固定のヘッダーや下部バーがある画面で、
   * トーストがそれらを覆わないようにずらす。
   * 覆ったままだと、表示中はその下のボタンが押せない
   */
  offset?: ToastOffset
  /** 狭い画面（600px 以下）での距離。省略時は offset と同じ */
  mobileOffset?: ToastOffset
}

/** 端ごとの距離。数値だけなら 4 辺とも同じ */
export type ToastOffset =
  number | { top?: number; right?: number; bottom?: number; left?: number }

/**
 * トーストコンポーネント。
 * トーストを使用するためにアプリ内の任意の場所に配置する必要がある。
 *
 * 使用例:
 * ```tsx
 * import { toast } from 'sonner'
 *
 * // 成功トースト
 * toast.success('保存しました')
 *
 * // エラートースト
 * toast.error('エラーが発生しました')
 *
 * // ローディングトースト
 * const id = toast.loading('処理中...')
 * // 後で閉じる
 * toast.dismiss(id)
 * ```
 *
 * sonner の設定の一覧: https://sonner.emilkowal.ski/toaster#api-reference
 */
export const CustomToaster = ({
  visibleToasts = 5,
  richColors = true,
  position = 'bottom-right',
  duration = 4000,
  theme,
  offset,
  mobileOffset,
}: CustomToasterProps) => {
  const [isMounted, setIsMounted] = useState(false)
  const mode = useTheme().palette.mode
  const { common } = useDsMessages()

  // 通知の置き場はブラウザにしか無い。サーバーの出力と食い違わないよう、最初の描画では出さない
  useEffect(() => {
    setIsMounted(true)
  }, [])

  if (!isMounted) {
    return null
  }

  return (
    <Toaster
      richColors={richColors}
      visibleToasts={visibleToasts}
      position={position}
      duration={duration}
      theme={theme ?? mode}
      offset={offset}
      // 狭い画面は別の既定値（16px）に切り替わる。指定が無ければ offset をそのまま使う
      mobileOffset={mobileOffset ?? offset}
      containerAriaLabel={common.notifications}
    />
  )
}

// sonnerのtoast関数を再エクスポート
export { toast } from 'sonner'
