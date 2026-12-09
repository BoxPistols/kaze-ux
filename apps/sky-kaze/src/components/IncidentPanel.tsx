/**
 * インシデントアラート + 解決パネル
 */
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import { Box, Typography, alpha, useMediaQuery } from '@mui/material'
import { useEffect, useRef } from 'react'

import { kazeDuration, kazeEasing, motionOf } from '@/themes/motion'

import { DRIVERS } from '~/data/logistics'
import {
  useSimulation,
  INCIDENT_LABELS,
  INCIDENT_COLORS,
  INCIDENT_RESOLUTIONS,
} from '~/data/simulation'
import { formatShortTime } from '~/utils/format'
import {
  INCIDENT_SEVERITY,
  SEVERITY_LABEL,
  incidentAgeSeconds,
  rankIncidents,
} from '~/utils/incidentPriority'

const DIALOG_TITLE_ID = 'incident-dialog-title'

/** div を button にしたときにブラウザ既定の見た目を消す */
const BUTTON_RESET_SX = {
  appearance: 'none',
  font: 'inherit',
  color: 'inherit',
  textAlign: 'left',
  bgcolor: 'transparent',
  width: '100%',
} as const

export const IncidentPanel = () => {
  const isMobile = useMediaQuery('(max-width:768px)')
  const incidents = useSimulation((s) => s.incidents)
  const activeIncidentId = useSimulation((s) => s.activeIncidentId)
  const selectIncident = useSimulation((s) => s.selectIncident)
  const resolveIncident = useSimulation((s) => s.resolveIncident)

  const elapsedSeconds = useSimulation((s) => s.elapsedSeconds)

  // 重大度 → 放置時間の順。発生順のままだと止まった車両が埋もれる
  const unresolvedIncidents = rankIncidents(incidents)
  const activeIncident = incidents.find((i) => i.id === activeIncidentId)
  const isDialogOpen = Boolean(activeIncident && !activeIncident.resolved)

  const dialogRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  /** ダイアログを開いた元のバッジ。閉じたときにフォーカスを戻す先 */
  const openerIdRef = useRef<string | null>(null)

  // ダイアログを閉じたら、開いた元のバッジへフォーカスを戻す。
  // 解決してバッジが消えた場合は、先頭（最優先）のバッジへ移す
  useEffect(() => {
    if (isDialogOpen || openerIdRef.current === null) return
    const list = listRef.current
    const target =
      list?.querySelector<HTMLElement>(
        `[data-incident-id="${openerIdRef.current}"]`
      ) ?? list?.querySelector<HTMLElement>('[data-incident-id]')
    target?.focus()
    openerIdRef.current = null
  }, [isDialogOpen])

  // 解決パネルは Esc で閉じられる（背景クリックと同じ「後で対応する」）
  useEffect(() => {
    if (!isDialogOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        selectIncident(null)
        return
      }
      if (e.key !== 'Tab') return
      // aria-modal は読み上げ対象を絞るだけなので、Tab の行き先は自分で閉じ込める
      const buttons = dialogRef.current?.querySelectorAll('button')
      if (!buttons || buttons.length === 0) return
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      const active = document.activeElement
      const isInside = dialogRef.current?.contains(active) ?? false
      if (e.shiftKey && (active === first || !isInside)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !isInside)) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDialogOpen, selectIncident])

  if (unresolvedIncidents.length === 0 && !activeIncident) return null

  // 解決パネル表示中
  if (activeIncident && !activeIncident.resolved) {
    const driver = DRIVERS.find((d) => d.id === activeIncident.driverId)
    const color = INCIDENT_COLORS[activeIncident.type]
    const resolutions = INCIDENT_RESOLUTIONS[activeIncident.type]

    return (
      <>
        {/* 背景オーバーレイ — クリックで「後で対応する」 */}
        <Box
          aria-hidden='true'
          onClick={() => selectIncident(null)}
          sx={{
            position: 'absolute',
            inset: 0,
            zIndex: 29,
            bgcolor: 'rgba(0, 0, 0, 0.4)',
            cursor: 'pointer',
          }}
        />
        <Box
          ref={dialogRef}
          role='dialog'
          aria-modal='true'
          aria-labelledby={DIALOG_TITLE_ID}
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 30,
            width: isMobile ? 'calc(100% - 24px)' : 380,
            borderRadius: 2,
            backdropFilter: 'blur(20px)',
            bgcolor: (theme) =>
              theme.palette.mode === 'dark'
                ? 'rgba(15, 23, 42, 0.95)'
                : 'rgba(255,255,255,0.97)',
            border: '2px solid',
            borderColor: color,
            boxShadow: `0 8px 40px ${alpha(color, 0.3)}`,
            overflow: 'hidden',
          }}>
          {/* ヘッダー */}
          <Box
            sx={{
              px: 2.5,
              py: 1.5,
              bgcolor: alpha(color, 0.1),
              borderBottom: '1px solid',
              borderColor: alpha(color, 0.2),
              display: 'flex',
              alignItems: 'center',
              gap: 1,
            }}>
            <ErrorOutlineIcon sx={{ color, fontSize: 22 }} aria-hidden='true' />
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: '16px', color }}>
                {INCIDENT_LABELS[activeIncident.type]}
              </Typography>
              <Typography sx={{ fontSize: '13px', color: 'text.secondary' }}>
                {driver?.name} — {driver?.vehicle}
              </Typography>
            </Box>
          </Box>

          {/* 詳細 */}
          <Box sx={{ px: 2.5, py: 2 }}>
            <Typography
              id={DIALOG_TITLE_ID}
              component='h2'
              sx={{ fontWeight: 700, fontSize: '16px', mb: 0.5 }}>
              {activeIncident.title}
            </Typography>
            <Typography
              sx={{
                fontSize: '15px',
                color: 'text.secondary',
                lineHeight: 1.6,
                mb: 2,
              }}>
              {activeIncident.description}
            </Typography>

            {/* 対応選択肢 */}
            <Typography
              sx={{
                fontSize: '13px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'text.secondary',
                mb: 1,
              }}>
              対応を選択
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
              {resolutions.map((r, index) => (
                <Box
                  key={r}
                  component='button'
                  type='button'
                  // 開いた直後にキーボードで選べるよう、先頭の選択肢へフォーカスを移す
                  autoFocus={index === 0}
                  onClick={() => resolveIncident(activeIncident.id, r)}
                  sx={{
                    ...BUTTON_RESET_SX,
                    px: 2,
                    py: 1.25,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: 'divider',
                    cursor: 'pointer',
                    transition: motionOf(
                      ['border-color', 'background-color'],
                      'micro'
                    ),
                    '&:hover': {
                      borderColor: color,
                      bgcolor: alpha(color, 0.05),
                    },
                  }}>
                  <Typography sx={{ fontSize: '15px', fontWeight: 400 }}>
                    {r}
                  </Typography>
                </Box>
              ))}
            </Box>

            {/* キャンセル */}
            <Box
              component='button'
              type='button'
              onClick={() => selectIncident(null)}
              sx={{
                ...BUTTON_RESET_SX,
                border: 'none',
                fontSize: '13px',
                color: 'text.secondary',
                textAlign: 'center',
                mt: 1.5,
                py: 0.5,
                cursor: 'pointer',
                '&:hover': { color: 'text.primary' },
              }}>
              後で対応する
            </Box>
          </Box>
        </Box>
      </>
    )
  }

  // アラートバッジリスト（左上）
  return (
    <Box
      ref={listRef}
      sx={{
        position: 'absolute',
        top: 72,
        left: 12,
        zIndex: 15,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.75,
        maxWidth: isMobile ? 220 : 320,
      }}>
      {/* 件数は読み上げ対象。個々の経過時間は毎秒変わるので live にしない */}
      <Typography
        role='status'
        aria-live='polite'
        sx={{
          alignSelf: 'flex-start',
          px: 1,
          py: 0.25,
          borderRadius: 1,
          fontSize: '12px',
          fontWeight: 700,
          color: 'error.contrastText',
          bgcolor: 'error.main',
        }}>
        要対応 {unresolvedIncidents.length}件
      </Typography>
      {unresolvedIncidents.map((incident) => {
        const color = INCIDENT_COLORS[incident.type]
        const driver = DRIVERS.find((d) => d.id === incident.driverId)
        const severity = INCIDENT_SEVERITY[incident.type]
        return (
          <Box
            key={incident.id}
            component='button'
            type='button'
            data-incident-id={incident.id}
            onClick={() => {
              openerIdRef.current = incident.id
              selectIncident(incident.id)
            }}
            sx={{
              ...BUTTON_RESET_SX,
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: 1.5,
              py: 1,
              borderRadius: 1.5,
              backdropFilter: 'blur(14px)',
              bgcolor: (theme) =>
                theme.palette.mode === 'dark'
                  ? alpha('#15141e', 0.9)
                  : 'rgba(255,255,255,0.92)',
              border: '1px solid',
              borderColor: alpha(color, 0.4),
              boxShadow: `0 2px 12px ${alpha(color, 0.2)}`,
              cursor: 'pointer',
              transition: motionOf(['border-color', 'box-shadow'], 'micro'),
              '&:hover': {
                borderColor: color,
                boxShadow: `0 2px 16px ${alpha(color, 0.35)}`,
              },
              animation: `slideIn ${kazeDuration.macro}ms ${kazeEasing.enter}`,
              '@keyframes slideIn': {
                from: { opacity: 0, transform: 'translateX(-16px)' },
                to: { opacity: 1, transform: 'translateX(0)' },
              },
            }}>
            <Box
              aria-hidden='true'
              sx={{
                flexShrink: 0,
                width: 8,
                height: 8,
                borderRadius: '50%',
                bgcolor: color,
                // 動かすのは緊急だけ。全部が点滅すると優先度が読めなくなる
                animation:
                  severity === 'critical' ? 'pulse-dot 1.5s infinite' : 'none',
              }}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: '13px', fontWeight: 700, color }}>
                {SEVERITY_LABEL[severity]}・{INCIDENT_LABELS[incident.type]}
              </Typography>
              <Typography sx={{ fontSize: '13px', color: 'text.secondary' }}>
                {driver?.name} — {incident.title}
              </Typography>
              <Typography
                sx={{
                  fontSize: '12px',
                  color: 'text.secondary',
                  fontVariantNumeric: 'tabular-nums',
                }}>
                発生から{' '}
                {formatShortTime(incidentAgeSeconds(incident, elapsedSeconds))}
              </Typography>
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}
