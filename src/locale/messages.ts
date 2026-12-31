/**
 * DS 部品が自分で持つ文言（操作ラベル・補助テキスト）。
 *
 * 部品の中に日本語を直書きすると、英語のプロダクトに日本語が混ざる。
 * 文言はここに集め、DsLocaleProvider で言語を選ぶ。
 * 既定は日本語（Provider が無い画面はこれまでどおり）。
 */

import type { CompassPoint } from '../types/spatial'
import type { GridLocaleText } from '@mui/x-data-grid'

export type DsLocale = 'ja' | 'en'

// --- 空間（3D）部品の文言の型 ---

export interface ColumnsSummaryInput {
  /** 最大のセル（値が 1 つも無ければ null） */
  max: { label: string; value: string } | null
  min: { label: string; value: string } | null
  /** 値のあるセルの数 */
  count: number
  missing: number
  negative: number
}

export interface ColumnsMessages {
  /** セルの名前（一覧・読み上げ） */
  cellLabel: (row: string, column: string) => string
  /** 値が無いセル */
  missing: string
  /** 負の値の注記の印 */
  negativeMark: string
  /** 負の値の注記 */
  negativeNote: string
  /** 上限で切った値の注記 */
  clamped: (max: string) => string
  /** 基準板 */
  reference: (value: string) => string
  /** 基準以上の印の説明 */
  overReference: string
  /** 表の左上（行の見出しの列） */
  corner: string
  legend: {
    label: string
    low: string
    high: string
    zero: string
    missing: string
  }
  summary: (input: ColumnsSummaryInput) => string
  /** 候補が近くに複数あるとき（読み上げ・ボタンの説明） */
  choose: (label: string) => string
}

/** JourneyStage と同じ値（部品側の型を locale から参照しないため、ここで持つ） */
type SpatialJourneyStage =
  'waiting' | 'moving' | 'arrived' | 'returned' | 'stopped'

/** JourneyCarrier と同じ値（部品側の型を locale から参照しないため、ここで持つ） */
type SpatialJourneyCarrier = 'truck' | 'scooter'

export interface JourneySummaryInput {
  origin: string
  destination: string
  /** 進み具合（0〜100 の整数） */
  percent: number
  stage: SpatialJourneyStage
}

export interface JourneyMessages {
  /** 図の名前（SceneFrame の見出し） */
  title: string
  /** 発地の見出し（運ぶものごと） */
  originCaption: Record<SpatialJourneyCarrier, string>
  destinationCaption: string
  /** いまの位置（一覧の行の名前） */
  current: string
  stage: Record<SpatialJourneyStage, string>
  summary: (input: JourneySummaryInput) => string
}

/** ContainerItemStatus と同じ値（部品側の型を locale から参照しないため、ここで持つ） */
type SpatialContainerItemStatus = 'ok' | 'overlap' | 'overflow'

export interface ContainerSummaryInput {
  /** 積載率（0〜100 の整数） */
  ratePercent: number
  count: number
  overlap: number
  overflow: number
  /** 重さの合計（重さを持つ荷物が無ければ null） */
  totalWeightKg: number | null
}

export interface ContainerMessages {
  /** 寸法（幅 × 奥行き × 高さ） */
  size: (width: number, depth: number, height: number) => string
  /** 位置 */
  position: (x: number, y: number, z: number) => string
  status: Record<SpatialContainerItemStatus, string>
  /** 重なりの相手 */
  overlapWith: (labels: string) => string
  /** 一覧の詳細の列 */
  detail: (input: { size: string; position: string; status: string }) => string
  summary: (input: ContainerSummaryInput) => string
  /** 一覧の列 */
  columns: { position: string }
  axis: { x: string; y: string; z: string }
  /** 位置の入力欄の名前（荷物ごと） */
  field: (label: string, axis: string) => string
  plan: {
    /** 図の名前（role=img） */
    label: (title: string) => string
    top: string
    side: string
    legend: string
    issues: string
    /** 問題の一覧の行 */
    issueOverlap: (label: string, others: string) => string
    issueOverflow: (label: string) => string
    /** 操作の説明（aria-describedby） */
    keyboard: string
  }
  move: {
    /** 操作メニューの入口（荷物の名前つき） */
    enter: (label: string) => string
    entered: (label: string) => string
    cancelled: (label: string) => string
    left: string
    right: string
    back: string
    front: string
    up: string
    down: string
    confirm: string
    cancel: string
    /** 立体のドラッグの説明 */
    dragHint: string
    /** 動かしている間の読み上げ（位置と、重なり・端の注記） */
    nudged: (position: string, notes: readonly string[]) => string
    /** 荷台の端に当たって、それ以上は動かない */
    atEdge: string
  }
  weight: (kg: number) => string
}

