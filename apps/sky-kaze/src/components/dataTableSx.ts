/**
 * 区画の中に敷く素の表の見た目。
 *
 * 配車担当は表を上から読んで例外を探すので、行の高さを抑えて一度に
 * 見える行数を増やす。数値の列は `.num` を付けて右寄せ・等幅数字にする
 */
export const DATA_TABLE_SX = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 14,
  '& th': {
    textAlign: 'left',
    fontSize: 12,
    fontWeight: 700,
    color: 'text.secondary',
    whiteSpace: 'nowrap',
    px: 3,
    py: 2,
    borderBottom: 1,
    borderColor: 'divider',
  },
  '& td': {
    px: 3,
    py: 2.5,
    borderBottom: 1,
    borderColor: 'divider',
    verticalAlign: 'middle',
  },
  // 端の列だけ区画の余白に揃える
  '& th:first-of-type, & td:first-of-type': { pl: 5 },
  '& th:last-of-type, & td:last-of-type': { pr: 5 },
  '& tbody tr:last-of-type td': { borderBottom: 0 },
  '& tbody tr:hover': { bgcolor: 'action.hover' },
  '& .num': { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  '& .nowrap': { whiteSpace: 'nowrap' },
  '& .sub': { display: 'block', fontSize: 13, color: 'text.secondary' },
} as const

/** 追跡番号など、桁を見比べる識別子。等幅フォントに替えず数字だけ揃える */
export const IDENTIFIER_SX = {
  fontWeight: 700,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
} as const
