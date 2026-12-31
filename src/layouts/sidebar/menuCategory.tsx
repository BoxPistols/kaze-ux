import { Box, List, Typography } from '@mui/material'
import { useId } from 'react'

import { MenuItemButton } from './menuItemButton'
import { isCurrentPath } from './utils'

import type { MenuItem } from './types'

type MenuCategoryProps = {
  /** カテゴリ名。サイドバーが開いている間だけ見出しに出す */
  category: string
  /** カテゴリに属する項目 */
  items: MenuItem[]
  /** サイドバーが開いているか */
  isOpen: boolean
  /** リンクを選んだときに呼ぶ */
  onClose: () => void
  /** 下位を出している項目（id → true） */
  expandedItems: Record<string, boolean>
  /** 下位の開閉を切り替えるときに呼ぶ */
  onToggleExpanded: (itemId: string) => void
  /** 現在のパス */
  pathname: string
}

type MenuEntryProps = Omit<MenuCategoryProps, 'category' | 'items'> & {
  item: MenuItem
}

/** 1 項目と、その下位の一覧。下位は 1 段だけ出す */
const MenuEntry = ({ item, ...shared }: MenuEntryProps) => {
  const { isOpen, onClose, expandedItems, onToggleExpanded, pathname } = shared
  const submenuId = useId()
  const submenu = item.children ?? []
  const isExpanded =
    submenu.length > 0 && isOpen && Boolean(expandedItems[item.id])

  const common = { isOpen, onClose, onToggleExpanded }

  return (
    <MenuItemButton
      {...common}
      item={item}
      isActive={isCurrentPath(pathname, item.href)}
      isCurrentPage={pathname === item.href}
      hasChildren={submenu.length > 0}
      isExpanded={isExpanded}
      submenuId={isExpanded ? submenuId : undefined}>
      {isExpanded && (
        <List
          id={submenuId}
          aria-label={item.label}
          disablePadding
          // 親の項目も下に同じ間隔を持つので、最後の項目の分は重ねない
          sx={{ pl: 4, pt: 0.5, '& > li:last-of-type': { mb: 0 } }}>
          {submenu.map((child) => (
            <MenuItemButton
              key={child.id}
              {...common}
              item={child}
              isActive={isCurrentPath(pathname, child.href)}
              isCurrentPage={pathname === child.href}
              hasChildren={false}
              isExpanded={false}
            />
          ))}
        </List>
      )}
    </MenuItemButton>
  )
}

/** カテゴリの見出しと、その項目の一覧 */
export const MenuCategory = ({
  category,
  items,
  ...entryProps
}: MenuCategoryProps) => {
  const headingId = useId()
  const { isOpen } = entryProps

  return (
    <Box>
      {isOpen && (
        <Typography
          id={headingId}
          component='span'
          variant='caption'
          sx={{
            display: 'block',
            px: 2.5,
            pt: 4,
            pb: 1,
            color: 'text.secondary',
            fontWeight: 700,
          }}>
          {category}
        </Typography>
      )}
      {/* 細い列では見出しが無いので、分け目が伝わるよう名前だけ付ける */}
      <List
        disablePadding
        {...(isOpen
          ? { 'aria-labelledby': headingId }
          : { 'aria-label': category })}>
        {items.map((item) => (
          <MenuEntry key={item.id} item={item} {...entryProps} />
        ))}
      </List>
    </Box>
  )
}