export interface DsMessages {
  /** 日付部品（dayjs）に渡す言語 */
  dateLocale: DsLocale
  common: {
    /** 必須項目の aria-label に添える語（例: 「氏名（必須）」） */
    requiredLabel: (label: string) => string
    actionMenu: string
    save: string
    /** 通知の領域の名前（読み上げ用） */
    notifications: string
  }
  form: {
    inputPlaceholder: string
    selectPlaceholder: string
    multiSelectPlaceholder: string
    clearSelection: string
    clearSelectionOf: (label: string) => string
    clearAll: string
    /** ラベルに付く「?」の名前（読み上げ用） */
    helpOf: (label: string) => string
  }
  notFound: {
    title: string
    description: string
    back: string
    home: string
  }
  calendar: {
    prev: string
    next: string
    today: string
    month: string
    week: string
    day: string
    /** 日曜始まりの 7 つ */
    weekdays: readonly string[]
    weekdaysShort: readonly string[]
    weekStartSelector: string
    weekStartLabel: string
    weekStartDescription: string
    /** 月表示で、収まらなかった予定の件数 */
    more: (count: number) => string
    time: string
    unassigned: string
    miniTitle: string
    openMini: string
    closeMini: string
  }
  table: {
    search: string
    add: string
    noRows: string
    noRowsHint: string
    noResults: string
    noResultsHint: string
    /** DataGrid に渡す文言。未指定なら MUI の既定（英語） */
    gridLocaleText?: Partial<GridLocaleText>
  }
  layout: {
    openSidebar: string
    closeSidebar: string
    toLightMode: string
    toDarkMode: string
    appSwitcher: string
    openAppSwitcher: string
  }
  /** 空間（3D）表示の部品（SceneFrame・ViewControls など） */
  spatial: {
    columns: ColumnsMessages
    journey: JourneyMessages
    container: ContainerMessages
    viewMode: {
      /** 切り替えの群れの名前 */
      label: string
      flat: string
      spatial: string
      table: string
      /** 立体を選べないときに添える（理由は status の文を続ける） */
      unavailable: string
    }
    controls: {
      /** 操作ボタンの群れの名前 */
      label: string
      zoomIn: string
      zoomOut: string
      rotateLeft: string
      rotateRight: string
      tiltUp: string
      tiltDown: string
      /** 方位磁針。押すと北 */
      north: string
      /** 方位磁針の補足（長押しで真上） */
      northHint: string
      reset: string
      /** 全体が入るように寄せる */
      fitAll: string
      /** 大きく開く（全画面） */
      expand: string
      close: string
      presets: {
        label: string
        top: string
        iso: string
        front: string
        side: string
      }
    }
    /** 協調ジェスチャーとキー操作の案内 */
    hint: {
      windows: string
      mac: string
      touch: string
      /** 地図の流儀のキー操作 */
      keyboardMap: string
      /** 物を回す流儀のキー操作 */
      keyboardOrbit: string
      /** 対象を選ぶキー（] / [ と Enter）。選べる操作領域でだけ添える */
      keyboardSelect: string
      /** 視点を戻すキー（F・Home・Esc）。どの操作領域でも添える */
      keyboardView: string
      /** 案内の文をつなぐ */
      keyboardJoin: (parts: readonly string[]) => string
    }
    status: {
      loading: string
      /** WebGL が無い */
      unsupported: string
      /** WebGL が無効化されている・作れない */
      blocked: string
      /** 描画が途中で失われた */
      lost: string
      retry: string
      /** 省電力・低性能のため平面で描いている */
      lowPower: string
      /** 強制カラー（ハイコントラスト）のため表で描いている */
      forcedColors: string
      /** 利用者が立体を切っている */
      userOff: string
    }
    /** 読み上げ（動き終わりに 1 回だけ） */
    announce: {
      viewSummary: (view: {
        pitch: number
        /** compass で引いた方位の名前 */
        direction: string
        count: number
      }) => string
      selected: (label: string) => string
      modeChanged: (mode: string) => string
      viewReset: string
      follow: (label: string) => string
      move: (label: string, detail: string) => string
    }
    compass: Record<CompassPoint, string>
    /** aria-roledescription */
    roleDescription: {
      map: string
      scene: string
    }
    /** 立体の等価物の表（SceneObjectList） */
    table: {
      caption: (title: string) => string
      name: string
      value: string
      detail: string
      empty: string
    }
    follow: {
      start: (label: string) => string
      stop: string
      /** 追従中の表示 */
      following: (label: string) => string
    }
    /** キーボードで対象を動かすモード */
    move: {
      enter: string
      exit: string
      hint: string
      blocked: string
    }
    /** 近くに複数の候補があるときの選び直し */
    disambiguate: {
      title: string
      description: (count: number) => string
    }
    /** 表示設定（SpatialPreferences） */
    preferences: {
      title: string
      motion: string
      motionSystem: string
      motionReduce: string
      quality: string
      qualityAuto: string
      qualitySaver: string
      qualityOff: string
    }
  }
  /** 地図（MapLibre）の文言 */
  map: {
    /** 現在の視点の表示 */
    coords: (view: {
      lng: number
      lat: number
      zoom: number
      pitch: number
      bearing: number
    }) => string
    /** MapLibre の cooperativeGestures の locale に渡す */
    cooperative: {
      windows: string
      mac: string
      mobile: string
    }
  }
}

