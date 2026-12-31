import { Box, Button, MenuItem, Select, Typography } from '@mui/material'
import { useEffect, useId, useMemo, useRef, type ReactElement } from 'react'

import { clampPage, getPageRange } from './pageRange'

type PaginationRenderProps<T> = {
  /** 現在のページのアイテム */
  pageItems: T[]
  /** 全アイテム数 */
  totalItemsCount: number
}

export type PaginationProps<T> = {
  /** 全アイテム配列 */
  items: T[]
  /** 現在のページ番号（1始まり） */
  currentPage: number
  /** 1ページあたりの表示件数 */
  pageSize: number
  /** ページ変更時のコールバック */
  onPageChange: (page: number) => void
  /** ページサイズ変更時のコールバック */
  onPageSizeChange: (size: number) => void
  /** ページサイズ選択肢 */
  pageSizeOptions?: number[]
  /** レンダー関数（pageItemsを受け取ってテーブルなどを表示） */
  children: (args: PaginationRenderProps<T>) => ReactElement
}

type PageSizePickerProps = {
  value: number
  options: number[]
  onPick: (size: number) => void
}

/** 1 ページに出す件数を選ぶ欄。見出しと欄を結び、欄の名前として読ませる */
const PageSizePicker = ({ value, options, onPick }: PageSizePickerProps) => {
  const headingId = useId()
  return (
    <>
      <Typography variant='body2' id={headingId}>
        表示件数:
      </Typography>
      <Select
        size='small'
        value={value}
        labelId={headingId}
        // id が無いと、読み上げる名前に今の件数が入らない
        id={`${headingId}-value`}
        sx={{ height: 32 }}
        onChange={({ target }) => onPick(Number(target.value))}>
        {options.map((count) => (
          <MenuItem key={count} value={count}>
            {count}件
          </MenuItem>
        ))}
      </Select>
    </>
  )
}

/**
 * ページネーションコンポーネント
 * テーブルやリストのページング処理を提供
 */
export const Pagination = <T,>({
  items,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [20, 50, 100],
  children,
}: PaginationProps<T>) => {
  const totalItemsCount = items.length
  const totalPages = Math.max(1, Math.ceil(totalItemsCount / pageSize))
  // 件数が減った直後は、親の currentPage が最後のページを超えていることがある
  const page = clampPage(currentPage, totalPages)
  const firstIndex = (page - 1) * pageSize
  const lastIndex = Math.min(firstIndex + pageSize, totalItemsCount)

  const pageItems = useMemo(
    () => items.slice(firstIndex, lastIndex),
    [items, firstIndex, lastIndex]
  )

  // 絞り込みなどで件数が変わったら先頭のページへ戻す
  const knownItemsCount = useRef(totalItemsCount)
  useEffect(() => {
    if (knownItemsCount.current === totalItemsCount) return
    knownItemsCount.current = totalItemsCount
    onPageChange(1)
  }, [totalItemsCount, onPageChange])

  return (
    <>
      {children({ pageItems, totalItemsCount })}

      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          mt: 2,
        }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Typography variant='body2'>
            {totalItemsCount === 0
              ? '0 / 0 件'
              : `${firstIndex + 1} - ${lastIndex} / ${totalItemsCount} 件`}
          </Typography>
          <PageSizePicker
            value={pageSize}
            options={pageSizeOptions}
            onPick={onPageSizeChange}
          />
        </Box>

        <Box
          component='nav'
          aria-label='ページ送り'
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1,
          }}>
          <Button
            variant='outlined'
            size='small'
            onClick={() => onPageChange(page - 1)}
            disabled={page === 1}>
            前へ
          </Button>
          {getPageRange(page, totalPages).map((item) =>
            typeof item === 'number' ? (
              <Button
                key={item}
                variant={item === page ? 'contained' : 'outlined'}
                size='small'
                aria-current={item === page ? 'page' : undefined}
                onClick={() => onPageChange(item)}
                sx={{ minWidth: 40 }}>
                {item}
              </Button>
            ) : (
              <Typography
                key={item}
                variant='body2'
                aria-hidden='true'
                sx={{ px: 1.5 }}>
                ...
              </Typography>
            )
          )}
          <Button
            variant='outlined'
            size='small'
            onClick={() => onPageChange(page + 1)}
            disabled={page === totalPages}>
            次へ
          </Button>
        </Box>
      </Box>
    </>
  )
}
