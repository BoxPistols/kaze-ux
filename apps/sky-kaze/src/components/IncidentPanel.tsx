/**
 * インシデントアラート + 解決パネル
 */
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { Box, Typography, useMediaQuery } from '@mui/material'
import { useEffect, useRef } from 'react'

import { ICON_SIZE } from '@/components/ui/icon'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { elevation } from '@/themes/elevation'
import { kazeDuration, kazeEasing, motionOf } from '@/themes/motion'

import { StatusBadge } from './StatusBadge'

import { DRIVERS } from '~/data/logistics'
import {
  useSimulation,
  INCIDENT_LABELS,
  INCIDENT_RESOLUTIONS,
} from '~/data/simulation'
import { formatShortTime } from '~/utils/format'
import { INCIDENT_ICON } from '~/utils/iconMeta'
import {
  INCIDENT_SEVERITY,
  incidentAgeSeconds,
  rankIncidents,
} from '~/utils/incidentPriority'
import { floatingPanelSx, MONITOR_LAYER } from '~/utils/panelStyles'
import { INCIDENT_IMPACT, SEVERITY_META } from '~/utils/statusMeta'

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
  // 動きを減らす設定（OS とアプリ内の表示設定）では、行を滑り込ませない
  const reducedMotion = useReducedMotion()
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
    const resolutions = INCIDENT_RESOLUTIONS[activeIncident.type]
    const severity = INCIDENT_SEVERITY[activeIncident.type]

    return (
      <>
        {/* 背景オーバーレイ — クリックで「後で対応する」 */}
        <Box
          aria-hidden='true'
          onClick={() => selectIncident(null)}
          sx={{
            position: 'absolute',
            inset: 0,
            zIndex: MONITOR_LAYER.incidentBackdrop,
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
            zIndex: MONITOR_LAYER.incident,
            width: isMobile ? 'calc(100% - 24px)' : 420,
            maxHeight: 'calc(100% - 24px)',
            overflowY: 'auto',
            borderRadius: 3,
            bgcolor: 'background.paper',
            border: 1,
            borderColor: 'divider',
            boxShadow: (theme) => theme.shadows[elevation.overlay],
          }}>
          <Box sx={{ px: 5, pt: 5, pb: 4 }}>
            {/* 重大度・誰が・どれだけ経ったか */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 2,
                mb: 3,
              }}>
              <StatusBadge {...SEVERITY_META[severity]} />
              <Typography
                sx={{
                  fontSize: 13,
                  color: 'text.secondary',
                  fontVariantNumeric: 'tabular-nums',
                }}>
                {INCIDENT_LABELS[activeIncident.type]}・発生から{' '}
                {formatShortTime(
                  incidentAgeSeconds(activeIncident, elapsedSeconds)
                )}
              </Typography>
            </Box>
            <Typography
              id={DIALOG_TITLE_ID}
              component='h2'
              sx={{ fontWeight: 700, fontSize: 18, lineHeight: 1.4, mb: 1 }}>
              {activeIncident.title}
            </Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 3 }}>
              {driver?.name}・{driver?.vehicle}・{driver?.phone}
            </Typography>
            <Typography sx={{ fontSize: 14, lineHeight: 1.7, mb: 2 }}>
              {activeIncident.description}
            </Typography>
            <Typography
              sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.6 }}>
              {INCIDENT_IMPACT[activeIncident.type]}
            </Typography>
          </Box>

          {/* 対応選択肢 */}
          <Box
            sx={{ px: 5, pt: 4, pb: 3, borderTop: 1, borderColor: 'divider' }}>
            <Typography
              sx={{
                fontSize: 12,
                fontWeight: 700,
                color: 'text.secondary',
                mb: 2,
              }}>
              対応を選ぶ
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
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
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                    px: 4,
                    py: 3,
                    minHeight: 44,
                    borderRadius: 2,
                    border: 1,
                    borderColor: 'divider',
                    cursor: 'pointer',
                    transition: motionOf(
                      ['border-color', 'background-color'],
                      'micro'
                    ),
                    '&:hover': {
                      borderColor: 'text.secondary',
                      bgcolor: 'action.hover',
                    },
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                      outlineOffset: 2,
                    },
                  }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                    {r}
                  </Typography>
                  <ChevronRightIcon
                    aria-hidden='true'
                    sx={{ fontSize: 18, color: 'text.secondary' }}
                  />
                </Box>
              ))}
            </Box>

            <Box
              component='button'
              type='button'
              onClick={() => selectIncident(null)}
              sx={{
                ...BUTTON_RESET_SX,
                border: 'none',
                fontSize: 13,
                color: 'text.secondary',
                textAlign: 'center',
                mt: 2,
                py: 2,
                minHeight: 40,
                borderRadius: 2,
                cursor: 'pointer',
                '&:hover': { color: 'text.primary', bgcolor: 'action.hover' },
              }}>
              後で対応する
            </Box>
          </Box>
        </Box>
      </>
    )
  }

  // 要対応リスト（左上）。重大度順に、誰が・何を・どれだけ経ったかを出す
  return (
    <Box
      ref={listRef}
      component='section'
      aria-label='要対応のインシデント'
      sx={{
        position: 'absolute',
        top: 12,
        left: 12,
        zIndex: MONITOR_LAYER.panel,
        width: isMobile ? 'calc(100% - 24px)' : 320,
        maxHeight: isMobile ? '40%' : 'calc(100% - 100px)',
        display: 'flex',
        flexDirection: 'column',
        ...floatingPanelSx,
      }}>
      {/* 件数は読み上げ対象。個々の経過時間は毎秒変わるので live にしない */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          px: 4,
          py: 3,
          borderBottom: 1,
          borderColor: 'divider',
        }}>
        <Box
          aria-hidden='true'
          sx={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            bgcolor: 'error.main',
            flexShrink: 0,
          }}
        />
        <Typography
          role='status'
          aria-live='polite'
          component='h2'
          sx={{ fontSize: 14, fontWeight: 700 }}>
          要対応 {unresolvedIncidents.length}件
        </Typography>
        <Typography sx={{ ml: 'auto', fontSize: 12, color: 'text.secondary' }}>
          重大度順
        </Typography>
      </Box>
      <Box sx={{ overflow: 'auto' }}>
        {unresolvedIncidents.map((incident) => {
          const driver = DRIVERS.find((d) => d.id === incident.driverId)
          const severity = INCIDENT_SEVERITY[incident.type]
          const TypeIcon = INCIDENT_ICON[incident.type]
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
                gap: 2,
                px: 4,
                py: 3,
                border: 0,
                borderBottom: 1,
                borderColor: 'divider',
                cursor: 'pointer',
                transition: motionOf(['background-color'], 'micro'),
                '&:last-of-type': { borderBottom: 0 },
                '&:hover': { bgcolor: 'action.hover' },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.main',
                  outlineOffset: -2,
                },
                animation: reducedMotion
                  ? 'none'
                  : `slideIn ${kazeDuration.macro}ms ${kazeEasing.enter}`,
                '@keyframes slideIn': {
                  from: { opacity: 0, transform: 'translateX(-16px)' },
                  to: { opacity: 1, transform: 'translateX(0)' },
                },
              }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    mb: 1,
                  }}>
                  <StatusBadge {...SEVERITY_META[severity]} />
                  <TypeIcon
                    aria-hidden='true'
                    sx={{ fontSize: ICON_SIZE.inline, flexShrink: 0 }}
                  />
                  <Typography sx={{ fontSize: 14, fontWeight: 700 }} noWrap>
                    {INCIDENT_LABELS[incident.type]}
                  </Typography>
                </Box>
                <Typography
                  sx={{ fontSize: 13, color: 'text.secondary' }}
                  noWrap>
                  {driver?.name}・{driver?.vehicle}
                </Typography>
                <Typography
                  sx={{
                    fontSize: 12,
                    color: 'text.secondary',
                    fontVariantNumeric: 'tabular-nums',
                  }}>
                  発生から{' '}
                  {formatShortTime(
                    incidentAgeSeconds(incident, elapsedSeconds)
                  )}
                </Typography>
              </Box>
              <Typography
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  fontSize: 13,
                  fontWeight: 700,
                  flexShrink: 0,
                }}>
                対応する
                <ChevronRightIcon aria-hidden='true' sx={{ fontSize: 18 }} />
              </Typography>
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
