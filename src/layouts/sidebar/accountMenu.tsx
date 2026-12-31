import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  Avatar,
  Box,
  ButtonBase,
  ListItemIcon,
  Menu,
  MenuItem,
  Typography,
  type MenuProps,
} from '@mui/material'
import { useId, useState } from 'react'

import { touchTargets } from '@/themes/breakpoints'
import { motionOf } from '@/themes/motion'
import { COARSE_POINTER_QUERY } from '@/themes/touchTarget'

import type { AccountMenuItem } from './types'

export type AccountMenuProps = {
  userName?: string
  userEmail?: string
  /** サイドバーが広がっているか。畳んでいる間は顔写真だけを出す */
  isOpen?: boolean
  menuItems?: AccountMenuItem[]
}

type Placement = Pick<MenuProps, 'anchorOrigin' | 'transformOrigin'>

/** ボタンは画面の左下にあるので、開いた形では真上へ左端を揃えて出す */
const ABOVE_BUTTON: Placement = {
  anchorOrigin: { vertical: 'top', horizontal: 'left' },
  transformOrigin: { vertical: 'bottom', horizontal: 'left' },
}

/** アイコンだけの細い列では、列に重ねず右隣へ下端を揃えて出す */
const BESIDE_RAIL: Placement = {
  anchorOrigin: { vertical: 'bottom', horizontal: 'right' },
  transformOrigin: { vertical: 'bottom', horizontal: 'left' },
}

export const AccountMenu = ({
  userName = 'ユーザー名',
  userEmail = 'user@example.com',
  menuItems = [],
  isOpen = true,
}: AccountMenuProps) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const isMenuOpen = anchorEl !== null
  const buttonId = useId()
  const menuId = useId()

  const closeMenu = () => setAnchorEl(null)

  const selectItem = (item: AccountMenuItem) => {
    closeMenu()
    item.onClick()
  }

  return (
    <Box sx={{ width: '100%' }}>
      <ButtonBase
        id={buttonId}
        onClick={(event) => setAnchorEl(event.currentTarget)}
        aria-haspopup='menu'
        aria-expanded={isMenuOpen}
        aria-controls={isMenuOpen ? menuId : undefined}
        // 細い列では頭文字しか見えないので、名前を補う
        aria-label={isOpen ? undefined : userName}
        sx={{
          width: '100%',
          p: 1,
          gap: 1,
          justifyContent: isOpen ? 'flex-start' : 'center',
          borderRadius: 1,
          transition: motionOf(['background-color'], 'micro'),
          '&:hover': { backgroundColor: 'action.hover' },
          [COARSE_POINTER_QUERY]: { minHeight: touchTargets.minimum },
        }}>
        <Avatar aria-hidden sx={{ width: 32, height: 32 }}>
          {userName.charAt(0).toUpperCase()}
        </Avatar>
        {isOpen && (
          <>
            <Box
              component='span'
              sx={{ flex: 1, minWidth: 0, ml: 1, textAlign: 'left' }}>
              <Typography
                component='span'
                variant='body2'
                noWrap
                sx={{
                  display: 'block',
                  lineHeight: 1.2,
                  color: 'text.primary',
                }}>
                {userName}
              </Typography>
              <Typography
                component='span'
                variant='caption'
                noWrap
                sx={{
                  display: 'block',
                  lineHeight: 1.2,
                  color: 'text.secondary',
                }}>
                {userEmail}
              </Typography>
            </Box>
            <ExpandMoreIcon
              fontSize='small'
              sx={{
                color: 'action.active',
                transition: motionOf(['transform'], 'short'),
                transform: isMenuOpen ? 'rotate(180deg)' : 'none',
              }}
            />
          </>
        )}
      </ButtonBase>

      <Menu
        id={menuId}
        anchorEl={anchorEl}
        open={isMenuOpen}
        onClose={closeMenu}
        {...(isOpen ? ABOVE_BUTTON : BESIDE_RAIL)}
        slotProps={{
          list: { 'aria-labelledby': buttonId },
          // ボタンとの間を空け、どちらの面か見分けられるようにする
          paper: { sx: isOpen ? { mt: -1, minWidth: 180 } : { ml: 1 } },
        }}>
        {menuItems.map((item) => (
          <MenuItem key={item.id} onClick={() => selectItem(item)}>
            <ListItemIcon
              sx={{ '& svg': { width: '1.25rem', height: '1.25rem' } }}>
              {item.icon}
            </ListItemIcon>
            {item.label}
          </MenuItem>
        ))}
      </Menu>
    </Box>
  )
}