// --- 空間（3D）部品の文言（日本語） ---

const COLUMNS_JA: ColumnsMessages = {
  cellLabel: (row, column) => `${row} × ${column}`,
  missing: '値なし',
  negativeMark: '※',
  negativeNote: '※ 負の値は高さで表せないため、表にだけ出しています',
  clamped: (max) => `上限 ${max} を超えるため、高さは上限で止めています`,
  reference: (value) => `基準 ${value}`,
  overReference: '▲ 基準以上',
  corner: '項目',
  legend: {
    label: '凡例',
    low: '少',
    high: '多',
    zero: '0（台座）',
    missing: '値なし（破線）',
  },
  summary: ({ max, min, count, missing, negative }) => {
    if (!max || !min) return '表示できる値がありません'
    const extra = [
      missing > 0 ? `値なし ${missing} 件` : null,
      negative > 0 ? `負の値 ${negative} 件` : null,
    ].filter(Boolean)
    return `最大は ${max.label}（${max.value}）、最小は ${min.label}（${min.value}）。${count} 件の値${extra.length > 0 ? `（${extra.join('、')}）` : ''}`
  },
  choose: (label) => `${label}を選ぶ`,
}

const JOURNEY_JA: JourneyMessages = {
  title: '道のり',
  originCaption: { truck: '発送元', scooter: 'お店' },
  destinationCaption: 'お届け先',
  current: '現在地',
  stage: {
    waiting: '出発前',
    moving: '移動中',
    arrived: 'お届け済み',
    returned: '返送',
    stopped: '中止',
  },
  summary: ({ origin, destination, percent, stage }) => {
    if (stage === 'arrived') return `${destination}に届きました`
    if (stage === 'returned')
      return `${destination}へは届かず、${origin}へ戻りました`
    if (stage === 'stopped')
      return `${origin}から${destination}への配達は中止されました`
    if (stage === 'waiting') return `${origin}を出発する前です`
    return `${origin}から${destination}まで、道のりの ${percent}% まで来ています`
  },
}

