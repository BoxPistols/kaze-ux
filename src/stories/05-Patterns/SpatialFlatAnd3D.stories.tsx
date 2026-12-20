import { Box, Stack, Typography } from '@mui/material'
import { useState } from 'react'

import { Columns3D, type ColumnsCellRef } from '@/components/spatial/columns'
import {
  ContainerView3D,
  type ContainerItem,
} from '@/components/spatial/container'
import { JourneyScene } from '@/components/spatial/journey'
import {
  spatialBreakpoint,
  spatialCamera,
  spatialMotion,
} from '@/themes/spatialTokens'

import {
  Code,
  DemoFrame,
  DocPage,
  DocSection,
  DoDont,
  SimpleTable,
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * 平面と立体の組み合わせ方。情報の立体（data）は既定が平面で、立体は
 * 使う人が選ぶ。3 つの符号化（compare / shape / progress）の実例を並べる。
 */
const meta: Meta = {
  title: 'Patterns/Flat and 3D',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          '情報の立体（data）の既定は平面。立体は使う人が選び、どの表示でも要約と DOM の一覧を出す。',
      },
    },
  },
}

export default meta

// ---------------------------------------------------------------------------
// 見本のデータ

const MEMBERS = ['佐藤', '鈴木', '高橋', '田中']
const WEEKS = ['1週', '2週', '3週', '4週', '5週']
const LOAD: (number | null)[][] = [
  [4, 6, 9, 12, 7],
  [2, 3, 0, 5, 8],
  [7, null, 6, 4, 2],
  [10, 14, 11, 9, 6],
]

const BAY = { width: 310, depth: 170, height: 180 }

const ITEMS: ContainerItem[] = [
  {
    id: 'p1',
    label: 'パレット 1',
    size: { width: 110, depth: 80, height: 60 },
    position: { x: 0, y: 0, z: 0 },
    weightKg: 180,
  },
  {
    id: 'p2',
    label: 'パレット 2',
    size: { width: 110, depth: 80, height: 60 },
    position: { x: 120, y: 0, z: 0 },
    weightKg: 160,
  },
  {
    id: 'c1',
    label: 'ケース A',
    size: { width: 60, depth: 40, height: 40 },
    position: { x: 0, y: 60, z: 0 },
    weightKg: 18,
  },
  {
    id: 'c2',
    label: 'ケース B',
    size: { width: 60, depth: 40, height: 40 },
    position: { x: 240, y: 0, z: 120 },
    weightKg: 22,
  },
]

const ENCODING_ROWS: readonly (readonly [string, string, string, string])[] = [
  [
    'compare（行列の量を比べる）',
    'Columns3D',
    'ヒートマップ（各セルに数値）',
    `使う人が「立体」を選ぶ。正射影で ${spatialCamera.preset.iso.pitch}° の斜めへ`,
  ],
  [
    'shape（形と配置）',
    'ContainerView3D',
    '2 面図（上から・横から）',
    '使う人が「立体」を選ぶ。正射影で正面・側面も選べる',
  ],
  [
    'progress（進み具合・道のり）',
    'JourneyScene',
    'SVG の道のり（CSS の遠近）',
    'allowWebGL のときだけ。tier が medium 以上・画面内・idle で自動',
  ],
  [
    'geo（地図の上の量）',
    'Map3D',
    '真上の地図',
    `使う人が「立体」を選ぶ。pitch ${spatialCamera.preset.tilted.pitch}° に傾けて柱を立てる`,
  ],
]

const USAGE = `<Columns3D
  title='担当者別の未完了タスク'   // 見出し・表の caption・操作領域の名前
  rows={members}
  columns={weeks}
  values={load}                     // (number | null)[][]。0・null・負の値もそのまま
  unit='件'
  viewId='team-load'                // 選んだ表示を 'kaze:view-mode:team-load' に保存
  selectedCell={cell}
  onSelectCell={setCell}
/>`

const ColumnsExample = () => {
  const [cell, setCell] = useState<ColumnsCellRef | null>(null)
  return (
    <DemoFrame
      caption={
        <>
          選んだセル:{' '}
          {cell ? `${MEMBERS[cell.row]} × ${WEEKS[cell.column]}` : 'なし'}。
          平面・立体・表のどれで選んでも同じ状態になる。
        </>
      }>
      <Columns3D
        title='担当者別の未完了タスク'
        rows={MEMBERS}
        columns={WEEKS}
        values={LOAD}
        unit='件'
        viewId='pattern-flat-and-3d-columns'
        reference={12}
        selectedCell={cell}
        onSelectCell={setCell}
        height={320}
        titleComponent='h3'
      />
    </DemoFrame>
  )
}

