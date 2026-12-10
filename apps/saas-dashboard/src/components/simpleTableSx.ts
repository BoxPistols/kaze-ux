import type { SxProps, Theme } from '@mui/material'

/**
 * 区画の中に敷く素の表の見た目。並べ替えもページ送りも要らない
 * 5〜10 行の表に使う（要るなら ResourceTable / DataGrid を使う）。
 */
export const SIMPLE_TABLE_SX: SxProps<Theme> = {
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
    py: 3,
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
}
