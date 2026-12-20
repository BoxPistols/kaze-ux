import { Box, Stack, Typography } from '@mui/material'
import { useState } from 'react'

import {
  ANNOUNCE_DELAY_MS,
  SceneObjectList,
  SpatialPreferences,
} from '@/components/spatial/core'
import {
  spatialDecor,
  spatialEmphasis,
  spatialHit,
  spatialKeymap,
  spatialLabel,
} from '@/themes/spatialTokens'
import type { SpatialItem } from '@/types/spatial'

import {
  Code,
  DemoFrame,
  DocPage,
  DocSection,
  SimpleTable,
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * 3D のアクセシビリティ。立体は見えない人・動かせない人・動きに弱い人に
 * 届かない前提で、同じ情報と操作を DOM の側に必ず置く。
 */
const meta: Meta = {
  title: 'Patterns/3D Accessibility',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          '立体と同じ情報・操作を DOM に置く。要約・一覧・キー操作・読み上げ・動きの設定・強制カラー。',
      },
    },
  },
}

export default meta

const HUBS: SpatialItem[] = [
  {
    id: 'tokyo',
    label: '東京',
    value: 12,
    unit: '件',
    description: '未配達 12 件。うち遅延 2 件',
  },
  {
    id: 'nagoya',
    label: '名古屋',
    value: 5,
    unit: '件',
    description: '未配達 5 件',
  },
  {
    id: 'osaka',
    label: '大阪',
    value: 8,
    unit: '件',
    description: '未配達 8 件',
  },
  {
    id: 'kanazawa',
    label: '金沢',
    value: 0,
    unit: '件',
    description: '未配達なし',
  },
]

const ObjectListExample = () => {
  const [selected, setSelected] = useState<string | null>('tokyo')
  return (
    <DemoFrame
      caption={
        <>
          立体の中の対象は、すべて
          SceneObjectList（表）にも出る。表で選ぶと立体でも
          選ばれ、立体で選ぶと表の行に aria-current が付く。いま選んでいるもの:{' '}
          {HUBS.find((h) => h.id === selected)?.label ?? 'なし'}。
        </>
      }>
      <SceneObjectList
        title='拠点ごとの未配達'
        items={HUBS}
        selectedId={selected}
        onSelect={setSelected}
      />
    </DemoFrame>
  )
}

const keys = (list: readonly string[]) =>
  list.map((k) => (k === ' ' ? 'Space' : k)).join(' / ')

const WCAG_ROWS: readonly (readonly [string, string, string])[] = [
  [
    '1.1.1 非テキストコンテンツ',
    '立体の要約（何が読み取れるか）を、どの表示でも文で出す',
    'SceneFrame の summary（型で必須）',
  ],
  [
    '1.3.1 情報及び関係性',
    '対象の名前・値・状態を表（行と列）で出す',
    'SceneObjectList',
  ],
  [
    '1.4.11 非テキストのコントラスト',
    `輪郭は地に対して 3:1。名札は ${spatialLabel.minContrast}:1、縁取り ${spatialLabel.haloPx}px`,
    'sceneTheme（ensureContrast）',
  ],
  [
    '2.1.1 キーボード',
    'Tab で操作領域に 1 回だけ止まり、矢印・+ / -・Home・] / [ で操作する',
    'SceneViewport / useSpatialKeyboard',
  ],
  [
    '2.1.4 文字キーのショートカット',
    '1 文字のキーは操作領域にフォーカスがあるときだけ効く',
    'aria-keyshortcuts',
  ],
  [
    '2.2.2 一時停止・停止・非表示',
    `意匠の動きは ${spatialDecor.autoStopMs / 1000} 秒で止まる`,
    'spatialDecor.autoStopMs',
  ],
  [
    '2.3.3 インタラクションによるアニメーション',
    '動きを減らす設定では視点の移動・柱の立ち上がり・意匠の動きを省く',
    'spatialDuration / SpatialPreferences',
  ],
  [
    '2.5.7 ドラッグ操作',
    'ドラッグには MoveMode（キー）と数値の入力を必ず付ける',
    'useMoveMode / MoveModePanel',
  ],
  [
    '2.5.8 ターゲットのサイズ（最低限）',
    `当たり判定はマウス ${spatialHit.fine}px、指 ${spatialHit.coarse}px を下回らない`,
    'projectedHitRadius / HitProxy',
  ],
  [
    '4.1.3 ステータスメッセージ',
    `視点の要約は動き終わりの ${ANNOUNCE_DELAY_MS}ms 後に 1 回だけ読み上げる`,
    'SceneAnnouncer',
  ],
]

