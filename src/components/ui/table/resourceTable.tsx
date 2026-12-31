// src/components/ui/table/resourceTable.tsx
// ResourceTableコンポーネント
import AddIcon from '@mui/icons-material/Add'
import SearchIcon from '@mui/icons-material/Search'
import SearchOffIcon from '@mui/icons-material/SearchOff'
import TableRowsIcon from '@mui/icons-material/TableRows'
import { Box, Button, Stack, TextField, Typography } from '@mui/material'
import {
  DataGrid,
  type GridColDef,
  type GridRowParams,
  QuickFilter,
  QuickFilterControl,
  Toolbar,
  type GridRowSelectionModel,
  type GridFilterModel,
  type GridSortModel,
  type GridSlots,
} from '@mui/x-data-grid'

import { useDsMessages } from '@/locale'
import { focusRing } from '@/themes/focus'

// フィルター設定の型
export interface FilterConfig {
  field: string
  value: string | string[]
  operator?: string
}

// カスタムツールバー
interface CustomToolbarProps {
  children?: React.ReactNode
  showQuickFilter?: boolean
  searchPlaceholder?: string
}

const SEARCH_FIELD_WIDTH = 260
/** 検索欄が枠に貼り付かないだけの余白 */
const TOOLBAR_PADDING = 8

const CustomToolbar = ({
  children,
  showQuickFilter = true,
  searchPlaceholder: searchPlaceholderProp,
}: CustomToolbarProps) => {
  const { table } = useDsMessages()
  const searchPlaceholder = searchPlaceholderProp ?? table.search
  return (
    // v8 の検索欄は Toolbar の文脈の中でしか動かない。外側を Box にすると実行時に落ちる
    <Toolbar
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        padding: TOOLBAR_PADDING,
      }}>
      {/* 中身が無いときは置かない（空の箱が検索欄を右へ押しやる） */}
      {children ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {children}
        </Box>
      ) : null}
      {showQuickFilter && (
        // 既定の検索欄は「アイコンだけ」に畳まれ、畳まれた入力欄が 14px 幅の
        // 操作対象として残る。常に開いた欄にして、見つけやすさと寸法を両立する
        // 狭い幅では検索欄を全幅に、広い幅では右端に固定幅で置く
        <Box sx={{ ml: 'auto', width: { xs: '100%', sm: SEARCH_FIELD_WIDTH } }}>
          <QuickFilter expanded>
            <QuickFilterControl
              type='search'
              size='small'
              placeholder={searchPlaceholder}
              style={{ width: '100%' }}
              // 既定の入力欄は ref を props で受ける作り（React 19 前提）で、
              // React 18 では警告が出て ref も届かない。入力要素へ自分で渡す
              // 名前は外枠ではなく入力要素に付ける（外枠に付けても読み上げられない）
              render={({ ref, slotProps, ...fieldProps }) => (
                <TextField
                  {...fieldProps}
                  inputRef={ref}
                  slotProps={{
                    ...slotProps,
                    htmlInput: {
                      ...slotProps?.htmlInput,
                      'aria-label': searchPlaceholder,
                    },
                  }}
                />
              )}
              slotProps={{
                input: {
                  startAdornment: (
                    <SearchIcon fontSize='small' sx={{ mr: 1, opacity: 0.7 }} />
                  ),
                },
              }}
            />
          </QuickFilter>
        </Box>
      )}
    </Toolbar>
  )
}

// データなしオーバーレイ
const NoRowsOverlay = () => {
  const { table } = useDsMessages()
  return (
    <Stack
      height='100%'
      alignItems='center'
      justifyContent='center'
      spacing={2}
      sx={{ py: 8 }}>
      <TableRowsIcon sx={{ fontSize: 48, color: 'text.disabled' }} />
      <Typography variant='body1' color='text.secondary'>
        {table.noRows}
      </Typography>
      <Typography variant='body2' color='text.disabled'>
        {table.noRowsHint}
      </Typography>
    </Stack>
  )
}