const CONTAINER_JA: ContainerMessages = {
  size: (w, d, h) => `${w}×${d}×${h}cm`,
  position: (x, y, z) => `横 ${x}・奥 ${z}・高さ ${y}cm`,
  status: { ok: '問題なし', overlap: '重なり', overflow: 'はみ出し' },
  overlapWith: (labels) => `${labels}と重なる`,
  detail: ({ size, position, status }) => `${size}／${position}／${status}`,
  summary: ({ ratePercent, count, overlap, overflow, totalWeightKg }) => {
    const issues = [
      overlap > 0 ? `重なり ${overlap} 個` : null,
      overflow > 0 ? `はみ出し ${overflow} 個` : null,
    ].filter(Boolean)
    const weight =
      totalWeightKg === null
        ? ''
        : `、重さ ${totalWeightKg.toLocaleString('ja')}kg`
    return `積載率 ${ratePercent}%（容積）。${count} 個${weight}。${issues.length > 0 ? `確認が必要です（${issues.join('、')}）` : '重なりとはみ出しはありません'}`
  },

  columns: { position: '位置（cm）' },
  axis: { x: '横', y: '高さ', z: '奥' },
  field: (label, axis) => `${label}の${axis}（cm）`,
  plan: {
    label: (title) => `${title}の配置図（上から・横から）`,
    top: '上から',
    side: '横から',
    legend: '凡例',
    issues: '確認が必要な荷物',
    issueOverlap: (label, others) => `${label}が${others}と重なっています`,
    issueOverflow: (label) => `${label}が荷台からはみ出しています`,
    keyboard:
      '] と [ で荷物を選び、Enter で動かす。矢印で 10cm、Shift で 1m、PageUp と PageDown で上下、Enter で確定、Esc で取り消し',
  },
  move: {
    enter: (label) => `${label}を動かす`,
    entered: (label) =>
      `${label}を動かしています。矢印で 10cm、Shift で 1m、PageUp と PageDown で上下、Enter で確定、Esc で取り消し`,
    cancelled: (label) => `${label}の移動を取り消しました`,
    left: '左へ',
    right: '右へ',
    back: '奥へ',
    front: '手前へ',
    up: '上へ',
    down: '下へ',
    confirm: '確定',
    cancel: '取り消す',
    dragHint:
      'ドラッグで動かす。Shift で軸を固定、Alt で上下、Alt + Shift で吸着を外す、Esc で取り消し',
    nudged: (position, notes) => [position, ...notes].join('。'),
    atEdge: '荷台の端です',
  },
  weight: (kg) => `${kg.toLocaleString('ja')}kg`,
}

