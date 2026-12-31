import {
  alpha,
  Box,
  Button,
  Card,
  CardContent,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material'
import { type ReactNode } from 'react'

import { motionOf } from '@/themes/motion'

export interface ServiceCardProps {
  /** サービス名 */
  title: string
  /** サービスの説明 */
  description?: string
  /** サービスアイコン */
  icon?: ReactNode
  /** 接続状態 */
  connected: boolean
  /** 読み込み中 */
  loading?: boolean
  /** エラー状態 */
  error?: boolean
  /** 登録ボタンクリック時のコールバック */
  onRegisterClick?: () => void
  /** 登録ボタンのラベル */
  registerButtonLabel?: string
  /** アカウントリスト表示領域 */
  children?: ReactNode
  /** カスタムヘッダー */
  headerContent?: ReactNode
}

/** 読み込み中に出す行の数。連携が 1〜2 件のときに高さがほぼ変わらない */
const SKELETON_ROWS = ['first', 'second'] as const

/** 状態のラベル・見出し・アカウントの一覧という、読み込み後の並びをなぞる */
const ServiceCardSkeleton = () => (
  <Stack spacing={3} aria-hidden='true' sx={{ pb: 1 }}>
    <Skeleton variant='rounded' width={80} height={24} />
    <Stack spacing={1}>
      <Skeleton variant='text' width={120} height={20} />
      {SKELETON_ROWS.map((row) => (
        <Stack
          key={row}
          direction='row'
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            p: 2,
            borderRadius: 1,
            bgcolor: 'action.hover',
          }}>
          <Skeleton variant='text' width={100} height={20} />
          <Stack direction='row' spacing={1}>
            <Skeleton variant='circular' width={24} height={24} />
            <Skeleton variant='circular' width={24} height={24} />
          </Stack>
        </Stack>
      ))}
    </Stack>
  </Stack>
)

/**
 * サービスカードコンポーネント
 * 外部サービス連携状態を表示するカード
 *
 * @example
 * ```tsx
 * <ServiceCard
 *   title="AWS S3"
 *   description="クラウドストレージサービス"
 *   icon={<StorageIcon />}
 *   connected={true}
 *   onRegisterClick={() => handleRegister()}
 * />
 * ```
 */
export const ServiceCard = ({
  title,
  description,
  icon,
  connected: _connected,
  loading = false,
  error = false,
  onRegisterClick,
  registerButtonLabel = 'システム連携する',
  children,
  headerContent,
}: ServiceCardProps) => {
  return (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        transition: motionOf(['border-color', 'box-shadow'], 'short'),
        '&:hover': {
          boxShadow: (theme) =>
            theme.palette.mode === 'dark'
              ? `0 12px 40px ${alpha(theme.palette.primary.main, 0.15)}`
              : `0 12px 40px ${alpha(theme.palette.primary.main, 0.12)}`,
          borderColor: 'primary.main',
        },
      }}>
      {/* ヘッダー */}
      <Box
        sx={{
          p: 3,
          borderBottom: 1,
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          gap: 2,
        }}>
        {icon && (
          <Box
            sx={{
              width: 48,
              height: 48,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 2,
              bgcolor: 'action.hover',
              color: 'text.secondary',
            }}>
            {icon}
          </Box>
        )}
        <Box sx={{ flex: 1 }}>
          <Typography variant='md' fontWeight={700} component='h3'>
            {title}
          </Typography>
          {description && (
            <Typography variant='sm' color='text.secondary' sx={{ mt: 0.5 }}>
              {description}
            </Typography>
          )}
        </Box>
        {headerContent}
      </Box>

      {/* コンテンツ */}
      <CardContent
        aria-busy={loading}
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          p: 3,
        }}>
        {loading ? <ServiceCardSkeleton /> : <>{children}</>}

        {/* 登録ボタン */}
        {onRegisterClick && (
          <Box sx={{ mt: 3 }}>
            {loading ? (
              <Skeleton
                variant='rectangular'
                width='100%'
                height={36}
                sx={{ borderRadius: 1 }}
              />
            ) : (
              <Button
                variant='contained'
                fullWidth
                onClick={onRegisterClick}
                disabled={loading || error}>
                {registerButtonLabel}
              </Button>
            )}
          </Box>
        )}
      </CardContent>
    </Card>
  )
}
