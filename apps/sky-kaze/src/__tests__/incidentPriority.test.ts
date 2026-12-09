import { describe, expect, it } from 'vitest'

import { incidentAgeSeconds, rankIncidents } from '../utils/incidentPriority'

import type { Incident, IncidentType } from '../data/simulation'

const incident = (
  id: string,
  type: IncidentType,
  occurredAt: number,
  resolved = false
): Incident => ({
  id,
  driverId: 'd-1',
  type,
  title: id,
  description: '',
  occurredAt,
  resolved,
  resolution: null,
})

describe('rankIncidents', () => {
  it('重大度の高いものを先に並べる', () => {
    const ranked = rankIncidents([
      incident('jam', 'traffic_jam', 10),
      incident('absent', 'customer_absent', 20),
      incident('breakdown', 'breakdown', 30),
    ])
    expect(ranked.map((i) => i.id)).toEqual(['breakdown', 'absent', 'jam'])
  })

  it('同じ重大度なら古いものを先にする', () => {
    const ranked = rankIncidents([
      incident('new', 'weather', 50),
      incident('old', 'traffic_jam', 5),
    ])
    expect(ranked.map((i) => i.id)).toEqual(['old', 'new'])
  })

  it('解決済みは含めず、元の配列を並べ替えない', () => {
    const source = [
      incident('jam', 'traffic_jam', 10),
      incident('done', 'breakdown', 1, true),
      incident('accident', 'accident_ahead', 20),
    ]
    const ranked = rankIncidents(source)
    expect(ranked.map((i) => i.id)).toEqual(['accident', 'jam'])
    expect(source.map((i) => i.id)).toEqual(['jam', 'done', 'accident'])
  })
})

describe('incidentAgeSeconds', () => {
  it('発生からの経過を返し、負にはしない', () => {
    expect(incidentAgeSeconds(incident('a', 'weather', 30), 90)).toBe(60)
    expect(incidentAgeSeconds(incident('a', 'weather', 30), 10)).toBe(0)
  })
})
