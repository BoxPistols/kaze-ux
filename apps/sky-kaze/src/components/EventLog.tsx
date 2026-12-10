/**
 * イベントログパネル — 左下フローティング
 * 配送完了・インシデント発生/解決・ジョブ割当・出発のタイムライン
 */
import { Box, Typography, useMediaQuery } from '@mui/material'

import { useSimulation } from '~/data/simulation'
import { formatShortTime } from '~/utils/format'
import { floatingPanelSx, MONITOR_LAYER } from '~/utils/panelStyles'
import { LOG_TYPE_META, TONE_SX } from '~/utils/statusMeta'

const MAX_VISIBLE = 15

export const EventLog = () => {
  const isMobile = useMediaQuery('(max-width:768px)')
  const logs = useSimulation((s) => s.logs)
  const showLog = useSimulation((s) => s.showLog)

  if (!showLog) return null

  const recentLogs = [...logs].reverse().slice(0, MAX_VISIBLE)

  return (
    <Box
      component='section'
      aria-label='イベントログ'
      sx={{
        position: 'absolute',
        // 狭い幅ではコントロールバーが 2 段になる
        bottom: isMobile ? 124 : 84,
        left: 12,
        zIndex: MONITOR_LAYER.log,
        width: isMobile ? 'calc(100% - 24px)' : 340,
        maxHeight: isMobile ? '40%' : 300,
        ...floatingPanelSx,
        display: 'flex',
        flexDirection: 'column',
      }}>
      <Box
        sx={{
          px: 4,
          py: 3,
          borderBottom: 1,
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
        }}>
        <Typography component='h2' sx={{ fontWeight: 700, fontSize: 14 }}>
          イベントログ
        </Typography>
        <Typography
          sx={{
            fontSize: 12,
            color: 'text.secondary',
            fontVariantNumeric: 'tabular-nums',
          }}>
          新しい順・{logs.length}件
        </Typography>
      </Box>
      {recentLogs.length === 0 ? (
        <Typography
          sx={{ px: 4, py: 4, fontSize: 13, color: 'text.secondary' }}>
          まだイベントはありません。再生すると記録されます
        </Typography>
      ) : (
        <Box
          component='ol'
          sx={{ listStyle: 'none', m: 0, px: 0, py: 1, overflow: 'auto' }}>
          {recentLogs.map((log) => {
            const meta = LOG_TYPE_META[log.type]
            return (
              <Box
                component='li'
                key={log.id}
                sx={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 2,
                  px: 4,
                  py: 1.5,
                }}>
                <Typography
                  sx={{
                    fontSize: 12,
                    color: 'text.secondary',
                    flexShrink: 0,
                    width: 40,
                    lineHeight: '20px',
                    fontVariantNumeric: 'tabular-nums',
                  }}>
                  {formatShortTime(log.timestamp)}
                </Typography>
                <Box
                  role='img'
                  aria-label={meta.label}
                  sx={{
                    ...TONE_SX[meta.tone],
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    '& .MuiSvgIcon-root': { fontSize: 14 },
                  }}>
                  {meta.icon}
                </Box>
                <Typography sx={{ fontSize: 13, lineHeight: '20px' }}>
                  {log.message}
                </Typography>
              </Box>
            )
          })}
        </Box>
      )}
    </Box>
  )
}
