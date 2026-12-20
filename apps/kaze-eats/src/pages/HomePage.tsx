import SearchIcon from '@mui/icons-material/Search'
import {
  Box,
  InputAdornment,
  Typography,
  useMediaQuery,
  type Theme,
} from '@mui/material'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { DepthStack } from '@/components/spatial/decor/DepthStack'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/feedback'
import { toast } from '@/components/ui/toast'

import { ActiveOrderCard } from '~/components/ActiveOrderCard'
import { FilterChip } from '~/components/FilterChip'
import { RestaurantCard } from '~/components/RestaurantCard'
import { useCartStore } from '~/data/cart'
import { useOrders, type Order } from '~/data/orders'
import { categories, restaurants } from '~/data/restaurants'
import { formatOrderDay, formatPrice, pluralize } from '~/utils/format'
import { getOrderStatus, isActiveStatus } from '~/utils/orderStatus'
import { buildReorder } from '~/utils/reorder'
import {
  FAST_MAX_MINUTES,
  LOW_FEE_MAX,
  TOP_RATED_MIN,
  hasActiveQuery,
  queryRestaurants,
  type QuickFilter,
  type RestaurantSort,
} from '~/utils/restaurantFilters'
import { useNow } from '~/utils/useNow'
import { VISUALLY_HIDDEN_SX } from '~/utils/visuallyHidden'

const SORT_OPTIONS: { value: RestaurantSort; label: string }[] = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'fastest', label: 'Fastest delivery' },
  { value: 'fee', label: 'Lowest delivery fee' },
]

// ラベルの数字は判定に使うしきい値から作る。別々に書くと、
// しきい値だけ変えて表示が嘘になる
const QUICK_FILTER_OPTIONS: { id: QuickFilter; label: string }[] = [
  { id: 'topRated', label: `Rated ${TOP_RATED_MIN}+` },
  { id: 'fast', label: `Under ${FAST_MAX_MINUTES} min` },
  { id: 'lowFee', label: `Delivery ${formatPrice(LOW_FEE_MAX)} or less` },
]

/** 「もう一度注文」に出す件数 */
const REORDER_LIMIT = 3
/** 「Order again」のカード 1 枚に要る最小幅 */
const REORDER_CARD_MIN_WIDTH = 280

/** 意匠の帯の縦横比。band の既定（16 / 5）では一覧が下へ押し出されるので低くする */
const BAND_ASPECT_RATIO = '16 / 3'

const PAGE_SX = {
  maxWidth: 1200,
  mx: 'auto',
  px: { xs: 4, md: 6 },
} as const

/** 横に流す列。端まで寄せ、スクロールバーは出さない */
const RAIL_SX = {
  display: 'flex',
  gap: 2,
  overflowX: 'auto',
  mx: { xs: -4, md: 0 },
  px: { xs: 4, md: 0 },
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
} as const

const SectionHeading = ({ title, meta }: { title: string; meta?: string }) => (
  <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 2, mb: 4 }}>
    <Typography
      component='h2'
      sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em' }}>
      {title}
    </Typography>
    {meta && (
      <Typography variant='body2' color='text.secondary'>
        {meta}
      </Typography>
    )}
  </Box>
)

