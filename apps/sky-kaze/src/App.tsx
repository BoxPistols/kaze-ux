/**
 * KazeLogistics — 配送管理システム
 *
 * 3フェーズ:
 * - 準備: 荷物管理・伝票・車両点検（通常ページ）
 * - 監視: フルスクリーンマップ（フローティングUI）
 * - 結果: 配送サマリー（通常ページ）
 */
import { Box, GlobalStyles, useMediaQuery } from '@mui/material'
import CssBaseline from '@mui/material/CssBaseline'
import { lazy, Suspense, useEffect, useRef, useSyncExternalStore } from 'react'
import { toast } from 'sonner'

import { SpatialSettingsProvider } from '@/components/spatial/core/SpatialSettingsProvider'
import { ThemeProvider } from '@/components/ThemeProvider'
import { PageErrorBoundary, PageLoading } from '@/components/ui/feedback'
import { CustomToaster } from '@/components/ui/toast'

import { skyTheme } from './theme/skyTheme'

import { HEADER_HEIGHT, HeaderBar } from '~/components/HeaderBar'
import { PrepareView } from '~/components/PrepareView'
import { ShipmentDrawer } from '~/components/ShipmentDrawer'
import { startLiveProgressSync } from '~/data/liveProgress'
import { startShipmentSync } from '~/data/shipmentSync'
import { useSimulation, type LogEvent } from '~/data/simulation'
import { parseTrackingHash } from '~/utils/tracking'

/** トーストを出す位置。ヘッダーの高さ + 余白 */
const TOAST_OFFSET = { top: HEADER_HEIGHT + 8 }
/** sonner が狭い画面の配置に切り替える幅 */
const TOAST_NARROW_QUERY = '(max-width:600px)'
/**
 * 狭い画面のライブ監視でトーストを出す位置。
 * 上はドライバー一覧と対応待ちのパネルが占めるので、再生バーのすぐ上に出す。
 */
const TOAST_MONITOR_NARROW_OFFSET = { bottom: 136, left: 12 }
/**
 * sonner は狭い画面でトーストを左右対称の幅にする（右の余白を指定できない）。
 * 右下の地図の操作ボタン（幅 44px + 余白）にかからないよう、幅だけ上書きする
 */
const TOAST_MONITOR_NARROW_STYLES = {
  '[data-sonner-toaster][data-y-position=bottom] [data-sonner-toast]': {
    width: 'calc(100% - 80px)',
  },
}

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

// 受け取る人向けの追跡ページ。運行管理の画面とは別の入口なので、
// 開かれたときだけ取得する
const TrackingView = lazy(() =>
  import('~/components/TrackingView').then((m) => ({ default: m.TrackingView }))
)

const subscribeHash = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** いま開いている追跡番号。追跡ページでなければ null */
const useTrackingRoute = (): string | null =>
  useSyncExternalStore(subscribeHash, () =>
    parseTrackingHash(window.location.hash)
  )

const App = () => {
  const viewMode = useSimulation((s) => s.viewMode)
  const trackingNo = useTrackingRoute()
  const narrow = useMediaQuery(TOAST_NARROW_QUERY)
  // 車両の詳細を開いている間は下に詳細パネルが出るので、通知は上へ戻す
  const detailOpen = useSimulation((s) => s.selectedDriverId !== null)
  const toastBelow = narrow && viewMode === 'monitor' && !detailOpen

  // 追跡ページは別のタブで開く。運行管理のタブでの追加・出発・配達が
  // そちらにも伝わるよう、台帳をタブの間でそろえる
  useEffect(() => startShipmentSync(), [])
  // 走っている車の進み具合も伝える。追跡ページの車がそれに付いて動く
  useEffect(() => startLiveProgressSync(), [])

  // 追跡ページは運行管理の枠（ヘッダー・再生・詳細）を持たない
  if (trackingNo !== null)
    return (
      <ThemeProvider theme={skyTheme}>
        <SpatialSettingsProvider>
          <CssBaseline />
          <PageErrorBoundary resetKey={trackingNo}>
            <Suspense fallback={<PageLoading variant='fill' />}>
              <TrackingView trackingNo={trackingNo} />
            </Suspense>
          </PageErrorBoundary>
        </SpatialSettingsProvider>
      </ThemeProvider>
    )

  return (
    <ThemeProvider theme={skyTheme}>
      {/* 空間表示の設定（動き・立体の品質）と canvas の枠。ヘッダーの表示設定が書き込む */}
      <SpatialSettingsProvider>
        <CssBaseline />
        {/* 右上はドライバー一覧と重なるので、中央上に出す */}
        {/* ヘッダー（56px）の下に出す。上端に出すと、表示中はタブを覆って
          画面を切り替えられない */}
        {toastBelow && <GlobalStyles styles={TOAST_MONITOR_NARROW_STYLES} />}
        <CustomToaster
          position={toastBelow ? 'bottom-center' : 'top-center'}
          duration={3000}
          offset={TOAST_OFFSET}
          mobileOffset={toastBelow ? TOAST_MONITOR_NARROW_OFFSET : TOAST_OFFSET}
        />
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
      </SpatialSettingsProvider>
    </ThemeProvider>
  )
}

export { App }
