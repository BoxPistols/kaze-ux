// src/components/ui/feedback/notFoundView.tsx
import { Home, ArrowBack } from '@mui/icons-material'
import {
  Box,
  Container,
  Typography,
  Button,
  type SxProps,
  type Theme,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'

import { DepthStack } from '@/components/spatial/decor/DepthStack'
import { useDsMessages } from '@/locale'

export interface NotFoundViewProps {
  /** ホームへのパス */
  homePath?: string
  /**
   * 意匠の絵（DepthStack 'lost'。CSS 3D で three は読まない）を出すか。
   * 既定 true。画面に別の意匠があるときや、簡素にしたいときは false
   */
  decor?: boolean
  /** カスタムスタイル */
  sx?: SxProps<Theme>
}

/**
 * 404（経路の誤り）。中身が無いだけのときは EmptyState を使う。
 * 既定で「迷子」の意匠（紙が散り、稜線が途切れ、立体が紙の外で倒れかけた絵）を
 * 添える。意匠は aria-hidden で、見出しと文言だけで意味が通る
 */
export const NotFoundView = ({
  homePath = '/',
  decor = true,
  sx,
}: NotFoundViewProps) => {
  const messages = useDsMessages()
  const navigate = useNavigate()

  const handleGoHome = () => {
    navigate(homePath)
  }

  const handleGoBack = () => {
    navigate(-1)
  }

  return (
    <Container
      maxWidth='md'
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '80vh',
        textAlign: 'center',
        ...sx,
      }}>
      {decor && <DepthStack scene='lost' size='page' sx={{ mb: 2 }} />}
      <Box sx={{ mb: 4 }}>
        <Typography
          variant='h1'
          sx={{
            fontSize: { xs: '4rem', md: '6rem' },
            fontWeight: 'bold',
            color: 'primary.main',
            mb: 2,
          }}>
          404
        </Typography>
        <Typography
          variant='h4'
          sx={{
            mb: 2,
            color: 'text.primary',
            fontWeight: 400,
          }}>
          {messages.notFound.title}
        </Typography>
        <Typography
          variant='body1'
          sx={{
            mb: 4,
            color: 'text.secondary',
            maxWidth: 500,
          }}>
          {messages.notFound.description}
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'flex',
          gap: 2,
          flexDirection: { xs: 'column', sm: 'row' },
          width: { xs: '100%', sm: 'auto' },
        }}>
        <Button
          variant='outlined'
          size='large'
          startIcon={<ArrowBack />}
          onClick={handleGoBack}
          sx={{
            px: 4,
            py: 1.5,
            borderRadius: 2,
          }}>
          {messages.notFound.back}
        </Button>
        <Button
          variant='contained'
          size='large'
          startIcon={<Home />}
          onClick={handleGoHome}
          sx={{
            px: 4,
            py: 1.5,
            borderRadius: 2,
          }}>
          {messages.notFound.home}
        </Button>
      </Box>
    </Container>
  )
}