export const JA_MESSAGES: DsMessages = {
  dateLocale: 'ja',
  common: {
    requiredLabel: (label) => `${label}（必須）`,
    actionMenu: '操作メニュー',
    save: '保存',
    notifications: '通知',
  },
  form: {
    inputPlaceholder: '入力してください',
    selectPlaceholder: '選択してください',
    multiSelectPlaceholder: '複数の選択が可能です',
    clearSelection: '選択を解除',
    clearSelectionOf: (label) => `${label}の選択を解除`,
    clearAll: 'すべての選択を解除',
    helpOf: (label) => `${label}についてのヘルプ`,
  },
  notFound: {
    title: 'ページが見つかりません',
    description:
      'お探しのページは存在しないか、移動された可能性があります。URLをご確認いただくか、ホームページに戻ってください。',
    back: '前のページに戻る',
    home: 'ホームに戻る',
  },
  calendar: {
    prev: '前へ',
    next: '次へ',
    today: '今日',
    month: '月',
    week: '週',
    day: '日',
    weekdays: [
      '日曜日',
      '月曜日',
      '火曜日',
      '水曜日',
      '木曜日',
      '金曜日',
      '土曜日',
    ],
    weekdaysShort: ['日', '月', '火', '水', '木', '金', '土'],
    weekStartSelector: '週開始曜日選択',
    weekStartLabel: '週の開始曜日',
    weekStartDescription: 'カレンダーの週開始曜日を選択してください',
    more: (count) => `+${count}件`,
    time: '時間',
    unassigned: '担当者未設定',
    miniTitle: 'カレンダー',
    openMini: 'ミニカレンダーを開く',
    closeMini: 'ミニカレンダーを閉じる',
  },
  table: {
    search: '検索...',
    add: '新規登録',
    noRows: 'データがありません',
    noRowsHint: '新規登録してデータを追加してください',
    noResults: '検索結果がありません',
    noResultsHint: '検索条件を変更してお試しください',
    gridLocaleText: {
      noRowsLabel: 'データがありません',
      noResultsOverlayLabel: '検索条件に一致するデータがありません',
      // ページネーション
      footerRowSelected: (count: number) => `${count}行選択中`,
      footerTotalRows: '合計行数:',
      footerTotalVisibleRows: (visibleCount: number, totalCount: number) =>
        `${visibleCount} / ${totalCount}`,
      // ツールバー
      toolbarFilters: 'フィルター',
      toolbarDensity: '密度',
      toolbarColumns: 'カラム',
      toolbarExport: 'エクスポート',
      // フィルター
      filterPanelAddFilter: 'フィルターを追加',
      filterPanelRemoveAll: 'すべて削除',
      filterOperatorContains: '含む',
      filterOperatorEquals: '等しい',
      filterOperatorStartsWith: '始まる',
      filterOperatorEndsWith: '終わる',
      filterOperatorIsEmpty: '空',
      filterOperatorIsNotEmpty: '空でない',
      // 列メニュー
      columnMenuLabel: 'メニュー',
      columnMenuShowColumns: 'カラム表示',
      columnMenuManageColumns: 'カラム管理',
      columnMenuFilter: 'フィルター',
      columnMenuHideColumn: '非表示',
      columnMenuSortAsc: '昇順',
      columnMenuSortDesc: '降順',
      columnMenuUnsort: 'ソート解除',
    },
  },
  layout: {
    openSidebar: 'サイドバーを開く',
    closeSidebar: 'サイドバーを閉じる',
    toLightMode: 'ライトモードに切り替え',
    toDarkMode: 'ダークモードに切り替え',
    appSwitcher: 'アプリ切替',
    openAppSwitcher: 'アプリ切替メニューを開く',
  },
  spatial: {
    columns: COLUMNS_JA,
    journey: JOURNEY_JA,
    container: CONTAINER_JA,
    viewMode: {
      label: '表示方法',
      flat: '平面',
      spatial: '立体',
      table: '表',
      unavailable: '立体表示は使えません',
    },
    controls: {
      label: '視点の操作',
      zoomIn: '拡大',
      zoomOut: '縮小',
      rotateLeft: '左へ回す',
      rotateRight: '右へ回す',
      tiltUp: '起こす',
      tiltDown: '寝かせる',
      north: '北へ向ける',
      northHint: '長押しで真上から',
      reset: '元の視点に戻す',
      fitAll: '全体を表示',
      expand: '大きく開く',
      close: '閉じる',
      presets: {
        label: '視点',
        top: '真上',
        iso: '斜め',
        front: '正面',
        side: '側面',
      },
    },
    hint: {
      windows: 'Ctrl + スクロールで拡大・縮小',
      mac: '⌘ + スクロールで拡大・縮小',
      touch: '2 本指で動かします',
      keyboardMap:
        '矢印キーで移動、Shift + 矢印で回転と傾き、+ と - で拡大・縮小',
      keyboardOrbit:
        '矢印キーで回転と傾き、Shift + 矢印で移動、+ と - で拡大・縮小',
      keyboardSelect: '] と [ で対象を選び、Enter でその対象へ寄る',
      keyboardView: 'F で全体を表示、Home か 0 で元の視点、Esc で 1 段戻す',
      keyboardJoin: (parts) => parts.join('。'),
    },
    status: {
      loading: '立体表示を準備しています',
      unsupported:
        'この環境は立体表示（WebGL）に対応していないため、平面で表示しています',
      blocked: '立体表示（WebGL）が無効になっているため、平面で表示しています',
      lost: '立体表示が中断されたため、平面で表示しています',
      retry: 'もう一度表示する',
      lowPower: '省電力のため、平面で表示しています',
      forcedColors: '強制カラーが有効なため、表で表示しています',
      userOff: '表示設定で立体表示を切っています',
    },
    announce: {
      viewSummary: ({ pitch, direction, count }) =>
        pitch === 0
          ? `真上から、${direction}が上。${count}件を表示`
          : `${Math.round(pitch)}度の傾き、${direction}向き。${count}件を表示`,
      selected: (label) => `${label}を選択`,
      modeChanged: (mode) => `${mode}表示に切り替えました`,
      viewReset: '元の視点に戻しました',
      follow: (label) => `${label}を追っています`,
      move: (label, detail) => `${label}を${detail}へ動かしました`,
    },
    compass: {
      N: '北',
      NNE: '北北東',
      NE: '北東',
      ENE: '東北東',
      E: '東',
      ESE: '東南東',
      SE: '南東',
      SSE: '南南東',
      S: '南',
      SSW: '南南西',
      SW: '南西',
      WSW: '西南西',
      W: '西',
      WNW: '西北西',
      NW: '北西',
      NNW: '北北西',
    },
    roleDescription: {
      map: '地図',
      scene: '立体表示',
    },
    table: {
      caption: (title) => `${title}の一覧`,
      name: '名前',
      value: '値',
      detail: '詳細',
      empty: '表示する対象がありません',
    },
    follow: {
      start: (label) => `${label}を追う`,
      stop: '追うのをやめる',
      following: (label) => `${label}を追跡中`,
    },
    move: {
      enter: '動かす',
      exit: '動かすのを終える',
      hint: '矢印キーで動かし、Shift で 10 倍、Enter で確定、Esc で取り消し',
      blocked: 'ほかの対象と重なるため、ここには置けません',
    },
    disambiguate: {
      title: '対象を選んでください',
      description: (count) => `この位置に${count}件が重なっています`,
    },
    preferences: {
      title: '表示設定',
      motion: '動き',
      motionSystem: '端末の設定に従う',
      motionReduce: '減らす',
      quality: '立体表示',
      qualityAuto: '自動',
      qualitySaver: '省電力',
      qualityOff: '使わない',
    },
  },
  map: {
    coords: ({ lng, lat, zoom, pitch, bearing }) =>
      `経度 ${lng}｜緯度 ${lat}｜拡大 ${zoom}｜傾き ${pitch}°｜向き ${bearing}°`,
    cooperative: {
      windows: 'Ctrl + スクロールで地図を拡大・縮小',
      mac: '⌘ + スクロールで地図を拡大・縮小',
      mobile: '2 本指で地図を動かします',
    },
  },
}