export const HomePage = () => {
  const navigate = useNavigate()
  const now = useNow()
  const orders = useOrders()
  const setCartItems = useCartStore((s) => s.setItems)
  // 意匠の帯は広い画面でだけ置く。狭い画面では検索と店の一覧を先に見せる
  const showBand = useMediaQuery((t: Theme) => t.breakpoints.up('md'))

  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [sort, setSort] = useState<RestaurantSort>('recommended')
  const [quickFilters, setQuickFilters] = useState<ReadonlySet<QuickFilter>>(
    () => new Set()
  )

  const query = useMemo(
    () => ({ search, category: selectedCategory, sort, quickFilters }),
    [search, selectedCategory, sort, quickFilters]
  )
  const filteredRestaurants = useMemo(
    () => queryRestaurants(restaurants, query),
    [query]
  )
  const isFiltering = hasActiveQuery(query)

  const activeOrders = orders
    .map((order) => ({ order, status: getOrderStatus(order, now) }))
    .filter(({ status }) => isActiveStatus(status))

  // 同じ店を何度も並べない。店ごとに直近の 1 件だけ出す
  const pastOrders = useMemo(() => {
    const seen = new Set<string>()
    const result: Order[] = []
    for (const order of orders) {
      if (getOrderStatus(order, now) !== 'delivered') continue
      if (seen.has(order.restaurantId)) continue
      seen.add(order.restaurantId)
      result.push(order)
      if (result.length === REORDER_LIMIT) break
    }
    return result
  }, [orders, now])

  const toggleQuickFilter = (filter: QuickFilter) => {
    setQuickFilters((prev) => {
      const next = new Set(prev)
      if (next.has(filter)) next.delete(filter)
      else next.add(filter)
      return next
    })
  }

  const clearAll = () => {
    setSearch('')
    setSelectedCategory('all')
    setQuickFilters(new Set())
  }

  const handleReorder = (order: Order) => {
    const reorder = buildReorder(order, restaurants)
    if (!reorder || reorder.items.length === 0) {
      toast.error('These items are no longer available')
      return
    }
    setCartItems(reorder.items, reorder.restaurant)
    if (reorder.missing.length > 0) {
      toast.warning(`No longer available: ${reorder.missing.join(', ')}`)
    }
    navigate('/cart')
  }

  return (
    <Box sx={{ ...PAGE_SX, pt: { xs: 4, md: 6 }, pb: 10 }}>
      {/* 立方体の世界（eats）の帯。意匠なので読み上げず、取り除いても情報は減らない */}
      {showBand && (
        <DepthStack
          scene='eats'
          size='band'
          sx={{
            aspectRatio: BAND_ASPECT_RATIO,
            mb: 6,
            borderRadius: 3,
            // 奥へ退いた層が枠の外へはみ出さないように
            overflow: 'hidden',
          }}
        />
      )}
      <Typography
        component='h1'
        sx={{
          fontSize: { xs: 24, md: 28 },
          fontWeight: 700,
          letterSpacing: '-0.02em',
          mb: 4,
        }}>
        What would you like to eat?
      </Typography>

      <Box sx={{ maxWidth: 640, mb: 4 }}>
        <CustomTextField
          label=''
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          fullWidth
          placeholder='Search restaurants or cuisines'
          inputProps={{ 'aria-label': 'Search restaurants or cuisines' }}
          InputProps={{
            startAdornment: (
              <InputAdornment position='start'>
                <SearchIcon
                  aria-hidden='true'
                  sx={{ color: 'text.secondary' }}
                />
              </InputAdornment>
            ),
          }}
        />
      </Box>

      {activeOrders.length > 0 && !isFiltering && (
        <Box
          component='section'
          aria-label='Orders in progress'
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
            mb: 6,
          }}>
          {activeOrders.map(({ order, status }) => (
            <ActiveOrderCard
              key={order.id}
              order={order}
              status={status}
              now={now}
            />
          ))}
        </Box>
      )}

      <Box role='group' aria-label='Cuisine' sx={{ ...RAIL_SX, pb: 1, mb: 3 }}>
        {categories.map((cat) => (
          <FilterChip
            key={cat.id}
            label={cat.label}
            selected={selectedCategory === cat.id}
            onClick={() => setSelectedCategory(cat.id)}
          />
        ))}
      </Box>

      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 2,
          mb: 8,
        }}>
        <Box
          role='group'
          aria-label='Filters'
          sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, flex: 1 }}>
          {QUICK_FILTER_OPTIONS.map((option) => (
            <FilterChip
              key={option.id}
              label={option.label}
              selected={quickFilters.has(option.id)}
              onClick={() => toggleQuickFilter(option.id)}
            />
          ))}
        </Box>
        <Box sx={{ width: { xs: '100%', sm: 220 } }}>
          <CustomSelect
            clearable={false}
            label=''
            value={sort}
            onChange={(e) => setSort(e.target.value as RestaurantSort)}
            options={SORT_OPTIONS}
            fullWidth
            size='small'
            inputProps={{ 'aria-label': 'Sort restaurants' }}
          />
        </Box>
      </Box>

      {pastOrders.length > 0 && !isFiltering && (
        <Box component='section' sx={{ mb: 10 }}>
          <SectionHeading title='Order again' />
          <Box
            sx={{
              display: 'grid',
              gap: 3,
              // 幅に入る数だけ並べる。固定の 3 列だと、タブレット幅で中身が列を押し広げて
              // ページごと横にはみ出す
              gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${REORDER_CARD_MIN_WIDTH}px), 1fr))`,
            }}>
            {pastOrders.map((order) => (
              <Box
                key={order.id}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 3,
                  p: 4,
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 2,
                }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: 15, fontWeight: 700 }}>
                    {order.restaurantName}
                  </Typography>
                  <Typography variant='body2' color='text.secondary' noWrap>
                    {order.items.map((i) => i.name).join(', ')}
                  </Typography>
                  <Typography variant='body2' color='text.secondary'>
                    {formatOrderDay(new Date(order.placedAt), now)} ·{' '}
                    {formatPrice(order.total)}
                  </Typography>
                </Box>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => handleReorder(order)}
                  aria-label={`Reorder from ${order.restaurantName}`}>
                  Reorder
                </Button>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      <Box component='section'>
        <SectionHeading
          title={isFiltering ? 'Results' : 'All restaurants'}
          meta={pluralize(filteredRestaurants.length, 'restaurant')}
        />
        {/* 件数の変化を読み上げる。見出しの横の件数は視覚向け */}
        <Box role='status' sx={VISUALLY_HIDDEN_SX}>
          {isFiltering
            ? `${pluralize(filteredRestaurants.length, 'restaurant')} found`
            : ''}
        </Box>
        {filteredRestaurants.length > 0 ? (
          <Box
            sx={{
              display: 'grid',
              columnGap: 4,
              rowGap: 8,
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(2, 1fr)',
                lg: 'repeat(3, 1fr)',
              },
            }}>
            {filteredRestaurants.map((r, index) => (
              <RestaurantCard key={r.id} restaurant={r} eager={index < 3} />
            ))}
          </Box>
        ) : (
          <EmptyState
            // 空の状態は和紙の層の絵で示す（意匠。読み上げない）
            art={<DepthStack scene='empty' size='page' />}
            title='No restaurants match'
            description='Try a different search, or clear the filters.'
            action={
              <Button variant='outline' onClick={clearAll}>
                Clear filters
              </Button>
            }
          />
        )}
      </Box>
    </Box>
  )
}
