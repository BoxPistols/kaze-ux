import StarIcon from '@mui/icons-material/Star'
import { Box, Typography } from '@mui/material'
import { Link } from 'react-router-dom'

import { DepthCard } from '@/components/spatial/decor/DepthCard'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { motionOf } from '@/themes/motion'

import { RestaurantImage } from './RestaurantImage'

import type { Restaurant } from '~/data/restaurants'

import { formatDeliveryTime, formatPrice } from '~/utils/format'
import { VISUALLY_HIDDEN_SX } from '~/utils/visuallyHidden'

export interface RestaurantCardProps {
  restaurant: Restaurant
  /** 最初の表示に入る位置か。入るものだけ画像を先に読む */
  eager?: boolean
}

/**
 * 店舗の一覧カード。
 *
 * 枠や影で囲まず、写真と文字だけで組む。カード全体が 1 つのリンクで、
 * 読み上げは「店名、評価、到着見込み、配達料」の順になる。
 *
 * マウスで指したときだけ浅く浮かせる（DepthCard lift。文字を載せた面なので傾けない）。
 * 動きを減らす設定（OS とアプリ内の設定の両方）では浮かせず、写真の拡大もしない
 */
export const RestaurantCard = ({
  restaurant: r,
  eager = false,
}: RestaurantCardProps) => {
  const reducedMotion = useReducedMotion()
  return (
    <DepthCard variant='lift'>
      <Box
        component={Link}
        to={`/restaurant/${r.id}`}
        sx={{
          display: 'block',
          color: 'inherit',
          textDecoration: 'none',
          borderRadius: 2,
          outline: 'none',
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.main',
            outlineOffset: 4,
          },
          ...(reducedMotion
            ? {}
            : {
                '&:hover img': { transform: 'scale(1.03)' },
                '& img': { transition: motionOf(['transform'], 'short') },
              }),
        }}>
        <Box sx={{ position: 'relative' }}>
          <RestaurantImage
            src={r.image}
            eager={eager}
            sx={{ aspectRatio: '16 / 9', borderRadius: 1.5 }}
          />
          {r.featured && (
            <Box
              component='span'
              sx={{
                position: 'absolute',
                top: 8,
                left: 8,
                px: 2,
                py: 0.5,
                borderRadius: 1,
                bgcolor: 'background.paper',
                color: 'text.primary',
                fontSize: 12,
                fontWeight: 700,
                lineHeight: 1.5,
              }}>
              Popular near you
            </Box>
          )}
        </Box>
        <Box sx={{ pt: 2.5 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 2,
            }}>
            <Typography
              component='h3'
              noWrap
              sx={{ fontSize: 16, fontWeight: 700, lineHeight: 1.4 }}>
              {r.name}
            </Typography>
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                flexShrink: 0,
                fontSize: 14,
                fontVariantNumeric: 'tabular-nums',
              }}>
              <StarIcon
                aria-hidden='true'
                sx={{ fontSize: 16, color: 'text.primary' }}
              />
              <Box component='span' sx={{ fontWeight: 700 }}>
                <Box component='span' sx={VISUALLY_HIDDEN_SX}>
                  Rated{' '}
                </Box>
                {r.rating.toFixed(1)}
              </Box>
              <Box component='span' sx={{ color: 'text.secondary' }}>
                ({r.reviewCount})
              </Box>
            </Box>
          </Box>
          <Typography variant='body2' color='text.secondary' noWrap>
            {formatDeliveryTime(r.deliveryTime)} · {formatPrice(r.deliveryFee)}{' '}
            delivery · {r.tags[0]}
          </Typography>
        </Box>
      </Box>
    </DepthCard>
  )
}
