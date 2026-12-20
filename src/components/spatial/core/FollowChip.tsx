import MyLocationIcon from '@mui/icons-material/MyLocation'
import NearMeOutlinedIcon from '@mui/icons-material/NearMeOutlined'

import { CustomChip } from '@/components/ui/chip'
import { useDsMessages } from '@/locale/DsLocaleProvider'

export interface FollowChipProps {
  /** 追う対象の名前 */
  label: string
  following: boolean
  onStart: () => void
  onStop: () => void
  disabled?: boolean
}

/**
 * 追従の状態と切り替え。追従中は「◯◯を追跡中」、止まっていれば「◯◯を追う」。
 * 押すたびに切り替わり、状態は aria-pressed で伝える。
 * パンで追従が止まったとき、再開の手段がここに残る。
 */
export const FollowChip = ({
  label,
  following,
  onStart,
  onStop,
  disabled = false,
}: FollowChipProps) => {
  const t = useDsMessages().spatial.follow
  return (
    <CustomChip
      size='small'
      clickable
      disabled={disabled}
      color={following ? 'primary' : 'default'}
      variant={following ? 'filled' : 'outlined'}
      icon={following ? <MyLocationIcon /> : <NearMeOutlinedIcon />}
      label={following ? t.following(label) : t.start(label)}
      aria-pressed={following}
      onClick={following ? onStop : onStart}
    />
  )
}
