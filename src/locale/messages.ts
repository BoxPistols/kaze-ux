/**
 * DS 部品が自分で持つ文言（操作ラベル・補助テキスト）。
 *
 * 部品の中に日本語を直書きすると、英語のプロダクトに日本語が混ざる。
 * 文言はここに集め、DsLocaleProvider で言語を選ぶ。
 * 既定は日本語（Provider が無い画面はこれまでどおり）。
 */

export type DsLocale = 'ja' | 'en'

export interface DsMessages {
  /** 日付部品（dayjs）に渡す言語 */
  dateLocale: DsLocale
  common: {
    /** 必須項目の aria-label に添える語（例: 「氏名（必須）」） */
    requiredLabel: (label: string) => string
    actionMenu: string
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