// --- 空間（3D）部品の文言（英語） ---

const COLUMNS_EN: ColumnsMessages = {
  cellLabel: (row, column) => `${row} × ${column}`,
  missing: 'No data',
  negativeMark: '*',
  negativeNote:
    '* Negative values cannot be shown as height, so they appear only in the table',
  clamped: (max) => `Above the ${max} limit; the height stops at the limit`,
  reference: (value) => `Reference ${value}`,
  overReference: '▲ At or above reference',
  corner: 'Item',
  legend: {
    label: 'Legend',
    low: 'Low',
    high: 'High',
    zero: '0 (base)',
    missing: 'No data (dashed)',
  },
  summary: ({ max, min, count, missing, negative }) => {
    if (!max || !min) return 'No values to show'
    const extra = [
      missing > 0 ? `${missing} without data` : null,
      negative > 0 ? `${negative} negative` : null,
    ].filter(Boolean)
    return `Highest is ${max.label} (${max.value}), lowest is ${min.label} (${min.value}). ${count} values${extra.length > 0 ? ` (${extra.join(', ')})` : ''}`
  },
  choose: (label) => `Choose ${label}`,
}

const JOURNEY_EN: JourneyMessages = {
  title: 'Journey',
  originCaption: { truck: 'Origin', scooter: 'Store' },
  destinationCaption: 'Destination',
  current: 'Current position',
  stage: {
    waiting: 'Not departed',
    moving: 'On the way',
    arrived: 'Delivered',
    returned: 'Returned',
    stopped: 'Cancelled',
  },
  summary: ({ origin, destination, percent, stage }) => {
    if (stage === 'arrived') return `Delivered to ${destination}`
    if (stage === 'returned')
      return `Not delivered to ${destination}; returned to ${origin}`
    if (stage === 'stopped')
      return `Delivery from ${origin} to ${destination} was cancelled`
    if (stage === 'waiting') return `Not yet departed from ${origin}`
    return `${percent}% of the way from ${origin} to ${destination}`
  },
}

