import { Box } from '@mui/material'

import { DriverPanel } from './DriverPanel'
import { EventLog } from './EventLog'
import { IncidentPanel } from './IncidentPanel'
import { LiveMap } from './LiveMap'
import { TimelineBar } from './TimelineBar'
import { WelcomeOverlay } from './WelcomeOverlay'

/**
 * 監視フェーズ: フルスクリーンマップ + フローティングUI
 *
 * App から分けて 1 ファイルにしているのは、地図ライブラリを含む
 * このビューだけを遅延読み込みの単位にするため
 */
export const MonitorView = () => (
  <Box sx={{ position: 'relative', flex: 1 }}>
    <LiveMap />
    <DriverPanel />
    <IncidentPanel />
    <EventLog />
    <TimelineBar />
    <WelcomeOverlay />
  </Box>
)