const SpatialAccessibilityPage = () => (
  <DocPage
    eyebrow='Patterns'
    title='3D のアクセシビリティ'
    lead={
      <>
        立体は、見えない人・手で細かく動かせない人・動きで酔う人に届かない前提で作る。
        同じ情報と操作を DOM の側に必ず置き、立体はその上に足すものにする。
        操作の詳細は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.interaction}>
          Spatial Interaction
        </StoryLink>{' '}
        にある。
      </>
    }>
    <DocSection
      title='DOM の等価物'
      lead='要約・一覧・凡例は立体の外に DOM で置く。SceneFrame の data はこれらを型で必須にしているので、付け忘れはコンパイルで止まる。'>
      <ObjectListExample />
    </DocSection>

    <DocSection
      title='キーボード'
      lead='操作領域には Tab で 1 回だけ止まる（中の対象を 1 つずつ Tab で巡らない）。止まっている間だけ、次のキーが効く。'>
      <SimpleTable
        caption='操作領域にフォーカスがあるときのキー'
        headers={['キー', '操作']}
        rows={[
          [keys(spatialKeymap.next), '次の対象を選ぶ（データの優先度の順）'],
          [keys(spatialKeymap.prev), '前の対象を選ぶ'],
          [keys(spatialKeymap.select), '選ぶ・動かす（MoveMode に入る）'],
          [keys(spatialKeymap.frame), '選んだ対象（無ければ全体）へ寄せる'],
          [keys(spatialKeymap.reset), '既定の視点へ戻す'],
          ['Esc', '1 段戻す（取り消し → 選択の解除 → 全画面を出る）'],
        ]}
      />
    </DocSection>

    <DocSection
      title='選択は色だけで示さない'
      lead={
        <>
          ホバーは輪郭 {spatialEmphasis.hover.outline}px、選択は{' '}
          {spatialEmphasis.selected.outline}px。ホバーで浮かせない（
          <Code>spatialEmphasis.hover.lift</Code> = {spatialEmphasis.hover.lift}
          。浮くと高さ＝量に見える）。隠れた対象は破線の輪郭で透かす。
        </>
      }>
      <Stack direction='row' spacing={3} useFlexGap flexWrap='wrap'>
        {(
          [
            ['通常', 0, 'solid'],
            ['ホバー', spatialEmphasis.hover.outline, 'solid'],
            ['選択', spatialEmphasis.selected.outline, 'solid'],
            ['隠れた選択', spatialEmphasis.selected.outline, 'dashed'],
          ] as const
        ).map(([name, width, style]) => (
          <Stack key={name} spacing={1} sx={{ alignItems: 'center' }}>
            <Box
              aria-hidden='true'
              sx={{
                width: 56,
                height: 56,
                borderRadius: 1,
                bgcolor: 'primary.main',
                outline: width > 0 ? `${width}px ${style}` : 'none',
                outlineColor: 'text.primary',
                outlineOffset: 2,
                opacity:
                  style === 'dashed' ? spatialEmphasis.occluded.opacity : 1,
              }}
            />
            <Typography variant='body2'>{name}</Typography>
          </Stack>
        ))}
      </Stack>
    </DocSection>

    <DocSection
      title='動きと立体表示の設定'
      lead='OS の「視差効果を減らす」に加えて、アプリの中でも動きを減らせる。立体表示そのものを使わない選択もできる（data は平面、意匠は静止画）。設定は端末に保存され、すべての 3D の部品に効く。'>
      <DemoFrame caption='SpatialPreferences。アプリの設定画面に置く。Storybook ではツールバーの「3D の動き」「3D の段」でも固定できる。'>
        <SpatialPreferences />
      </DemoFrame>
    </DocSection>

    <DocSection
      title='強制カラーと狭い画面'
      lead='Windows のハイコントラストなど forced-colors: active のときは tier を off にし、data は表と平面で出す。意匠は描かない。輪郭と選択は system color（Highlight / CanvasText）で描く。'>
      <Typography variant='body2'>
        平面に落とす理由は、立体の切り替えのそばに文で出す（色やアイコンだけにしない）。
      </Typography>
    </DocSection>

    <DocSection
      title='WCAG との対応'
      lead='3D の部品が何で各基準を満たしているか。'>
      <SimpleTable
        caption='3D の部品と WCAG 2.2'
        headers={['達成基準', '満たし方', '担う部品・トークン']}
        rows={WCAG_ROWS}
      />
    </DocSection>

    <SpatialSeeAlso current='accessibility' />
  </DocPage>
)

export const Overview: StoryObj = {
  name: 'Overview',
  render: () => <SpatialAccessibilityPage />,
}