const CONTAINER_EN: ContainerMessages = {
  size: (w, d, h) => `${w}×${d}×${h} cm`,
  position: (x, y, z) => `x ${x}, depth ${z}, height ${y} cm`,
  status: { ok: 'OK', overlap: 'Overlap', overflow: 'Overflow' },
  overlapWith: (labels) => `overlaps ${labels}`,
  detail: ({ size, position, status }) => `${size} / ${position} / ${status}`,
  summary: ({ ratePercent, count, overlap, overflow, totalWeightKg }) => {
    const issues = [
      overlap > 0 ? `${overlap} overlapping` : null,
      overflow > 0 ? `${overflow} overflowing` : null,
    ].filter(Boolean)
    const weight =
      totalWeightKg === null ? '' : `, ${totalWeightKg.toLocaleString('en')} kg`
    return `Load ${ratePercent}% (volume). ${count} items${weight}. ${issues.length > 0 ? `${issues.join(', ')}.` : 'No overlaps or overflow.'}`
  },
  columns: { position: 'Position (cm)' },
  axis: { x: 'X', y: 'Height', z: 'Depth' },
  field: (label, axis) => `${label} ${axis} (cm)`,
  plan: {
    label: (title) => `${title} layout (top and side)`,
    top: 'Top',
    side: 'Side',
    legend: 'Legend',
    issues: 'Items to check',
    issueOverlap: (label, others) => `${label} overlaps ${others}`,
    issueOverflow: (label) => `${label} sticks out of the bay`,
    keyboard:
      '] and [ to choose an item, Enter to move. Arrows move 10 cm, Shift for 1 m, Page Up / Page Down for height, Enter to confirm, Esc to cancel',
  },
  move: {
    enter: (label) => `Move ${label}`,
    entered: (label) =>
      `Moving ${label}. Arrows move 10 cm, Shift for 1 m, Page Up / Page Down for height, Enter to confirm, Esc to cancel`,
    cancelled: (label) => `Move of ${label} cancelled`,
    left: 'Left',
    right: 'Right',
    back: 'Back',
    front: 'Front',
    up: 'Up',
    down: 'Down',
    confirm: 'Confirm',
    cancel: 'Cancel',
    dragHint:
      'Drag to move. Shift locks the axis, Alt moves up and down, Alt + Shift turns off snapping, Esc cancels',
    nudged: (position, notes) => [position, ...notes].join('. '),
    atEdge: 'At the edge of the bay',
  },
  weight: (kg) => `${kg.toLocaleString('en')} kg`,
}

