import { Box } from '@mui/material'
import { useMemo, useState } from 'react'

import type { MapColumnItem } from '@/components/map'
import { Map3D } from '@/components/Map3D'
import { PageHeader } from '@/components/ui/text'

import { offices, officesCenter, totalEmployees } from '~/data/offices'

/** 3 拠点（東京〜福岡）がひと目で収まる寄り */
const OFFICES_ZOOM = 5.4

/**
 * 拠点の地図。
 *
 * 在籍人数を柱の高さで示す（立体を選んだときだけ立ち上がる。既定は真上）。
 * 人数は名札と、地図の下の一覧（SceneObjectList）に必ず数字で出る。
 * 一覧と地図の選択は Map3D の中で同期する。
 * 「Office Locations」は画面の見出しの 1 か所だけに置き、地図と一覧には
 * 短い名前（Offices）を渡す（一覧の caption は「Offices: list」になる）
 */
export const MapPage = () => {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const center = officesCenter()

  // 色は渡さない（拠点に色の意味は無い。Map3D が data の色 1 色で描く）
  const columns = useMemo<MapColumnItem[]>(
    () =>
      offices.map((office) => ({
        id: office.id,
        label: office.name,
        description: office.address,
        value: office.employees,
        unit: ' employees',
        position: [office.lng, office.lat],
      })),
    []
  )

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: 'calc(100vh - 64px)',
        p: 3,
        boxSizing: 'border-box',
      }}>
      <PageHeader
        title='Office Locations'
        subtitle={`${totalEmployees()} employees across ${offices.length} offices`}
      />
      <Box sx={{ flex: 1, minHeight: 0 }}>
        <Map3D
          latitude={center.lat}
          longitude={center.lng}
          zoom={OFFICES_ZOOM}
          columns={columns}
          viewId='saas-map'
          embedded={false}
          label='Offices'
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </Box>
    </Box>
  )
}