const SpatialFlatAnd3DPage = () => (
  <DocPage
    eyebrow='Patterns'
    title='平面と立体'
    lead={
      <>
        情報の立体（data）は、既定が平面。真上は位置と距離が歪まず、酔いもない。
        高さや形を比べたいときだけ、使う人が「立体」を選ぶ。考え方は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.design}>Spatial Design</StoryLink>
        、切り替えたときの動きは{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.motionAndDepth}>
          Motion and Depth
        </StoryLink>{' '}
        にある。
      </>
    }>
    <DocSection
      title='決まりごと'
      lead='どの部品も同じ SceneFrame で包むので、次の振る舞いは部品をまたいで揃う。'>
      <Stack component='ul' spacing={0.75} sx={{ m: 0, pl: 2.5 }}>
        <Typography component='li' variant='body2'>
          既定は平面。切り替え（平面・立体・表）は見出しの横に置き、選んだ表示は
          viewId ごとに保存する。
        </Typography>
        <Typography component='li' variant='body2'>
          要約と DOM
          の一覧は、どの表示でも出す。立体でしか分からない情報を作らない。
        </Typography>
        <Typography component='li' variant='body2'>
          幅 {spatialBreakpoint.flatBelowPx}px
          未満の画面では、立体を選んでいても平面で描く。
        </Typography>
        <Typography component='li' variant='body2'>
          平面から立体へは「傾ける（{spatialMotion.tilt}ms）→ 立てる（
          {spatialMotion.rise}ms）」の順で、戻りは逆順で速く（
          {spatialMotion.exitRatio}{' '}
          倍）。動きを減らす設定では結果へ直接切り替える。
        </Typography>
        <Typography component='li' variant='body2'>
          WebGL が使えない・tier が off
          のときは、立体の切り替えに理由を添えて押せなくする。
        </Typography>
      </Stack>
      <Box sx={{ mt: 3 }}>
        <SimpleTable
          caption='符号化ごとの部品と既定の表示'
          headers={['符号化', '部品', '既定（平面）', '立体になるとき']}
          rows={ENCODING_ROWS}
        />
      </Box>
    </DocSection>

    <DocSection
      title='compare: 行列の量'
      lead='担当者 × 週の負荷のように、2 つの軸の交点の量を比べる。平面はヒートマップで、色の段は立体と同じ。0 は台座、値なしは破線の枠、基準（ここでは 12 件）以上は ▲ で示す。'>
      <ColumnsExample />
      <Box
        component='pre'
        tabIndex={0}
        sx={{
          mt: 2,
          mb: 0,
          p: 2,
          overflowX: 'auto',
          border: 1,
          borderColor: 'divider',
          borderRadius: 2,
          bgcolor: 'action.hover',
          fontFamily: 'var(--kaze-font-mono)',
          fontSize: '0.86rem',
          lineHeight: 1.6,
        }}>
        {USAGE}
      </Box>
    </DocSection>

    <DocSection
      title='shape: 形と配置'
      lead='荷台の積み付けのように、形と置き場所そのものが情報のもの。平面は上と横からの 2 面図で、重なり・はみ出しは色に加えて斜線の向きで示す。'>
      <DemoFrame>
        <ContainerView3D
          title='2t 車の積み付け'
          bay={BAY}
          items={ITEMS}
          viewId='pattern-flat-and-3d-container'
          height={300}
          titleComponent='h3'
          estimateNote='重さは申告値。実際の重心は積み込み時に確かめる'
        />
      </DemoFrame>
    </DocSection>

    <DocSection
      title='progress: 道のり'
      lead='進み具合は切り替えを出さない。既定は SVG と CSS の遠近で描き、allowWebGL を渡したときだけ、条件がそろえば立体にする。'>
      <DemoFrame caption='allowWebGL なし（SVG のまま）。走った区間は実線、残りは破線。'>
        <JourneyScene
          progress={0.62}
          stage='moving'
          originLabel='川崎倉庫'
          destinationLabel='横浜営業所'
          carrier='truck'
          size='compact'
          ariaLabel='川崎倉庫から横浜営業所へ。道のりの 62% を走行中'
        />
      </DemoFrame>
    </DocSection>

    <DocSection title='Do / Don’t'>
      <DoDont
        doContent={
          <>
            既定は平面にし、立体は <Code>SceneFrame</Code>{' '}
            の切り替えで選ばせる。 高さには必ず数値を添える。
          </>
        }
        dontContent={
          <>
            data の既定を立体にする。立体の中だけで読める値を作る（DOM
            の一覧・要約を 持たない）。
          </>
        }
      />
    </DocSection>

    <SpatialSeeAlso current='flatAnd3D' />
  </DocPage>
)

export const Overview: StoryObj = {
  name: 'Overview',
  render: () => <SpatialFlatAnd3DPage />,
}