export const EN_MESSAGES: DsMessages = {
  dateLocale: 'en',
  common: {
    requiredLabel: (label) => `${label} (required)`,
    actionMenu: 'Actions',
    save: 'Save',
    notifications: 'Notifications',
  },
  form: {
    inputPlaceholder: 'Enter a value',
    selectPlaceholder: 'Select an option',
    multiSelectPlaceholder: 'Select one or more',
    clearSelection: 'Clear selection',
    clearSelectionOf: (label) => `Clear ${label}`,
    clearAll: 'Clear all',
    helpOf: (label) => `Help for ${label}`,
  },
  notFound: {
    title: 'Page not found',
    description:
      'The page you are looking for does not exist or has been moved. Check the URL, or go back to the home page.',
    back: 'Go back',
    home: 'Back to home',
  },
  calendar: {
    prev: 'Previous',
    next: 'Next',
    today: 'Today',
    month: 'Month',
    week: 'Week',
    day: 'Day',
    weekdays: [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ],
    weekdaysShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    weekStartSelector: 'First day of the week',
    weekStartLabel: 'Week starts on',
    weekStartDescription: 'Choose the first day of the week for calendars',
    more: (count) => `+${count} more`,
    time: 'Time',
    unassigned: 'Unassigned',
    miniTitle: 'Calendar',
    openMini: 'Open mini calendar',
    closeMini: 'Close mini calendar',
  },
  table: {
    search: 'Search…',
    add: 'New',
    noRows: 'No data yet',
    noRowsHint: 'Add a record to get started',
    noResults: 'No results',
    noResultsHint: 'Try different search terms',
  },
  layout: {
    openSidebar: 'Open sidebar',
    closeSidebar: 'Close sidebar',
    toLightMode: 'Switch to light mode',
    toDarkMode: 'Switch to dark mode',
    appSwitcher: 'Apps',
    openAppSwitcher: 'Open app switcher',
  },
  spatial: {
    columns: COLUMNS_EN,
    journey: JOURNEY_EN,
    container: CONTAINER_EN,
    viewMode: {
      label: 'View',
      flat: 'Flat',
      spatial: '3D',
      table: 'Table',
      unavailable: '3D view is not available',
    },
    controls: {
      label: 'View controls',
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      rotateLeft: 'Rotate left',
      rotateRight: 'Rotate right',
      tiltUp: 'Tilt up',
      tiltDown: 'Tilt down',
      north: 'Face north',
      northHint: 'Long-press to view from above',
      reset: 'Reset view',
      fitAll: 'Show all',
      expand: 'Expand',
      close: 'Close',
      presets: {
        label: 'Viewpoint',
        top: 'Top',
        iso: 'Angled',
        front: 'Front',
        side: 'Side',
      },
    },
    hint: {
      windows: 'Use Ctrl + scroll to zoom',
      mac: 'Use ⌘ + scroll to zoom',
      touch: 'Use two fingers to move',
      keyboardMap:
        'Arrow keys to move, Shift + arrows to rotate and tilt, + and - to zoom',
      keyboardOrbit:
        'Arrow keys to rotate and tilt, Shift + arrows to move, + and - to zoom',
      keyboardSelect: '] and [ to select an object, Enter to zoom to it',
      keyboardView:
        'F to show all, Home or 0 to reset the view, Esc to step back',
      keyboardJoin: (parts) => parts.join('. '),
    },
    status: {
      loading: 'Preparing 3D view',
      unsupported:
        'This device does not support 3D (WebGL), so a flat view is shown',
      blocked: '3D (WebGL) is turned off, so a flat view is shown',
      lost: 'The 3D view was interrupted, so a flat view is shown',
      retry: 'Try again',
      lowPower: 'A flat view is shown to save power',
      forcedColors: 'A table is shown because forced colors are on',
      userOff: '3D view is turned off in display settings',
    },
    announce: {
      viewSummary: ({ pitch, direction, count }) =>
        pitch === 0
          ? `From above, ${direction} up. ${count} ${count === 1 ? 'item' : 'items'} shown`
          : `Tilted ${Math.round(pitch)} degrees, facing ${direction}. ${count} ${count === 1 ? 'item' : 'items'} shown`,
      selected: (label) => `${label} selected`,
      modeChanged: (mode) => `Switched to ${mode} view`,
      viewReset: 'View reset',
      follow: (label) => `Following ${label}`,
      move: (label, detail) => `Moved ${label} to ${detail}`,
    },
    compass: {
      N: 'north',
      NNE: 'north-northeast',
      NE: 'northeast',
      ENE: 'east-northeast',
      E: 'east',
      ESE: 'east-southeast',
      SE: 'southeast',
      SSE: 'south-southeast',
      S: 'south',
      SSW: 'south-southwest',
      SW: 'southwest',
      WSW: 'west-southwest',
      W: 'west',
      WNW: 'west-northwest',
      NW: 'northwest',
      NNW: 'north-northwest',
    },
    roleDescription: {
      map: 'map',
      scene: '3D view',
    },
    table: {
      caption: (title) => `${title}: list`,
      name: 'Name',
      value: 'Value',
      detail: 'Details',
      empty: 'Nothing to show',
    },
    follow: {
      start: (label) => `Follow ${label}`,
      stop: 'Stop following',
      following: (label) => `Following ${label}`,
    },
    move: {
      enter: 'Move',
      exit: 'Done moving',
      hint: 'Arrow keys to move, Shift for 10×, Enter to confirm, Esc to cancel',
      blocked: 'Cannot place here because it overlaps another item',
    },
    disambiguate: {
      title: 'Choose an item',
      description: (count) => `${count} items overlap here`,
    },
    preferences: {
      title: 'Display settings',
      motion: 'Motion',
      motionSystem: 'Follow device setting',
      motionReduce: 'Reduce',
      quality: '3D view',
      qualityAuto: 'Auto',
      qualitySaver: 'Power saver',
      qualityOff: 'Off',
    },
  },
  map: {
    coords: ({ lng, lat, zoom, pitch, bearing }) =>
      `Lng ${lng} | Lat ${lat} | Zoom ${zoom} | Pitch ${pitch}° | Bearing ${bearing}°`,
    cooperative: {
      windows: 'Use Ctrl + scroll to zoom the map',
      mac: 'Use ⌘ + scroll to zoom the map',
      mobile: 'Use two fingers to move the map',
    },
  },
}

export const DS_MESSAGES: Record<DsLocale, DsMessages> = {
  ja: JA_MESSAGES,
  en: EN_MESSAGES,
}

/** Provider が無いときの言語 */
export const DEFAULT_DS_LOCALE: DsLocale = 'ja'
