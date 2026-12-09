import AccessTimeIcon from '@mui/icons-material/AccessTime'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import DeliveryDiningIcon from '@mui/icons-material/DeliveryDining'
import SearchIcon from '@mui/icons-material/Search'
import StarIcon from '@mui/icons-material/Star'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import { Box, Typography, Grid, InputAdornment, Rating } from '@mui/material'
import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { CustomChip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/feedback'
import { elevation } from '@/themes/elevation'
import { motionOf } from '@/themes/motion'

import { RestaurantImage } from '~/components/RestaurantImage'
import { restaurants, categories } from '~/data/restaurants'
import { KE_GREEN, KE_GREEN_DARK, KE_ON_GREEN, KE_STAR } from '~/theme/colors'
import { formatPrice } from '~/utils/format'
import {
  FAST_MAX_MINUTES,
  LOW_FEE_MAX,
  TOP_RATED_MIN,
  hasActiveQuery,
  queryRestaurants,
  type QuickFilter,
  type RestaurantSort,
} from '~/utils/restaurantFilters'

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

const formatCount = (count: number) =>
  `${count} ${count === 1 ? 'restaurant' : 'restaurants'}`

export const HomePage = () => {
  const navigate = useNavigate()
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

  const featuredRestaurants = restaurants.filter((r) => r.featured)

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh' }}>
      {/* Hero Section */}
      <Box
        sx={{
          background: (theme) =>
            theme.palette.mode === 'dark'
              ? 'linear-gradient(135deg, #0a0a0a 0%, #1a2e1a 100%)'
              : `linear-gradient(135deg, ${KE_GREEN} 0%, ${KE_GREEN_DARK} 100%)`,
          pt: { xs: 4, md: 6 },
          pb: { xs: 5, md: 7 },
          px: 3,
        }}>
        <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
          <Typography
            variant='h3'
            component='h1'
            sx={{
              fontWeight: 700,
              color: '#fff',
              mb: 1,
              fontSize: { xs: '1.75rem', md: '2.5rem' },
              letterSpacing: '-0.02em',
            }}>
            Delicious food,
            <br />
            delivered to your door.
          </Typography>
          <Typography
            variant='body1'
            sx={{
              color: 'rgba(255,255,255,0.8)',
              mb: 3,
              fontSize: { xs: '0.95rem', md: '1.1rem' },
              maxWidth: 480,
            }}>
            Order from the best restaurants near you
          </Typography>

          <Box sx={{ maxWidth: 560 }}>
            <CustomTextField
              label=''
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              fullWidth
              placeholder='Search restaurants, cuisines, dishes...'
              InputProps={{
                startAdornment: (
                  <InputAdornment position='start'>
                    <SearchIcon sx={{ color: 'text.secondary' }} />
                  </InputAdornment>
                ),
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  bgcolor: 'background.paper',
                  borderRadius: 3,
                  boxShadow: (theme) => theme.shadows[elevation.overlay],
                },
              }}
            />
          </Box>
        </Box>
      </Box>

      <Box sx={{ maxWidth: 1200, mx: 'auto', px: 3, pt: 3 }}>
        {/* Category Chips */}
        <Box
          sx={{
            display: 'flex',
            gap: 1,
            mb: 1.5,
            overflowX: 'auto',
            pb: 1,
            '&::-webkit-scrollbar': { height: 4 },
            '&::-webkit-scrollbar-thumb': {
              borderRadius: 2,
              bgcolor: 'divider',
            },
          }}>
          {categories.map((cat) => (
            <CustomChip
              key={cat.id}
              label={cat.label}
              onClick={() => setSelectedCategory(cat.id)}
              variant={selectedCategory === cat.id ? 'filled' : 'outlined'}
              color={selectedCategory === cat.id ? 'success' : 'default'}
              sx={{
                flexShrink: 0,
                fontWeight: selectedCategory === cat.id ? 700 : 400,
                px: 1,
                cursor: 'pointer',
              }}
            />
          ))}
        </Box>

        {/* 絞り込みと並び順。
            カテゴリが「何を食べるか」なのに対し、こちらは「どう選ぶか」。
            配達料・到着時間・評価は注文を決める主な材料なので、
            店を開く前に一覧の段階で比べられるようにする */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            flexWrap: 'wrap',
            mb: 3,
          }}>
          {QUICK_FILTER_OPTIONS.map((option) => {
            const active = quickFilters.has(option.id)
            return (
              <CustomChip
                key={option.id}
                label={option.label}
                onClick={() => toggleQuickFilter(option.id)}
                aria-pressed={active}
                variant={active ? 'filled' : 'outlined'}
                color={active ? 'success' : 'default'}
                sx={{ fontWeight: active ? 700 : 400, cursor: 'pointer' }}
              />
            )
          })}
          <Box sx={{ ml: 'auto', minWidth: 190 }}>
            <CustomSelect
              label='Sort by'
              size='small'
              value={sort}
              onChange={(e) => setSort(e.target.value as RestaurantSort)}
              options={SORT_OPTIONS}
              fullWidth
            />
          </Box>
        </Box>

        {/* Featured Restaurants */}
        {!isFiltering && (
          <Box sx={{ mb: 5 }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                mb: 2,
              }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TrendingUpIcon
                  sx={{ color: 'primary.textContrast', fontSize: 24 }}
                  aria-hidden='true'
                />
                <Typography
                  variant='h6'
                  sx={{ fontWeight: 700, letterSpacing: '-0.01em' }}>
                  Featured Restaurants
                </Typography>
              </Box>
            </Box>
            <Box
              sx={{
                display: 'flex',
                gap: 3,
                overflowX: 'auto',
                pb: 2,
                '&::-webkit-scrollbar': { height: 4 },
                '&::-webkit-scrollbar-thumb': {
                  borderRadius: 2,
                  bgcolor: 'divider',
                },
              }}>
              {featuredRestaurants.map((r) => (
                <Card
                  key={r.id}
                  role='link'
                  tabIndex={0}
                  aria-label={r.name}
                  onKeyDown={(e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      navigate(`/restaurant/${r.id}`)
                    }
                  }}
                  sx={{
                    minWidth: 300,
                    cursor: 'pointer',
                    // 影スケールが mode 別に生成されるため light/dark 分岐は不要
                    transition: motionOf(
                      ['box-shadow', 'transform', 'border-color'],
                      'short'
                    ),
                    overflow: 'hidden',
                    '&:hover': {
                      transform: 'translateY(-6px)',
                      boxShadow: (theme) => theme.shadows[elevation.popover],
                    },
                  }}
                  onClick={() => navigate(`/restaurant/${r.id}`)}>
                  <Box sx={{ position: 'relative', overflow: 'hidden' }}>
                    {/* 注目店舗は最初の表示に入るので、遅延させず先に読む */}
                    <RestaurantImage src={r.image} height={180} eager />
                    <Box
                      sx={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: '50%',
                        // 写真の明るさは制御できない。最悪ケース（白い写真）
                        // でも上に乗る文字が基準を満たす濃さにする。
                        // 0.6 だと半透明の副次テキストが 4.07:1 まで落ちた
                        background:
                          'linear-gradient(to top, rgba(0,0,0,0.7), transparent)',
                      }}
                    />
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 12,
                        left: 12,
                        bgcolor: KE_GREEN,
                        color: KE_ON_GREEN,
                        px: 1.5,
                        py: 0.5,
                        borderRadius: 2,
                        fontSize: '0.86rem',
                        fontWeight: 700,
                      }}>
                      Featured
                    </Box>
                    <Box
                      sx={{
                        position: 'absolute',
                        bottom: 12,
                        left: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                      }}>
                      <StarIcon
                        sx={{ fontSize: 18, color: KE_STAR }}
                        aria-hidden='true'
                      />
                      <Typography
                        variant='body2'
                        sx={{ color: '#fff', fontWeight: 700 }}>
                        {r.rating}
                      </Typography>
                      <Typography
                        variant='body2'
                        sx={{ color: 'rgba(255,255,255,0.85)' }}>
                        ({r.reviewCount}+)
                      </Typography>
                    </Box>
                  </Box>
                  <CardContent className='p-5'>
                    <Typography
                      variant='subtitle1'
                      sx={{ fontWeight: 700, mb: 0.5 }}>
                      {r.name}
                    </Typography>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        color: 'text.secondary',
                      }}>
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                        }}>
                        <AccessTimeIcon
                          sx={{ fontSize: 18 }}
                          aria-hidden='true'
                        />
                        <Typography variant='body2'>
                          {r.deliveryTime}
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                        }}>
                        <DeliveryDiningIcon
                          sx={{ fontSize: 18 }}
                          aria-hidden='true'
                        />
                        <Typography variant='body2'>
                          {formatPrice(r.deliveryFee)}
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              ))}
            </Box>
          </Box>
        )}

        {/* All Restaurants */}
        <Box sx={{ mb: 4 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 1.5,
              flexWrap: 'wrap',
              mb: 3,
            }}>
            <Typography
              variant='h6'
              component='h2'
              sx={{ fontWeight: 700, letterSpacing: '-0.01em' }}>
              {selectedCategory === 'all'
                ? 'All Restaurants'
                : `${categories.find((c) => c.id === selectedCategory)?.label} Restaurants`}
            </Typography>
            {/* 件数は絞り込みの結果そのもの。読み上げにも変化を伝える */}
            <Typography
              variant='body2'
              color='text.secondary'
              role='status'
              aria-live='polite'>
              {formatCount(filteredRestaurants.length)}
            </Typography>
            {isFiltering && (
              <Button variant='link' size='sm' onClick={clearAll}>
                Clear all
              </Button>
            )}
          </Box>

          <Grid container spacing={3}>
            {filteredRestaurants.map((r) => (
              <Grid key={r.id} size={{ xs: 12, sm: 6, md: 4 }}>
                <Card
                  role='link'
                  tabIndex={0}
                  aria-label={r.name}
                  onKeyDown={(e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      navigate(`/restaurant/${r.id}`)
                    }
                  }}
                  sx={{
                    cursor: 'pointer',
                    transition: motionOf(
                      ['box-shadow', 'transform', 'border-color'],
                      'short'
                    ),
                    overflow: 'hidden',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    '&:hover': {
                      transform: 'translateY(-4px)',
                      boxShadow: (theme) => theme.shadows[elevation.overlay],
                    },
                  }}
                  onClick={() => navigate(`/restaurant/${r.id}`)}>
                  <Box sx={{ position: 'relative', overflow: 'hidden' }}>
                    <RestaurantImage src={r.image} height={200} />
                    <Box
                      sx={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: '40%',
                        background:
                          'linear-gradient(to top, rgba(0,0,0,0.5), transparent)',
                      }}
                    />
                    <Box
                      sx={{
                        position: 'absolute',
                        bottom: 10,
                        right: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                        bgcolor: 'rgba(0,0,0,0.65)',
                        px: 1.5,
                        py: 0.5,
                        borderRadius: 2,
                      }}>
                      <AccessTimeIcon
                        sx={{ fontSize: 16, color: '#fff' }}
                        aria-hidden='true'
                      />
                      <Typography
                        variant='caption'
                        sx={{ color: '#fff', fontWeight: 400 }}>
                        {r.deliveryTime}
                      </Typography>
                    </Box>
                  </Box>
                  <CardContent className='flex-1 p-5'>
                    <Typography
                      variant='subtitle1'
                      sx={{ fontWeight: 700, mb: 0.5 }}>
                      {r.name}
                    </Typography>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                        mb: 1,
                      }}>
                      <Rating
                        value={r.rating}
                        precision={0.1}
                        size='small'
                        readOnly
                      />
                      <Typography
                        variant='body2'
                        sx={{ fontWeight: 700, ml: 0.5 }}>
                        {r.rating}
                      </Typography>
                      <Typography variant='body2' color='text.secondary'>
                        ({r.reviewCount}+)
                      </Typography>
                    </Box>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                        color: 'text.secondary',
                        mb: 1.5,
                      }}>
                      <DeliveryDiningIcon
                        sx={{ fontSize: 16 }}
                        aria-hidden='true'
                      />
                      {/* 配達料と最低注文額は、店を開く前に見せる。
                          会計で初めて知る費用が、注文をやめる最大の理由になる */}
                      <Typography variant='body2'>
                        {formatPrice(r.deliveryFee)} delivery · Min.{' '}
                        {formatPrice(r.minOrder)}
                      </Typography>
                    </Box>
                    <Box
                      sx={{
                        display: 'flex',
                        gap: 0.5,
                        flexWrap: 'wrap',
                      }}>
                      {r.tags.map((tag) => (
                        <CustomChip
                          key={tag}
                          label={tag}
                          size='small'
                          variant='outlined'
                          sx={{ fontSize: '0.86rem' }}
                        />
                      ))}
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            ))}
            {filteredRestaurants.length === 0 && (
              <Grid size={12}>
                <EmptyState
                  icon={<SearchIcon />}
                  title='No restaurants found'
                  description='Try a different search or category'
                  action={
                    <Button
                      variant='outline'
                      onClick={() => {
                        setSearch('')
                        setSelectedCategory('all')
                      }}>
                      <ArrowForwardIcon
                        sx={{ fontSize: 18, mr: 0.5 }}
                        aria-hidden='true'
                      />
                      View all restaurants
                    </Button>
                  }
                />
              </Grid>
            )}
          </Grid>
        </Box>
      </Box>
    </Box>
  )
}
