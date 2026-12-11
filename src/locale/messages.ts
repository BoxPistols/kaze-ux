/**
 * DS 部品が自分で持つ文言（操作ラベル・補助テキスト）。
 *
 * 部品の中に日本語を直書きすると、英語のプロダクトに日本語が混ざる。
 * 文言はここに集め、DsLocaleProvider で言語を選ぶ。
 * 既定は日本語（Provider が無い画面はこれまでどおり）。
 */

import type { GridLocaleText } from '@mui/x-data-grid'

export type DsLocale = 'ja' | 'en'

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
}

export const DS_MESSAGES: Record<DsLocale, DsMessages> = {
  ja: JA_MESSAGES,
  en: EN_MESSAGES,
}

/** Provider が無いときの言語 */
export const DEFAULT_DS_LOCALE: DsLocale = 'ja'
