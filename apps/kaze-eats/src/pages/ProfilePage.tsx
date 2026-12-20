import { Box, Typography } from '@mui/material'
import { useState } from 'react'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { SpatialPreferences } from '@/components/spatial/core'
import { UserAvatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/Button'
import { toast } from '@/components/ui/toast'
import { useDsMessages } from '@/locale'

import { Section } from '~/components/Section'
import { account, paymentMethods, savedAddresses } from '~/data/account'

const NOTIFICATION_OPTIONS = [
  { value: 'all', label: 'Order updates and offers' },
  { value: 'orders', label: 'Order updates only' },
  { value: 'none', label: 'Off' },
]

const LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
]

type Details = Pick<typeof account, 'name' | 'email' | 'phone'>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const validate = (details: Details) => ({
  name: details.name.trim() ? '' : 'Enter your name',
  email: EMAIL_PATTERN.test(details.email.trim())
    ? ''
    : 'Enter a valid email address',
})

/** 一覧の 1 行。左に内容、右に補足（既定の印など） */
const ListRow = ({
  title,
  detail,
  note,
  trailing,
}: {
  title: string
  detail: string
  note?: string
  trailing?: string
}) => (
  <Box
    component='li'
    sx={{ display: 'flex', alignItems: 'flex-start', gap: 3, py: 3 }}>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography sx={{ fontSize: 15, fontWeight: 700 }}>{title}</Typography>
      <Typography variant='body2' color='text.secondary'>
        {detail}
      </Typography>
      {note && (
        <Typography variant='body2' color='text.secondary'>
          {note}
        </Typography>
      )}
    </Box>
    {trailing && (
      <Typography variant='body2' color='text.secondary' sx={{ flexShrink: 0 }}>
        {trailing}
      </Typography>
    )}
  </Box>
)

const LIST_SX = {
  listStyle: 'none',
  p: 0,
  m: 0,
  '& > li:first-of-type': { pt: 0 },
  '& > li:last-of-type': { pb: 0 },
  '& > li + li': { borderTop: '1px solid', borderColor: 'divider' },
} as const

export const ProfilePage = () => {
  // 3D と動きの設定の見出しは DS の文言（DsLocaleProvider の言語）から引く
  const spatialT = useDsMessages().spatial.preferences
  const [saved, setSaved] = useState<Details>({
    name: account.name,
    email: account.email,
    phone: account.phone,
  })
  const [draft, setDraft] = useState<Details>(saved)
  const [isEditing, setIsEditing] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [notifications, setNotifications] = useState('all')
  const [language, setLanguage] = useState('en')

  const errors = validate(draft)

  const startEditing = () => {
    setDraft(saved)
    setShowErrors(false)
    setIsEditing(true)
  }

  const handleSave = () => {
    if (errors.name || errors.email) {
      setShowErrors(true)
      return
    }
    setSaved({
      name: draft.name.trim(),
      email: draft.email.trim(),
      phone: draft.phone.trim(),
    })
    setIsEditing(false)
    toast.success('Details updated')
  }

  return (
    <Box
      sx={{
        maxWidth: 720,
        mx: 'auto',
        px: { xs: 4, md: 6 },
        pt: { xs: 4, md: 6 },
        pb: 10,
      }}>
      <Typography
        component='h1'
        sx={{
          fontSize: { xs: 26, md: 32 },
          fontWeight: 700,
          letterSpacing: '-0.02em',
          mb: 5,
        }}>
        Account
      </Typography>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 4, mb: 6 }}>
        <UserAvatar name={saved.name} size='large' />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>
            {saved.name}
          </Typography>
          <Typography variant='body2' color='text.secondary' noWrap>
            {saved.email} · Member since {account.memberSince}
          </Typography>
        </Box>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <Section
          title='Personal details'
          action={
            !isEditing && (
              <Button variant='outline' size='sm' onClick={startEditing}>
                Edit
              </Button>
            )
          }>
          {isEditing ? (
            <Box
              component='form'
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                handleSave()
              }}
              sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <CustomTextField
                label='Full name'
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                error={showErrors && Boolean(errors.name)}
                helperText={showErrors ? errors.name : undefined}
                autoComplete='name'
                required
                fullWidth
              />
              <CustomTextField
                label='Email'
                type='email'
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                error={showErrors && Boolean(errors.email)}
                helperText={showErrors ? errors.email : undefined}
                autoComplete='email'
                required
                fullWidth
              />
              <CustomTextField
                label='Phone'
                type='tel'
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                autoComplete='tel'
                fullWidth
              />
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                <Button
                  type='button'
                  variant='ghost'
                  onClick={() => setIsEditing(false)}>
                  Cancel
                </Button>
                <Button type='submit'>Save changes</Button>
              </Box>
            </Box>
          ) : (
            <Box
              component='dl'
              sx={{
                m: 0,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '160px 1fr' },
                rowGap: { xs: 0, sm: 2 },
                '& dt': { color: 'text.secondary', fontSize: 14 },
                '& dd': { m: 0, mb: { xs: 2, sm: 0 }, fontSize: 14 },
              }}>
              <dt>Full name</dt>
              <dd>{saved.name}</dd>
              <dt>Email</dt>
              <dd>{saved.email}</dd>
              <dt>Phone</dt>
              <dd>{saved.phone || 'Not set'}</dd>
            </Box>
          )}
        </Section>

        <Section title='Saved addresses'>
          <Box component='ul' sx={LIST_SX}>
            {savedAddresses.map((address, index) => (
              <ListRow
                key={address.id}
                title={address.label}
                detail={address.line}
                note={address.note}
                trailing={index === 0 ? 'Default' : undefined}
              />
            ))}
          </Box>
        </Section>

        <Section title='Payment methods'>
          <Box component='ul' sx={LIST_SX}>
            {paymentMethods.map((method, index) => (
              <ListRow
                key={method.id}
                title={method.label}
                detail={method.detail}
                trailing={index === 0 ? 'Default' : undefined}
              />
            ))}
          </Box>
        </Section>

        <Section title='Preferences'>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <CustomSelect
              clearable={false}
              label='Notifications'
              value={notifications}
              onChange={(e) => setNotifications(e.target.value as string)}
              options={NOTIFICATION_OPTIONS}
              fullWidth
            />
            <CustomSelect
              clearable={false}
              label='Language'
              value={language}
              onChange={(e) => setLanguage(e.target.value as string)}
              options={LANGUAGE_OPTIONS}
              fullWidth
            />
          </Box>
        </Section>

        {/* 動きを減らす・立体表示の品質。注文の追跡の道のりと、カードの浮きに効く */}
        <Section title={spatialT.title}>
          <SpatialPreferences showTitle={false} />
        </Section>

        <Box>
          <Button
            variant='outline'
            onClick={() =>
              toast.info('Signing out is not available in this demo')
            }>
            Log out
          </Button>
        </Box>
      </Box>
    </Box>
  )
}
