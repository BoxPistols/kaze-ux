/**
 * KazeLogistics — 配送管理システム
 *
 * 3フェーズ:
 * - 準備: 荷物管理・伝票・車両点検（通常ページ）
 * - 監視: フルスクリーンマップ（フローティングUI）
 * - 結果: 配送サマリー（通常ページ）
 */
import { Box } from '@mui/material'
import CssBaseline from '@mui/material/CssBaseline'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { toast } from 'sonner'

import { ThemeProvider } from '@/components/ThemeProvider'
import { PageErrorBoundary, PageLoading } from '@/components/ui/feedback'
import { CustomToaster } from '@/components/ui/toast'

import { skyTheme } from './theme/skyTheme'

import { HeaderBar } from '~/components/HeaderBar'
import { PrepareView } from '~/components/PrepareView'
import { ShipmentDrawer } from '~/components/ShipmentDrawer'
import { useSimulation, type LogEvent } from '~/data/simulation'

const SimulationRunner = () => {
  const tick = useSimulation((s) => s.tick)
  const isPlaying = useSimulation((s) => s.isPlaying)
  const logs = useSimulation((s) => s.logs)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const lastLogIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (isPlaying) {
      intervalRef.current = setInterval(tick, 500)
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [isPlaying, tick])

  useEffect(() => {
    if (logs.length === 0) return
    const latest: LogEvent = logs[logs.length - 1]
    if (latest.id === lastLogIdRef.current) return
    lastLogIdRef.current = latest.id
    if (latest.type === 'delivery_complete') {
      toast.success(latest.message)
    }
  }, [logs])

  return null
}

// 最初に開く「出荷準備」だけを先に読む。監視ビューは地図ライブラリ
// （単体で最大の依存）を含むので、開いたときに取得する
const MonitorView = lazy(() =>
  import('~/components/MonitorView').then((m) => ({ default: m.MonitorView }))
)
const CompleteView = lazy(() =>
  import('~/components/CompleteView').then((m) => ({ default: m.CompleteView }))
)

const App = () => {
  const viewMode = useSimulation((s) => s.viewMode)

  return (
    <ThemeProvider theme={skyTheme}>
      <CssBaseline />
      {/* 右上はドライバー一覧と重なるので、中央上に出す */}
      <CustomToaster position='top-center' duration={3000} />
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100vh',
          overflow: 'hidden',
        }}>
        <SimulationRunner />

        {/* 共通ヘッダー（通常フロー） */}
        <HeaderBar />

        {/* フェーズ別コンテンツ */}
        {viewMode === 'prepare' && <PrepareView />}
        {/* ビューの取得に失敗しても、ヘッダーから別のビューへ移れるようにする */}
        <PageErrorBoundary resetKey={viewMode}>
          <Suspense fallback={<PageLoading variant='fill' />}>
            {viewMode === 'monitor' && <MonitorView />}
            {viewMode === 'complete' && <CompleteView />}
          </Suspense>
        </PageErrorBoundary>

        {/* 荷物の詳細。どのビューの一覧からでも開く */}
        <ShipmentDrawer />
      </Box>
    </ThemeProvider>
  )
}

export { App }
