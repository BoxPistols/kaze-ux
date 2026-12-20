import AddIcon from '@mui/icons-material/Add'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import StarIcon from '@mui/icons-material/Star'
import { Box, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { ConfirmDialog } from '@/components/ui/dialog'
import { NotFoundView } from '@/components/ui/feedback'
import { IconButton } from '@/components/ui/icon-button'
import { useReducedMotion } from '@/hooks/useReducedMotion'

import { CartPanel } from '~/components/CartPanel'
import { FilterChip } from '~/components/FilterChip'
import { QuantityStepper } from '~/components/QuantityStepper'
import { RestaurantImage } from '~/components/RestaurantImage'
import { useCartStore } from '~/data/cart'
import { restaurants, type MenuItem } from '~/data/restaurants'
import { HEADER_HEIGHT } from '~/theme/layout'
import { formatDeliveryTime, formatPrice } from '~/utils/format'
import { FREE_DELIVERY_THRESHOLD } from '~/utils/pricing'

/** カテゴリ列の高さ。見出しへ飛んだとき、この分だけ下げて隠れないようにする */
const CATEGORY_NAV_HEIGHT = 60

const POPULAR_ID = 'popular'

const sectionDomId = (id: string) =>
  `menu-${id.toLowerCase().replace(/\s+/g, '-')}`

// 動きを減らすかは OS の設定とアプリ内の設定（Account の SpatialPreferences）の両方で決める
const scrollToSection = (id: string, reducedMotion: boolean) => {
  document.getElementById(sectionDomId(id))?.scrollIntoView({
    behavior: reducedMotion ? 'auto' : 'smooth',
    block: 'start',
  })
}

const MenuItemRow = ({
  item,
  quantity,
  onAdd,
  onChange,
}: {
  item: MenuItem
  quantity: number
  onAdd: () => void
  onChange: (quantity: number) => void
}) => (
  <Box
    component='li'
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 4,
      p: 4,
      border: '1px solid',
      borderColor: quantity > 0 ? 'primary.main' : 'divider',
      borderRadius: 2,
    }}>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography component='h3' sx={{ fontSize: 15, fontWeight: 700 }}>
        {item.name}
      </Typography>
      <Typography
        variant='body2'
        color='text.secondary'
        sx={{
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}>
        {item.description}
      </Typography>
      <Typography
        variant='body2'
        sx={{ mt: 1, fontVariantNumeric: 'tabular-nums' }}>
        {formatPrice(item.price)}
        {item.spicy && (
          <Box component='span' sx={{ color: 'text.secondary' }}>
            {' '}
            · Spicy
          </Box>
        )}
      </Typography>
    </Box>
    {quantity > 0 ? (
      <QuantityStepper
        name={item.name}
        quantity={quantity}
        onChange={onChange}
      />
    ) : (
      <IconButton
        onClick={onAdd}
        aria-label={`Add ${item.name} to cart`}
        sx={{
          border: '1px solid',
          borderColor: 'divider',
          flexShrink: 0,
        }}>
        <AddIcon />
      </IconButton>
    )}
  </Box>
)

