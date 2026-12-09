import { CustomChip } from '@/components/ui/chip'

export interface FilterChipProps {
  label: string
  selected: boolean
  onClick: () => void
}

/**
 * 絞り込みの切り替え。
 *
 * 選択中はブランド色ではなく墨の塗りにする。緑は「注文する」「カートへ」
 * といった前へ進む操作に取っておき、絞り込みと競わせない。
 * 状態は色だけでなく aria-pressed でも伝える
 */
export const FilterChip = ({ label, selected, onClick }: FilterChipProps) => (
  <CustomChip
    label={label}
    onClick={onClick}
    aria-pressed={selected}
    variant={selected ? 'filled' : 'outlined'}
    sx={{
      flexShrink: 0,
      height: 36,
      px: 1,
      borderRadius: 999,
      fontSize: 14,
      fontWeight: selected ? 700 : 400,
      cursor: 'pointer',
      ...(selected && {
        bgcolor: 'text.primary',
        color: 'background.paper',
        '&:hover': { bgcolor: 'text.primary' },
      }),
    }}
  />
)