// フィルター結果なしオーバーレイ
const NoResultsOverlay = () => {
  const { table } = useDsMessages()
  return (
    <Stack
      height='100%'
      alignItems='center'
      justifyContent='center'
      spacing={2}
      sx={{ py: 8 }}>
      <SearchOffIcon sx={{ fontSize: 48, color: 'text.disabled' }} />
      <Typography variant='body1' color='text.secondary'>
        {table.noResults}
      </Typography>
      <Typography variant='body2' color='text.disabled'>
        {table.noResultsHint}
      </Typography>
    </Stack>
  )
}

export interface ResourceTableProps<T extends { id: string | number }> {
  /** テーブルタイトル */
  title?: string
  /** 新規登録ボタンクリック時のコールバック */
  onAdd?: () => void
  /** 新規登録ボタンのテキスト */
  addButtonText?: string
  /** カラム定義 */
  columns: GridColDef<T>[]
  /** データ行 */
  rows: T[]
  /** フィルター設定 */
  filter?: FilterConfig
  /** フィルターモデル（高度なフィルタリング用） */
  filterModel?: GridFilterModel
  /** フィルターモデル変更時のコールバック */
  onFilterModelChange?: (model: GridFilterModel) => void
  /** ソートモデル */
  sortModel?: GridSortModel
  /** ソートモデル変更時のコールバック */
  onSortModelChange?: (model: GridSortModel) => void
  /** カスタムツールバーの内容 */
  toolbarContent?: React.ReactNode
  /** クイックフィルターを表示 */
  showQuickFilter?: boolean
  /** 検索欄のプレースホルダー。画面の言語に合わせて渡す */
  searchPlaceholder?: string
  /** 非表示カラムID配列 */
  hideColumns?: string[]
  /** 行クリック時のコールバック */
  onRowClick?: (params: GridRowParams<T>) => void
  /** 行のデータを取りに行っている間 true */
  loading?: boolean
  /** 高さ */
  height?: string | number
  /** ページサイズオプション */
  pageSizeOptions?: number[]
  /** 初期ページサイズ */
  initialPageSize?: number
  /** チェックボックス選択 */
  checkboxSelection?: boolean
  /** 選択された行ID */
  selectedRows?: GridRowSelectionModel
  /** 選択変更時のコールバック */
  onSelectionChange?: (ids: GridRowSelectionModel) => void
  /** 密度（コンパクト表示） */
  density?: 'compact' | 'standard' | 'comfortable'
  /** 自動高さ調整 */
  autoHeight?: boolean
  /** カスタムスロット */
  slots?: Partial<GridSlots>
}

