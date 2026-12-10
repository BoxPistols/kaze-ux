import { Box, type SxProps, type Theme } from '@mui/material'
import { useState } from 'react'

export interface RestaurantImageProps {
  src: string
  /** 高さを固定する場合に渡す。比率で決めるなら sx の aspectRatio を使う */
  height?: number
  /**
   * 画面に入る前から読むか。最初の表示に入る画像だけ true にする。
   * それ以外は遅延させ、スクロールして近づいたときに取得する
   */
  eager?: boolean
  sx?: SxProps<Theme>
}

/**
 * 店舗・料理の写真。
 *
 * CSS の background-image ではなく img 要素で出す。背景画像は
 * ブラウザの遅延読み込み（loading='lazy'）の対象にならず、一覧に
 * 並ぶ全店舗ぶんを最初の表示で取得してしまう。
 *
 * 写真は隣の店名が内容を言い尽くしている装飾なので alt は空にする。
 * 読めなかったときは要素を消し、下に敷いた面の色を見せる（白い穴に
 * しない）。高さは親で固定しているので、読み込み前後でずれない
 */
export const RestaurantImage = ({
  src,
  height,
  eager = false,
  sx,
}: RestaurantImageProps) => {
  const [failed, setFailed] = useState(false)

  return (
    <Box sx={{ height, bgcolor: 'action.selected', overflow: 'hidden', ...sx }}>
      {!failed && (
        <Box
          component='img'
          src={src}
          alt=''
          loading={eager ? 'eager' : 'lazy'}
          decoding='async'
          onError={() => setFailed(true)}
          sx={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      )}
    </Box>
  )
}
