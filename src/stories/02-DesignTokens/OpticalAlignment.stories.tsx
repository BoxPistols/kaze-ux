import {
  Box,
  Button as MuiButton,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
  MenuList,
  Paper,
  Select,
  Stack,
  Tab,
  Tabs,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import type { ReactNode } from 'react'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { Button } from '@/components/ui/Button'

import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * 文字が部品の見た目の中央に来ているかを、目と機械の両方で確かめる面。
 *
 * MUI は部品ごとに余白・行の高さ・枠の作りが違い、数値が対称でも
 * 字面は中央からずれる（入力欄は修正前で 3.5px 下に寄っていた）。
 * ここに並べた部品を `pnpm check:optical` が画素で測り、1px を超える
 * ずれを止める。
 *
 * - 字は「国」に揃える。濁点や小さい仮名は字面の高さが違い、測定がぶれる
 * - 測る部品には `data-optical` を付ける。名前が検査結果に出る
 */
const meta: Meta = {
  title: 'Design Tokens/Optical Alignment',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          '文字が部品の見た目の中央に来ているかを確かめる面。数値が対称でも字面は中央からずれるため、`pnpm check:optical` がこの面を画素で測り、1px を超えるずれを止める。',
      },
    },
  },
}

export default meta
type Story = StoryObj

/** 字面の高さがそろった字。測定のぶれを抑える */
const OPTICAL_SAMPLE = '国国'

const SIZES = ['small', 'medium', 'large'] as const
const VARIANTS = ['contained', 'outlined', 'text'] as const
const SELECT_OPTIONS = [{ value: 'a', label: OPTICAL_SAMPLE }]

const Section = ({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) => (
  <Paper variant='outlined' sx={{ p: 2 }}>
    <Typography variant='subtitle2' sx={{ mb: 1.5 }}>
      {title}
    </Typography>
    <Stack
      direction='row'
      sx={{ flexWrap: 'wrap', gap: 1.5, alignItems: 'flex-start' }}>
      {children}
    </Stack>
  </Paper>
)

export const Default: Story = {
  render: () => (
    <Stack spacing={2} sx={{ maxWidth: 880 }}>
      <Section title='入力欄'>
        {/* 入力欄は枠（InputBase）を測る。包みに名前を付ける */}
        {(['small', 'medium'] as const).map((size) => (
          <Box
            key={size}
            data-optical={`TextField-${size}`}
            sx={{ width: 200 }}>
            <CustomTextField
              label={`TextField ${size}`}
              size={size}
              defaultValue={OPTICAL_SAMPLE}
            />
          </Box>
        ))}
        <Box data-optical='Select' sx={{ width: 200 }}>
          <CustomSelect
            label='Select'
            options={SELECT_OPTIONS}
            value='a'
            onChange={() => undefined}
          />
        </Box>
        {/* MUI を直接組んだ形。FormControl の size と、表示値の Typography の
            行の高さで、ラベルと文字がずれていた */}
        <Box data-optical='Select-FormControl' sx={{ width: 200 }}>
          <FormControl fullWidth>
            <InputLabel id='optical-select-label'>
              Select（FormControl）
            </InputLabel>
            <Select labelId='optical-select-label' value='' displayEmpty>
              <MenuItem value=''>
                <Typography color='text.secondary'>{OPTICAL_SAMPLE}</Typography>
              </MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Section>

      <Section title='MUI Button'>
        {SIZES.flatMap((size) =>
          VARIANTS.map((variant) => (
            <MuiButton
              key={`${size}-${variant}`}
              size={size}
              variant={variant}
              data-optical={`MuiButton-${size}-${variant}`}>
              {OPTICAL_SAMPLE}
            </MuiButton>
          ))
        )}
      </Section>

      <Section title='Button（CVA）'>
        {(['sm', 'default', 'lg'] as const).map((size) => (
          <Button key={size} size={size} data-optical={`Button-${size}`}>
            {OPTICAL_SAMPLE}
          </Button>
        ))}
        <Button variant='outline' data-optical='Button-outline'>
          {OPTICAL_SAMPLE}
        </Button>
      </Section>

      <Section title='Chip / Tab / ToggleButton / MenuItem'>
        {(['small', 'medium'] as const).flatMap((size) =>
          (['filled', 'outlined'] as const).map((variant) => (
            <Chip
              key={`${size}-${variant}`}
              size={size}
              variant={variant}
              label={OPTICAL_SAMPLE}
              data-optical={`Chip-${size}-${variant}`}
            />
          ))
        )}
        {/* 選択中のタブは下の帯が箱の一部になるので、選択していない側を測る */}
        <Tabs value={0}>
          <Tab label='選択中' />
          <Tab label={OPTICAL_SAMPLE} data-optical='Tab' />
        </Tabs>
        {(['small', 'medium'] as const).map((size) => (
          <ToggleButtonGroup key={size} size={size} value='none'>
            <ToggleButton value='a' data-optical={`ToggleButton-${size}`}>
              {OPTICAL_SAMPLE}
            </ToggleButton>
          </ToggleButtonGroup>
        ))}
        <MenuList>
          <MenuItem data-optical='MenuItem'>{OPTICAL_SAMPLE}</MenuItem>
        </MenuList>
      </Section>
    </Stack>
  ),
}
