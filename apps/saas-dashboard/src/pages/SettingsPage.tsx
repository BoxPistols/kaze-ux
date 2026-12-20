import CalendarMonthIcon from '@mui/icons-material/CalendarMonth'
import DarkModeIcon from '@mui/icons-material/DarkMode'
import PersonIcon from '@mui/icons-material/Person'
import SettingsIcon from '@mui/icons-material/Settings'
import TuneIcon from '@mui/icons-material/Tune'
import ViewInArIcon from '@mui/icons-material/ViewInAr'
import { Box, Grid, Tab, Tabs, Typography } from '@mui/material'
import { useState } from 'react'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { SpatialPreferences } from '@/components/spatial/core'
import { CustomAccordion } from '@/components/ui/accordion'
import { UserAvatar } from '@/components/ui/avatar'
import { SaveButton } from '@/components/ui/button/saveButton'
import { WeekStartSelector } from '@/components/ui/calendar/WeekStartSelector'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/text'
import { ThemeToggle } from '@/components/ui/themeToggle'
import { toast } from '@/components/ui/toast'
import { useDsMessages } from '@/locale'

export const SettingsPage = () => {
  const [tabValue, setTabValue] = useState(0)
  const [name, setName] = useState('Takeshi Yamada')
  const [email, setEmail] = useState('takeshi@example.com')
  const [company, setCompany] = useState('Kaze Technologies')
  const [language, setLanguage] = useState('en')
  const [timezone, setTimezone] = useState('Asia/Tokyo')
  // 3D と動きの設定の見出しは DS の文言（DsLocaleProvider の言語）から引く
  const spatialT = useDsMessages().spatial.preferences

  const handleSave = () => {
    toast.success('Settings saved successfully')
  }

  const sectionIcon = (
    icon: React.ReactNode,
    color: string,
    bgColor: string
  ) => (
    <Box
      sx={{
        width: 36,
        height: 36,
        borderRadius: 1.5,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: bgColor,
        color,
        flexShrink: 0,
      }}>
      {icon}
    </Box>
  )

  const generalTab = (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, md: 6 }}>
        <Card>
          <CardHeader>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              {sectionIcon(
                <PersonIcon fontSize='small' aria-hidden='true' />,
                'primary.textContrast',
                'rgba(38, 66, 190, 0.08)'
              )}
              <CardTitle component='h2' className='text-base'>
                Profile
              </CardTitle>
            </Box>
          </CardHeader>
          <CardContent>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                mb: 3,
                p: 2,
                borderRadius: 2,
                bgcolor: 'action.hover',
              }}>
              <UserAvatar name={name} size='medium' color='primary' />
              <Box>
                <Typography variant='body2' sx={{ fontWeight: 700 }}>
                  {name}
                </Typography>
                <Typography variant='caption' color='text.secondary'>
                  {email}
                </Typography>
              </Box>
            </Box>
            <Grid container spacing={2}>
              <Grid size={12}>
                <CustomTextField
                  label='Full Name'
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  fullWidth
                />
              </Grid>
              <Grid size={12}>
                <CustomTextField
                  label='Email'
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  fullWidth
                  type='email'
                />
              </Grid>
              <Grid size={12}>
                <CustomTextField
                  label='Company'
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  fullWidth
                />
              </Grid>
              <Grid size={12}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <SaveButton onClick={handleSave} label='Save Profile' />
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      <Grid size={{ xs: 12, md: 6 }}>
        <Card>
          <CardHeader>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              {sectionIcon(
                <TuneIcon fontSize='small' aria-hidden='true' />,
                'info.textContrast',
                'rgba(29, 175, 194, 0.08)'
              )}
              <CardTitle component='h2' className='text-base'>
                Preferences
              </CardTitle>
            </Box>
          </CardHeader>
          <CardContent>
            <Grid container spacing={2}>
              <Grid size={12}>
                <CustomSelect
                  label='Language'
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as string)}
                  options={[
                    { value: 'en', label: 'English' },
                    { value: 'ja', label: 'Japanese' },
                  ]}
                  fullWidth
                />
              </Grid>
              <Grid size={12}>
                <CustomSelect
                  label='Timezone'
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value as string)}
                  options={[
                    { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
                    {
                      value: 'America/New_York',
                      label: 'America/New_York (EST)',
                    },
                    { value: 'Europe/London', label: 'Europe/London (GMT)' },
                  ]}
                  fullWidth
                />
              </Grid>
              <Grid size={12}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <SaveButton onClick={handleSave} label='Save Preferences' />
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  )

  const appearanceTab = (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, md: 6 }}>
        <Card>
          <CardHeader>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              {sectionIcon(
                <DarkModeIcon fontSize='small' aria-hidden='true' />,
                'warning.textContrast',
                'rgba(235, 129, 23, 0.08)'
              )}
              <CardTitle component='h2' className='text-base'>
                Theme
              </CardTitle>
            </Box>
          </CardHeader>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Typography variant='body2'>Dark Mode</Typography>
              <ThemeToggle />
            </Box>
          </CardContent>
        </Card>
      </Grid>

      <Grid size={{ xs: 12, md: 6 }}>
        <Card>
          <CardHeader>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              {sectionIcon(
                <CalendarMonthIcon fontSize='small' aria-hidden='true' />,
                'success.textContrast',
                'rgba(70, 171, 74, 0.08)'
              )}
              <CardTitle component='h2' className='text-base'>
                Calendar
              </CardTitle>
            </Box>
          </CardHeader>
          <CardContent>
            <WeekStartSelector
              label='Week Start Day'
              description='Choose which day the week starts on.'
            />
          </CardContent>
        </Card>
      </Grid>

      {/* 動きを減らす・立体表示の品質。地図の柱と負荷の山の表示に効く */}
      <Grid size={{ xs: 12, md: 6 }}>
        <Card>
          <CardHeader>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              {sectionIcon(
                <ViewInArIcon fontSize='small' aria-hidden='true' />,
                'primary.textContrast',
                'action.hover'
              )}
              <CardTitle component='h2' className='text-base'>
                {spatialT.title}
              </CardTitle>
            </Box>
          </CardHeader>
          <CardContent>
            <SpatialPreferences showTitle={false} />
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  )

  const advancedTab = (
    <Card>
      <CardHeader>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          {sectionIcon(
            <SettingsIcon fontSize='small' aria-hidden='true' />,
            'error.textContrast',
            'rgba(218, 55, 55, 0.08)'
          )}
          <CardTitle component='h2' className='text-base'>
            Advanced Settings
          </CardTitle>
        </Box>
      </CardHeader>
      <CardContent className='p-0'>
        <CustomAccordion
          summary={
            <Typography variant='body2' sx={{ fontWeight: 400 }}>
              API Settings
            </Typography>
          }
          details={
            <Box sx={{ p: 2 }}>
              <CustomTextField
                label='API Key'
                value='sk-demo-xxxxx-xxxxx'
                fullWidth
                disabled
              />
              <Typography
                variant='caption'
                color='text.secondary'
                sx={{ mt: 1, display: 'block' }}>
                Your API key for external integrations.
              </Typography>
            </Box>
          }
        />
        <CustomAccordion
          summary={
            <Typography variant='body2' sx={{ fontWeight: 400 }}>
              Webhook Settings
            </Typography>
          }
          details={
            <Box sx={{ p: 2 }}>
              <CustomTextField
                label='Webhook URL'
                value=''
                fullWidth
                placeholder='https://your-app.com/webhook'
              />
            </Box>
          }
        />
        <CustomAccordion
          summary={
            <Typography variant='body2' sx={{ fontWeight: 400 }}>
              Data Export
            </Typography>
          }
          details={
            <Box sx={{ p: 2 }}>
              <Typography variant='body2' color='text.secondary'>
                Export all your data in JSON or CSV format.
              </Typography>
              <Box sx={{ mt: 2 }}>
                <SaveButton
                  onClick={() => toast.info('Exporting data...')}
                  label='Export Data'
                />
              </Box>
            </Box>
          }
        />
        <CustomAccordion
          summary={
            <Typography
              variant='body2'
              sx={{ fontWeight: 400, color: 'error.textContrast' }}>
              Danger Zone
            </Typography>
          }
          details={
            <Box sx={{ p: 2 }}>
              <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
                Permanently delete your account and all associated data.
              </Typography>
              <SaveButton
                onClick={() =>
                  toast.error('This is a demo - account not deleted')
                }
                label='Delete Account'
              />
            </Box>
          }
        />
      </CardContent>
    </Card>
  )

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title='Settings'
        subtitle='Manage your account and application preferences.'
      />

      <Tabs
        value={tabValue}
        onChange={(_e, v) => setTabValue(v)}
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}>
        <Tab label='General' />
        <Tab label='Appearance' />
        <Tab label='Advanced' />
      </Tabs>

      {tabValue === 0 && generalTab}
      {tabValue === 1 && appearanceTab}
      {tabValue === 2 && advancedTab}
    </Box>
  )
}