export const ResourceTable = <T extends { id: string | number }>({
  title,
  onAdd,
  addButtonText: addButtonTextProp,
  columns,
  rows,
  filter,
  filterModel: externalFilterModel,
  onFilterModelChange,
  sortModel,
  onSortModelChange,
  toolbarContent,
  showQuickFilter = true,
  searchPlaceholder,
  hideColumns = [],
  onRowClick,
  loading = false,
  height = '70vh',
  pageSizeOptions = [20, 50, 100],
  initialPageSize = 20,
  checkboxSelection = false,
  selectedRows,
  onSelectionChange,
  density = 'standard',
  autoHeight = false,
  slots,
}: ResourceTableProps<T>) => {
  const { table } = useDsMessages()
  const addButtonText = addButtonTextProp ?? table.add
  // 非表示カラムの設定
  const columnVisibilityModel = hideColumns.reduce(
    (acc, colId) => {
      acc[colId] = false
      return acc
    },
    {} as Record<string, boolean>
  )

  // フィルターモデル（内部生成またはexternal）
  const filterModelValue = externalFilterModel
    ? externalFilterModel
    : filter
      ? {
          items: [
            {
              field: filter.field,
              operator: filter.operator || 'contains',
              value: Array.isArray(filter.value)
                ? filter.value.join(',')
                : filter.value,
            },
          ],
        }
      : undefined

  // デフォルトスロット
  const defaultSlots: Partial<GridSlots> = {
    toolbar: () => (
      <CustomToolbar
        showQuickFilter={showQuickFilter}
        searchPlaceholder={searchPlaceholder}>
        {toolbarContent}
      </CustomToolbar>
    ),
    noRowsOverlay: NoRowsOverlay,
    noResultsOverlay: NoResultsOverlay,
  }

  return (
    <Box sx={{ width: '100%' }}>
      {/* ヘッダー */}
      {(title || onAdd) && (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            mb: 3,
          }}>
          {title && (
            <Typography variant='h5' fontWeight={700}>
              {title}
            </Typography>
          )}
          {onAdd && (
            <Button variant='contained' startIcon={<AddIcon />} onClick={onAdd}>
              {addButtonText}
            </Button>
          )}
        </Box>
      )}

      {/* DataGrid */}
      <Box sx={{ height: autoHeight ? 'auto' : height, width: '100%' }}>
        <DataGrid
          rows={rows}
          columns={columns}
          loading={loading}
          density={density}
          autoHeight={autoHeight}
          pageSizeOptions={pageSizeOptions}
          initialState={{
            pagination: { paginationModel: { pageSize: initialPageSize } },
            columns: { columnVisibilityModel },
            filter: filterModelValue
              ? { filterModel: filterModelValue }
              : undefined,
            sorting: sortModel ? { sortModel } : undefined,
          }}
          filterModel={externalFilterModel}
          onFilterModelChange={onFilterModelChange}
          sortModel={sortModel}
          onSortModelChange={onSortModelChange}
          // MUI X v8 は slots.toolbar を渡すだけでは描画しない。明示が要る
          showToolbar
          slots={{ ...defaultSlots, ...slots }}
          onRowClick={onRowClick}
          checkboxSelection={checkboxSelection}
          rowSelectionModel={selectedRows}
          onRowSelectionModelChange={(newSelection) => {
            onSelectionChange?.(newSelection)
          }}
          disableRowSelectionOnClick={!checkboxSelection}
          localeText={table.gridLocaleText}
          sx={{
            border: 1,
            borderColor: 'divider',
            borderRadius: 2,
            bgcolor: 'background.paper',
            '& .MuiDataGrid-columnHeaders': {
              bgcolor: (theme) =>
                theme.palette.mode === 'dark' ? 'grey.900' : 'grey.50',
              borderBottom: 1,
              borderColor: 'divider',
            },
            '& .MuiDataGrid-columnHeader': {
              // DataGrid の既定アウトラインは :focus-within に当たる。
              // 消すだけだとキーボード操作で現在地が分からなくなるため、
              // 中の要素がキーボードフォーカスを持つときだけリングを出す
              '&:focus, &:focus-within': { outline: 'none' },
              '&:focus-visible, &:focus-within:has(:focus-visible)':
                focusRing('var(--color-ring)'),
            },
            '& .MuiDataGrid-row': {
              cursor: onRowClick ? 'pointer' : 'default',
              '&:hover': {
                bgcolor: 'action.hover',
              },
              '&.Mui-selected': {
                bgcolor: 'action.selected',
                '&:hover': {
                  bgcolor: 'action.selected',
                },
              },
            },
            '& .MuiDataGrid-cell': {
              display: 'flex',
              alignItems: 'center',
              borderBottom: 1,
              borderColor: 'divider',
              '&:focus, &:focus-within': { outline: 'none' },
              '&:focus-visible, &:focus-within:has(:focus-visible)':
                focusRing('var(--color-ring)'),
            },
            '& .MuiDataGrid-footerContainer': {
              borderTop: 1,
              borderColor: 'divider',
            },
            '& .MuiDataGrid-virtualScroller': {
              bgcolor: 'background.paper',
            },
          }}
        />
      </Box>
    </Box>
  )
}