export const RestaurantPage = () => {
  const { id } = useParams()
  const restaurant = restaurants.find((r) => r.id === id)
  const reducedMotion = useReducedMotion()

  const cartItems = useCartStore((s) => s.items)
  const cartRestaurant = useCartStore((s) => s.restaurant)
  const addItem = useCartStore((s) => s.addItem)
  const replaceWith = useCartStore((s) => s.replaceWith)
  const updateQuantity = useCartStore((s) => s.updateQuantity)

  /** 別の店の品が入っているときに、足そうとした品を一時的に持つ */
  const [pendingItem, setPendingItem] = useState<MenuItem | null>(null)

  const sections = useMemo(() => {
    if (!restaurant) return []
    const byCategory = new Map<string, MenuItem[]>()
    for (const item of restaurant.menu) {
      byCategory.set(item.category, [
        ...(byCategory.get(item.category) ?? []),
        item,
      ])
    }
    const popular = restaurant.menu.filter((item) => item.popular)
    return [
      ...(popular.length > 0
        ? [{ id: POPULAR_ID, title: 'Popular', items: popular }]
        : []),
      ...Array.from(byCategory, ([title, items]) => ({
        id: title,
        title,
        items,
      })),
    ]
  }, [restaurant])

  if (!restaurant) return <NotFoundView homePath='/' />

  const quantityOf = (itemId: string) =>
    cartRestaurant?.id === restaurant.id
      ? (cartItems.find((i) => i.id === itemId)?.quantity ?? 0)
      : 0

  const handleAdd = (item: MenuItem) => {
    if (!addItem(item, restaurant)) setPendingItem(item)
  }

  const confirmReplace = () => {
    if (pendingItem) replaceWith(pendingItem, restaurant)
    setPendingItem(null)
  }

  return (
    <Box
      sx={{
        maxWidth: 1200,
        mx: 'auto',
        px: { xs: 4, md: 6 },
        pt: { xs: 3, md: 5 },
        // モバイルは下部のカートバーに隠れない余白を取る
        pb: { xs: 24, md: 10 },
      }}>
      <Box
        component={Link}
        to='/'
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 1,
          mb: 3,
          color: 'text.secondary',
          fontSize: 14,
          textDecoration: 'none',
          '&:hover': { color: 'text.primary' },
        }}>
        <ArrowBackIcon aria-hidden='true' sx={{ fontSize: 18 }} />
        All restaurants
      </Box>

      <RestaurantImage
        src={restaurant.image}
        eager
        sx={{
          aspectRatio: { xs: '16 / 9', md: '4 / 1' },
          borderRadius: 2,
          mb: 5,
        }}
      />

      <Typography
        component='h1'
        sx={{
          fontSize: { xs: 26, md: 32 },
          fontWeight: 700,
          letterSpacing: '-0.02em',
          lineHeight: 1.2,
        }}>
        {restaurant.name}
      </Typography>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 2,
          mt: 2,
          fontSize: 14,
          color: 'text.secondary',
        }}>
        <Box
          component='span'
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.5,
            color: 'text.primary',
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
          }}>
          <StarIcon aria-hidden='true' sx={{ fontSize: 16 }} />
          {restaurant.rating.toFixed(1)}
        </Box>
        <span>({restaurant.reviewCount} ratings)</span>
        <span aria-hidden='true'>·</span>
        <span>{restaurant.tags.join(', ')}</span>
      </Box>
      <Box
        component='dl'
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          columnGap: 8,
          rowGap: 2,
          mt: 4,
          mb: 0,
          '& dt': { fontSize: 12, color: 'text.secondary' },
          '& dd': {
            m: 0,
            fontSize: 15,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
          },
        }}>
        <div>
          <dt>Delivery time</dt>
          <dd>{formatDeliveryTime(restaurant.deliveryTime)}</dd>
        </div>
        <div>
          <dt>Delivery fee</dt>
          <dd>{formatPrice(restaurant.deliveryFee)}</dd>
        </div>
        <div>
          <dt>Minimum order</dt>
          <dd>{formatPrice(restaurant.minOrder)}</dd>
        </div>
      </Box>
      <Typography variant='body2' color='text.secondary' sx={{ mt: 3 }}>
        Free delivery on orders over {formatPrice(FREE_DELIVERY_THRESHOLD)}.
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: 'minmax(0, 1fr) 340px',
          },
          columnGap: 8,
          alignItems: 'start',
          mt: 4,
        }}>
        <Box sx={{ minWidth: 0 }}>
          <Box
            component='nav'
            aria-label='Menu sections'
            sx={{
              position: 'sticky',
              top: HEADER_HEIGHT,
              zIndex: 2,
              display: 'flex',
              gap: 2,
              height: CATEGORY_NAV_HEIGHT,
              alignItems: 'center',
              overflowX: 'auto',
              mx: { xs: -4, md: 0 },
              px: { xs: 4, md: 0 },
              bgcolor: 'background.default',
              borderBottom: '1px solid',
              borderColor: 'divider',
              scrollbarWidth: 'none',
              '&::-webkit-scrollbar': { display: 'none' },
            }}>
            {sections.map((section) => (
              <FilterChip
                key={section.id}
                label={section.title}
                selected={false}
                onClick={() => scrollToSection(section.id, reducedMotion)}
              />
            ))}
          </Box>

          {sections.map((section) => (
            <Box
              component='section'
              key={section.id}
              id={sectionDomId(section.id)}
              aria-labelledby={`${sectionDomId(section.id)}-title`}
              sx={{
                pt: 6,
                scrollMarginTop: HEADER_HEIGHT + CATEGORY_NAV_HEIGHT,
              }}>
              <Typography
                component='h2'
                id={`${sectionDomId(section.id)}-title`}
                sx={{ fontSize: 20, fontWeight: 700, mb: 3 }}>
                {section.title}
              </Typography>
              <Box
                component='ul'
                sx={{
                  listStyle: 'none',
                  p: 0,
                  m: 0,
                  display: 'grid',
                  gap: 3,
                  gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' },
                }}>
                {section.items.map((item) => (
                  <MenuItemRow
                    key={item.id}
                    item={item}
                    quantity={quantityOf(item.id)}
                    onAdd={() => handleAdd(item)}
                    onChange={(q) => updateQuantity(item.id, q)}
                  />
                ))}
              </Box>
            </Box>
          ))}
        </Box>

        <Box
          sx={{
            display: { xs: 'none', md: 'block' },
            position: 'sticky',
            top: HEADER_HEIGHT + 24,
            mt: 6,
          }}>
          <CartPanel />
        </Box>
      </Box>

      <ConfirmDialog
        open={pendingItem !== null}
        title='Start a new order?'
        message={`Your cart has items from ${cartRestaurant?.name ?? 'another restaurant'}. Adding this will clear them and start a new order from ${restaurant.name}.`}
        confirmText='Start new order'
        cancelText='Keep current cart'
        onConfirm={confirmReplace}
        onCancel={() => setPendingItem(null)}
      />
    </Box>
  )
}
