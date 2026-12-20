/**
 * 意図検索の辞書。
 *
 * 部品の名前を知らない人は「削除してよいか確かめたい」のように
 * **やりたいこと** で探す。部品名や props の説明からは、その言い方に
 * 届かない。ここでは「やりたいこと → 使う部品 → 選ぶ理由」を持つ。
 *
 * `components` は `metadata/components.json` の name と一致させる
 * （テストで照合する）。
 */
export interface IntentEntry {
  /** 一覧やリンクに使う識別子 */
  id: string
  /** やりたいことを 1 行で */
  intent: string
  /** 利用者が打ちそうな言葉。短い語を並べる */
  keywords: string[]
  /** 使う部品（先頭が第一候補） */
  components: string[]
  /** なぜその部品か。使い分けの判断材料 */
  reason: string
}

export const INTENT_CATALOG: IntentEntry[] = [
  {
    id: 'confirm-destructive',
    intent: '削除などの取り消せない操作を、実行前に確かめたい',
    keywords: [
      '削除',
      '消す',
      '確認',
      '取り消せない',
      '本当に',
      '確かめ',
      'confirm',
      'delete',
    ],
    components: ['Dialog'],
    reason:
      'ConfirmDialog を使う。window.confirm() は見た目も文言も制御できず、禁止パターン。',
  },
  {
    id: 'form-in-dialog',
    intent: '画面を移動せずに、小さな入力をさせたい',
    keywords: [
      'モーダル',
      'ポップアップ',
      '入力',
      '追加',
      '編集',
      'ダイアログ',
      'modal',
    ],
    components: ['Dialog', 'Drawer'],
    reason:
      '項目が少なければ FormDialog。項目が多い・一覧を見ながら編集するなら Drawer。',
  },
  {
    id: 'notify-result',
    intent: '保存できた・失敗したなど、操作の結果を知らせたい',
    keywords: [
      '通知',
      '知らせ',
      '成功',
      '失敗',
      '完了',
      '保存しました',
      'トースト',
      'toast',
      'メッセージ',
    ],
    components: ['Toast', 'Snackbar', 'Alert'],
    reason: '一時的な結果は Toast。画面に残して読ませる注意は Alert。',
  },
  {
    id: 'warn-inline',
    intent: '画面の中に、注意や警告を残して見せたい',
    keywords: [
      '注意',
      '警告',
      'エラー',
      '案内',
      '残す',
      'お知らせ',
      'alert',
      'warning',
    ],
    components: ['Alert'],
    reason:
      '消えてはいけない情報は Alert。Toast は見逃される前提のものにだけ使う。',
  },
  {
    id: 'text-input',
    intent: '文字を入力させたい',
    keywords: [
      '入力',
      'テキスト',
      '名前',
      'メール',
      'フォーム',
      '文字',
      'input',
      '備考',
    ],
    components: ['CustomTextField', 'TextField'],
    reason:
      'アプリでは CustomTextField（ラベル分離・必須マーク・補足のツールチップ付き）。',
  },
  {
    id: 'pick-one-of-many',
    intent: '多くの選択肢から 1 つ選ばせたい',
    keywords: [
      '選択',
      '選ぶ',
      '選ばせ',
      'プルダウン',
      'ドロップダウン',
      '都道府県',
      'select',
      '一覧から',
    ],
    components: ['Select'],
    reason:
      '5 個以上なら Select。4 個以下で全部見せたいなら ChoiceCardGroup か ToggleButton。',
  },
  {
    id: 'pick-one-of-few',
    intent: '2〜4 個の選択肢を、違いを見せながら 1 つ選ばせたい',
    keywords: [
      '選択',
      '選ぶ',
      '比較',
      'プラン',
      '受け取り方法',
      'ラジオ',
      'カード',
      'radio',
    ],
    components: ['ChoiceCardGroup', 'Checkbox & Radio', 'ToggleButton'],
    reason:
      '選択肢ごとに説明が要るなら ChoiceCardGroup。語だけで足りるなら ToggleButton。',
  },
  {
    id: 'pick-many',
    intent: '複数を選ばせたい',
    keywords: [
      '複数',
      'タグ',
      'チェック',
      'メンバー',
      '複数選択',
      'multi',
      'checkbox',
    ],
    components: ['Select', 'Checkbox & Radio', 'Chip'],
    reason:
      '候補が多く検索したいなら MultiSelectAutocomplete（Select の story）。少なければ Checkbox。',
  },
  {
    id: 'on-off',
    intent: '設定をオン・オフで切り替えたい',
    keywords: [
      'オン',
      'オフ',
      '切り替え',
      '有効',
      '無効',
      '設定',
      'トグル',
      'switch',
      'toggle',
    ],
    components: ['Switch', 'ToggleButton'],
    reason: '即時に効く設定は Switch。保存ボタンを伴う選択は Checkbox。',
  },
  {
    id: 'pick-date',
    intent: '日付や時刻を選ばせたい',
    keywords: [
      '日付',
      '日時',
      '時刻',
      'カレンダー',
      '期限',
      '予約',
      '納期',
      'date',
      'time',
    ],
    components: ['DateTimePicker', 'Calendar'],
    reason:
      'format に時刻を含めるかどうかで、日付だけ・日時の両方に使える。予定を日・週・月で一覧しながら選ぶなら Calendar。',
  },
  {
    id: 'primary-action',
    intent: '主要な操作を実行させたい',
    keywords: [
      'ボタン',
      '実行',
      '送信',
      '登録',
      '押す',
      'クリック',
      'button',
      'submit',
    ],
    components: ['Button', 'LoadingButton', 'SaveButton', 'TailwindButton'],
    reason:
      '1 画面に主ボタンは 1 つ。通信を伴うなら LoadingButton で二度押しを防ぐ。',
  },
  {
    id: 'async-action',
    intent: '保存や送信の最中であることを、ボタンで示したい',
    keywords: [
      '保存',
      '送信中',
      '処理中',
      'ローディング',
      '二度押し',
      '待ち',
      'loading',
      'save',
    ],
    components: ['LoadingButton', 'SaveButton', 'Progress'],
    reason: 'LoadingButton は処理中に自動で無効になり、二重送信を防ぐ。',
  },
  {
    id: 'action-with-options',
    intent: '主な操作のそばに、関連する別の操作も置きたい',
    keywords: [
      'その他',
      '別の操作',
      '下書き',
      'メニュー付き',
      'オプション',
      'split',
    ],
    components: ['SplitButton', 'ActionMenu'],
    reason: '主操作が 1 つ決まっているなら SplitButton。並列なら ActionMenu。',
  },
  {
    id: 'row-actions',
    intent: '一覧の各行に、編集・削除などの操作を置きたい',
    keywords: [
      '行',
      '編集',
      '削除',
      '三点',
      'メニュー',
      'その他',
      '操作',
      'kebab',
      'more',
    ],
    components: ['ActionMenu', 'IconButton', 'Menu'],
    reason:
      '操作が 3 つ以上なら ActionMenu にまとめる。1〜2 個なら IconButton を並べる。',
  },
  {
    id: 'icon-only-action',
    intent: 'アイコンだけのボタンを置きたい',
    keywords: ['アイコン', '閉じる', '×', '小さいボタン', 'icon'],
    components: ['IconButton', 'Tooltip', 'Icon'],
    reason:
      'IconButton には必ず aria-label を付け、意味が伝わりにくければ Tooltip を添える。',
  },
  {
    id: 'floating-action',
    intent: '画面のどこにいても押せる、主要な操作を置きたい',
    keywords: ['浮く', '右下', '新規作成', '追加', 'フローティング', 'fab'],
    components: ['Fab'],
    reason: '1 画面に 1 つまで。一覧の「新規作成」のような最頻の操作に使う。',
  },
  {
    id: 'list-data',
    intent: '多くのデータを一覧にして、並べ替え・検索させたい',
    keywords: [
      '一覧',
      '表',
      'テーブル',
      '並べ替え',
      'ソート',
      '検索',
      '絞り込み',
      'table',
      'grid',
    ],
    components: ['ResourceTable', 'Table', 'TableToolbar', 'Pagination'],
    reason:
      '検索・並べ替え・ページ送りが要るなら ResourceTable。静的な数行なら Table。',
  },
  {
    id: 'paging',
    intent: '件数の多い一覧をページで分けたい',
    keywords: ['ページ', '次へ', '前へ', 'ページ送り', '件数', 'pagination'],
    components: ['Pagination'],
    reason: 'ResourceTable は内蔵している。カード一覧など表以外に使う。',
  },
  {
    id: 'show-status',
    intent: '状態（進行中・完了・エラーなど）を示したい',
    keywords: [
      '状態',
      'ステータス',
      '進行中',
      '完了',
      '遅延',
      'ラベル',
      'バッジ',
      'status',
    ],
    components: ['StatusBadge', 'StatusTag', 'ConnectionStatusChip', 'Chip'],
    reason:
      '色だけに頼らず、アイコンと表示名の両方で伝える StatusBadge が第一候補。',
  },
  {
    id: 'count-badge',
    intent: '未読数などの件数を、アイコンに添えたい',
    keywords: ['未読', '件数', '通知数', '赤丸', 'カウント', 'badge'],
    components: ['Badge'],
    reason: '数を添えるのは Badge。状態の名前を出すなら StatusBadge。',
  },
  {
    id: 'kpi',
    intent: '数値（KPI）を目立たせて見せたい',
    keywords: [
      '数値',
      'KPI',
      '売上',
      '集計',
      '指標',
      'ダッシュボード',
      '件数',
      'stat',
    ],
    components: ['StatCard', 'AnimatedNumber'],
    reason:
      '数値 1 つが主役のカード。値の変化を伝えたいなら AnimatedNumber を併用。',
  },
  {
    id: 'loading-screen',
    intent: '読み込み中であることを示したい',
    keywords: [
      '読み込み',
      'ロード中',
      '待ち',
      'スケルトン',
      'くるくる',
      'loading',
      'spinner',
    ],
    components: ['Skeleton', 'PageLoading', 'Progress'],
    reason:
      '形が分かっているなら Skeleton（がたつきを防ぐ）。画面全体なら PageLoading。',
  },
  {
    id: 'empty',
    intent: '一覧が 0 件のときに、次の行動を案内したい',
    keywords: ['0件', '空', 'データなし', '何もない', '見つからない', 'empty'],
    components: ['EmptyState'],
    reason: '「壊れた」のか「まだ無い」のかを区別して伝え、次の一手を置く。',
  },
  {
    id: 'error-screen',
    intent: '画面が開けない・見つからないときの表示を出したい',
    keywords: [
      '404',
      'エラー画面',
      '見つかりません',
      '失敗',
      'クラッシュ',
      'not found',
      'error',
    ],
    components: ['NotFoundView', 'PageErrorBoundary'],
    reason:
      'URL 違いは NotFoundView。描画の失敗は PageErrorBoundary で受け止める。',
  },
  {
    id: 'steps',
    intent: '手順を段階に分けて進めさせたい',
    keywords: [
      '手順',
      'ステップ',
      'ウィザード',
      '進捗',
      '段階',
      '申し込み',
      'step',
      'wizard',
    ],
    components: ['Stepper', 'Progress'],
    reason: '今どこにいて、あと何段あるかを示す。3〜5 段が目安。',
  },
  {
    id: 'switch-view',
    intent: '同じ場所で、内容を切り替えて見せたい',
    keywords: ['タブ', '切り替え', '表示切替', '期間', 'ビュー', 'tab'],
    components: ['Tabs', 'ToggleButton', 'ButtonGroup'],
    reason:
      '内容がまるごと変わるなら Tabs。同じ内容の見せ方を変えるだけなら ToggleButton。',
  },
  {
    id: 'collapse',
    intent: '長い内容を畳んで、必要なときだけ開かせたい',
    keywords: ['畳む', '折りたたみ', '開閉', 'FAQ', '詳細', 'accordion'],
    components: ['Accordion'],
    reason: '見出しだけで内容が推測できる場合に使う。必須の情報は畳まない。',
  },
  {
    id: 'explain-hover',
    intent: '用語や操作の補足を、邪魔にならない形で添えたい',
    keywords: ['補足', 'ヘルプ', '説明', 'ホバー', 'ヒント', 'tooltip', 'help'],
    components: ['Tooltip', 'CustomTooltip'],
    reason: '読まなくても操作できる補足にだけ使う。必須の説明は本文に書く。',
  },
  {
    id: 'page-frame',
    intent: 'サイドバー付きの画面の骨組みを作りたい',
    keywords: [
      'レイアウト',
      'サイドバー',
      'ナビ',
      'メニュー',
      '骨組み',
      'ヘッダー',
      'layout',
    ],
    components: ['Layout', 'SideNav', 'Header'],
    reason:
      'LayoutWithSidebar に menuItems を渡せば、開閉・モバイル対応まで揃う。',
  },
  {
    id: 'where-am-i',
    intent: '今いる場所と、上の階層への戻り道を示したい',
    keywords: ['現在地', '階層', '戻る', 'パンくず', 'breadcrumb'],
    components: ['Breadcrumbs'],
    reason: '階層が 3 段以上あるときに使う。2 段なら戻るリンクで足りる。',
  },
  {
    id: 'page-title',
    intent: '画面や区切りの見出しを置きたい',
    keywords: ['見出し', 'タイトル', '題', 'セクション', 'heading', 'title'],
    components: ['Text'],
    reason:
      'PageTitle / PageHeader / SectionTitle で見出しの階層と余白を揃える。',
  },
  {
    id: 'group-content',
    intent: '関連する情報をひとまとまりにして見せたい',
    keywords: ['カード', 'まとめる', '囲む', 'パネル', '枠', 'card'],
    components: ['Card', 'Paper', 'ServiceCard'],
    reason:
      '囲むのは、まとまりを示す必要があるときだけ。入れ子のカードは避ける。',
  },
  {
    id: 'show-person',
    intent: '人やアカウントを示したい',
    keywords: [
      'ユーザー',
      '人',
      'アイコン',
      '担当者',
      'プロフィール',
      'アバター',
      'avatar',
    ],
    components: ['UserAvatar'],
    reason: '画像が無いときは頭文字で代替する。名前を併記すると誤認が減る。',
  },
  {
    id: 'show-map',
    intent: '地図の上に位置や経路を見せたい',
    keywords: ['地図', 'マップ', '位置', '経路', 'ルート', 'map'],
    components: ['MapLibre', 'Map3D'],
    // 方針: 地図の既定は平面（真上）。立体は量を比べるときだけで、見た目のためには使わない
    reason:
      '位置と経路は MapLibre（真上から見る平面）。地点ごとの量を柱で比べたいときだけ Map3D を使い、既定は平面のまま立体は使う人が選ぶ。高さは必ず量を表し、数値を添える。建物や地形の見た目のために立体にしない。',
  },
  {
    id: 'resize-panels',
    intent: '並んだパネルの幅を、利用者に調整させたい',
    keywords: ['幅', 'リサイズ', 'ドラッグ', '分割', 'ペイン', 'resize'],
    components: ['ResizableDivider'],
    reason: 'ドラッグで幅を変える区切り線。最小幅を必ず決める。',
  },
  {
    id: 'simple-list',
    intent: '項目を縦に並べて、選ばせたり見せたりしたい',
    keywords: [
      'リスト',
      '項目',
      '並べる',
      '縦',
      'メニュー項目',
      '箇条書き',
      'list',
    ],
    components: ['List'],
    reason: '列が 1 つで足りるなら List。列を比べる必要があるなら Table。',
  },
  {
    id: 'ask-help',
    intent: '使い方をその場で質問できる窓口を置きたい',
    keywords: [
      '質問',
      'チャット',
      '問い合わせ',
      'サポート',
      'AI',
      '相談',
      'chat',
    ],
    components: ['ChatSupport'],
    reason:
      'Storybook 専用。FAQ の検索はオフラインでも動き、AI があれば回答を補う。',
  },
  {
    id: 'compare-quantity-3d',
    intent:
      '行 × 列の量（担当者 × 週の負荷、発地 × 着地の件数など）を見比べたい',
    keywords: [
      '行列',
      '負荷',
      'ヒートマップ',
      '立体',
      '柱',
      '3D',
      'OD',
      '担当者別',
      '見比べ',
    ],
    components: ['Columns3D', 'Map3D', 'SceneObjectList'],
    reason:
      'Columns3D。既定は平面（色の行列）で、立体は使う人が選ぶ。高さには必ず数値の名札と表が付く。地点ごとの量なら Map3D。単系列の時系列は立体にせず 2D の棒・折れ線にする。',
  },
  {
    id: 'show-shape-arrangement',
    intent: '荷台やコンテナの中に、荷物がどう積まれているかを見せたい',
    keywords: [
      '積み付け',
      '積載',
      '荷台',
      'コンテナ',
      '配置',
      '荷物',
      '形',
      'container',
    ],
    components: ['ContainerView3D'],
    reason:
      'ContainerView3D。形と配置は平面図・立体・表で同じ情報を持つ。編集はドラッグだけでなく、キーボードの MoveMode と数値入力でもできる。',
  },
  {
    id: 'show-progress-journey',
    intent: '配達や配送が、いまどこまで進んだかを道のりで見せたい',
    keywords: [
      '道のり',
      '進み具合',
      '配達',
      '追跡',
      'あと何分',
      'どこまで',
      'トラッキング',
      'journey',
    ],
    components: ['JourneyScene', 'Stepper'],
    reason:
      'JourneyScene。既定は SVG と CSS の遠近で、allowWebGL のときだけ tier・画面内・idle を確かめて立体を遅延読み込みする。段階を手順として示すだけなら Stepper。',
  },
  {
    id: 'brand-atmosphere',
    intent: '空の状態・404・LP のヒーローに、奥行きのある世界観の絵を添えたい',
    keywords: [
      '世界観',
      '奥行き',
      '装飾',
      '意匠',
      'ヒーロー',
      '添え絵',
      '浮く',
      'decor',
    ],
    components: ['DepthStack', 'DecorStage', 'DepthCard'],
    reason:
      '意匠は CSS 3D の DepthStack（静止画にも戻る）。WebGL の DecorStage は LP のヒーローだけ。カードを浅く浮かせるなら DepthCard。意匠は情報・状態色・文字を持たず、1 画面 1 つだけ置く。',
  },
  {
    id: 'view-controls',
    intent: '立体や地図の視点（回転・傾き・ズーム・リセット）を操作させたい',
    keywords: [
      '視点',
      '回転',
      '傾き',
      'ズーム',
      'リセット',
      'カメラ',
      '表示の切り替え',
      '平面と立体',
      '3D 設定',
    ],
    components: [
      'ViewControls',
      'ViewModeToggle',
      'SpatialPreferences',
      'SceneObjectList',
    ],
    reason:
      '視点のボタンは ViewControls（ジェスチャーとキー操作の代わり。NavigationControl は置かない）。平面 / 立体 / 表の切り替えは ViewModeToggle。動きと品質の設定は SpatialPreferences。',
  },
]
