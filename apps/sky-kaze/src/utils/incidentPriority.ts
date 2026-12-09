/**
 * インシデントの優先度付け
 *
 * 監視画面は「いま誰が対応すべきか」を上から順に読めることが目的。
 * 発生順のままだと、止まっている車両が渋滞の下に埋もれる
 */
import type { Incident, IncidentType } from '~/data/simulation'

export type IncidentSeverity = 'critical' | 'high' | 'medium'

/** 車両が動けない・安全に関わるものを最優先にする */
export const INCIDENT_SEVERITY: Record<IncidentType, IncidentSeverity> = {
  breakdown: 'critical',
  accident_ahead: 'critical',
  customer_absent: 'high',
  traffic_jam: 'medium',
  weather: 'medium',
}

export const SEVERITY_LABEL: Record<IncidentSeverity, string> = {
  critical: '緊急',
  high: '高',
  medium: '中',
}

const SEVERITY_ORDER: Record<IncidentSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
}

/**
 * 未解決のインシデントを対応順に並べる。
 * 重大度が同じなら、長く放置されているものを先にする
 */
export const rankIncidents = (incidents: Incident[]): Incident[] =>
  incidents
    .filter((incident) => !incident.resolved)
    .sort(
      (a, b) =>
        SEVERITY_ORDER[INCIDENT_SEVERITY[a.type]] -
          SEVERITY_ORDER[INCIDENT_SEVERITY[b.type]] ||
        a.occurredAt - b.occurredAt
    )

/** 発生からの経過秒。時刻が巻き戻っても負にしない */
export const incidentAgeSeconds = (
  incident: Incident,
  elapsedSeconds: number
): number => Math.max(0, elapsedSeconds - incident.occurredAt)
