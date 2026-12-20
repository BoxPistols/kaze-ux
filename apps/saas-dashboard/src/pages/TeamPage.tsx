import AddIcon from '@mui/icons-material/Add'
import { Box, Grid, Typography } from '@mui/material'
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { Columns3D, type ColumnsCellRef } from '@/components/spatial/columns'
// 意匠は DepthStack だけを直接読む（decor の入口を経由すると静的な import が増える）
import { DepthStack } from '@/components/spatial/decor/DepthStack'
import { UserAvatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/feedback'
import { ActionMenu } from '@/components/ui/menu'
import { PageHeader } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'

import type { StatusMeta } from '~/components/statusMeta'
import type { TeamMember } from '~/data/team'

import { Panel } from '~/components/Panel'
import { StatusBadge } from '~/components/StatusBadge'
import { projects } from '~/data/projects'
import { teamMembers as initialMembers } from '~/data/team'
import { formatDate } from '~/utils/format'
import { useToday } from '~/utils/useToday'
import { workloadMatrix, WORKLOAD_WEEKS } from '~/utils/workload'

type MemberStatus = TeamMember['status']

// 在席は絵を付けず点のままにする。色の点が在席の表し方として広く
// 通じていて、名前の横で小さく読ませたい
const PRESENCE_META: Record<MemberStatus, StatusMeta> = {
  online: { label: 'Online', tone: 'success' },
  busy: { label: 'Busy', tone: 'error' },
  away: { label: 'Away', tone: 'warning' },
  offline: { label: 'Offline', tone: 'neutral' },
}

// 案件は担当者を名前で持っている。表示名を編集しても担当が外れないよう、
// 登録時の名前を ID から引いて突き合わせる。画面で追加したメンバーは
// どの案件にも紐づいていないので、同名でも数えない
const ORIGINAL_NAME_BY_ID = new Map(initialMembers.map((m) => [m.id, m.name]))

/** その人が担当または参加している進行中の案件数 */
const activeProjectCount = (member: Pick<TeamMember, 'id'>) => {
  const name = ORIGINAL_NAME_BY_ID.get(member.id)
  if (!name) return 0
  return projects.filter(
    (p) => p.status === 'active' && (p.owner === name || p.team.includes(name))
  ).length
}

/** 負荷の行列の行。案件と突き合わせる名前は登録時のもの、表示は今の名前 */
const workloadRowsOf = (members: readonly TeamMember[]) =>
  members.flatMap((m) => {
    const name = ORIGINAL_NAME_BY_ID.get(m.id)
    return name ? [{ id: m.id, name, label: m.name }] : []
  })

const TASK_LINK_SX = {
  color: 'text.primary',
  fontWeight: 700,
  textDecoration: 'none',
  '&:hover': { color: 'primary.textContrast', textDecoration: 'underline' },
} as const

const CONTACT_LINK_SX = {
  // 省略記号を保つため block のまま、上下の余白で押せる高さを 32px にする
  display: 'block',
  py: '6px',
  // 親の間隔（4px）の半分まで。これ以上広げると上下のリンクの押せる範囲が重なる
  my: '-2px',
  color: 'text.secondary',
  fontSize: 13,
  textDecoration: 'none',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  '&:hover': { color: 'primary.textContrast', textDecoration: 'underline' },
} as const

const statusOptions: { value: MemberStatus; label: string }[] = [
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'busy', label: 'Busy' },
  { value: 'away', label: 'Away' },
]

const emptyForm = {
  name: '',
  email: '',
  role: '',
  department: '',
  phone: '',
  status: 'online' as MemberStatus,
}

export const TeamPage = () => {
  const [teamList, setTeamList] = useState<TeamMember[]>(initialMembers)
  const [formOpen, setFormOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<TeamMember | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TeamMember | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [selectedCell, setSelectedCell] = useState<ColumnsCellRef | null>(null)
  const today = useToday()

  // 担当者 × 6 週の未完了タスク数。日付が変わったら数え直す
  const workloadRows = useMemo(() => workloadRowsOf(teamList), [teamList])
  const workload = useMemo(
    () => workloadMatrix(projects, workloadRows, dayjs(today)),
    [workloadRows, today]
  )
  const rowLabels = useMemo(
    () => workloadRows.map((r) => r.label),
    [workloadRows]
  )
  const weekLabels = useMemo(
    () => workload.weeks.map((w) => w.label),
    [workload.weeks]
  )
  const overdueTotal = workload.overdue.reduce((sum, n) => sum + n, 0)
  // 行が減った（メンバーを外した）ときに、範囲外の選択を残さない
  const cell =
    selectedCell &&
    selectedCell.row < workloadRows.length &&
    selectedCell.column < workload.weeks.length
      ? selectedCell
      : null
  const cellTasks = cell ? workload.tasks[cell.row][cell.column] : []

  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  const openEdit = (member: TeamMember) => {
    setEditTarget(member)
    setForm({
      name: member.name,
      email: member.email,
      role: member.role,
      department: member.department,
      phone: member.phone,
      status: member.status,
    })
    setFormOpen(true)
  }

  const openDelete = (member: TeamMember) => {
    setDeleteTarget(member)
    setDeleteOpen(true)
  }

  const handleSubmit = () => {
    if (!form.name.trim() || !form.email.trim()) {
      toast.error('Name and email are required')
      return
    }

    if (editTarget) {
      setTeamList((prev) =>
        prev.map((m) => (m.id === editTarget.id ? { ...m, ...form } : m))
      )
      toast.success(`Updated member: ${form.name}`)
    } else {
      const newMember: TeamMember = {
        id: `t${Date.now()}`,
        ...form,
        joinedAt: new Date().toISOString().split('T')[0],
      }
      setTeamList((prev) => [newMember, ...prev])
      toast.success(`Added member: ${form.name}`)
    }
    setFormOpen(false)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      setTeamList((prev) => prev.filter((m) => m.id !== deleteTarget.id))
      toast.success(`Removed member: ${deleteTarget.name}`)
    }
    setDeleteOpen(false)
    setDeleteTarget(null)
  }

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title='Team'
        subtitle={`${teamList.length} members · ${
          teamList.filter((m) => m.status === 'online').length
        } online now`}
        actions={
          <Button variant='default' onClick={openAdd}>
            <AddIcon sx={{ fontSize: 18, mr: 1 }} aria-hidden='true' />
            Add member
          </Button>
        }
      />

      {teamList.length === 0 && (
        <EmptyState
          size='page'
          art={<DepthStack scene='empty' size='page' />}
          title='No team members yet'
          description='Use Add member above to assign projects and see their workload.'
        />
      )}

      <Grid container spacing={4}>
        {teamList.map((member) => {
          const projectCount = activeProjectCount(member)
          return (
            <Grid size={{ xs: 12, sm: 6, lg: 4 }} key={member.id}>
              <Card sx={{ height: '100%' }}>
                <CardContent className='p-5'>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    {/* 在席状況は名前の横の小片で示す。アバターの色を状況で
                        変えると、「赤い人」が誰なのか覚え直すことになる */}
                    <UserAvatar name={member.name} size='medium' />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography
                        component='h2'
                        variant='subtitle1'
                        noWrap
                        sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                        {member.name}
                      </Typography>
                      <Typography variant='body2' color='text.secondary' noWrap>
                        {member.role} · {member.department}
                      </Typography>
                    </Box>
                    <ActionMenu
                      ariaLabel={`Actions for ${member.name}`}
                      items={[
                        {
                          id: 'edit',
                          label: 'Edit',
                          onClick: () => openEdit(member),
                        },
                        {
                          id: 'delete',
                          label: 'Remove',
                          danger: true,
                          onClick: () => openDelete(member),
                        },
                      ]}
                      size='small'
                    />
                  </Box>

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3,
                      mt: 4,
                    }}>
                    <StatusBadge {...PRESENCE_META[member.status]} />
                    <Typography variant='caption' color='text.secondary'>
                      {projectCount === 0
                        ? 'No active projects'
                        : `${projectCount} active ${projectCount === 1 ? 'project' : 'projects'}`}
                    </Typography>
                  </Box>

                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 1,
                      mt: 4,
                      pt: 4,
                      borderTop: 1,
                      borderColor: 'divider',
                    }}>
                    <Box
                      component='a'
                      href={`mailto:${member.email}`}
                      sx={CONTACT_LINK_SX}>
                      {member.email}
                    </Box>
                    <Box
                      component='a'
                      href={`tel:${member.phone}`}
                      sx={CONTACT_LINK_SX}>
                      {member.phone}
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          )
        })}
      </Grid>

      {workloadRows.length > 0 && (
        <Panel
          title='Workload'
          meta={`Open tasks by due week · next ${WORKLOAD_WEEKS} weeks`}
          sx={{ mt: 6 }}>
          <Columns3D
            title='Open tasks per member and week'
            titleComponent='h3'
            rows={rowLabels}
            columns={weekLabels}
            values={workload.values}
            unit=''
            viewId='saas-team-workload'
            selectedCell={cell}
            onSelectCell={setSelectedCell}
          />
          <Typography
            variant='caption'
            color='text.secondary'
            sx={{ display: 'block', mt: 2 }}>
            {overdueTotal > 0
              ? `The first week also counts ${overdueTotal} overdue ${overdueTotal === 1 ? 'task' : 'tasks'}.`
              : 'Overdue tasks are counted in the first week.'}
            {" Choose a cell to list that member's tasks."}
          </Typography>

          {cell && (
            <Box
              component='section'
              aria-labelledby='workload-tasks-heading'
              sx={{ mt: 4, pt: 4, borderTop: 1, borderColor: 'divider' }}>
              <Typography
                id='workload-tasks-heading'
                component='h3'
                variant='subtitle2'
                sx={{ fontWeight: 700 }}>
                {`${rowLabels[cell.row]} · week of ${weekLabels[cell.column]}`}
              </Typography>
              {cellTasks.length === 0 ? (
                <Typography
                  variant='body2'
                  color='text.secondary'
                  sx={{ mt: 1 }}>
                  No open tasks due this week.
                </Typography>
              ) : (
                <Box
                  component='ul'
                  sx={{
                    m: 0,
                    mt: 1,
                    p: 0,
                    listStyle: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1,
                  }}>
                  {cellTasks.map((task) => (
                    <Box component='li' key={task.id}>
                      <Box
                        component={RouterLink}
                        to={`/projects/${task.projectId}`}
                        sx={TASK_LINK_SX}>
                        {task.title}
                      </Box>
                      <Typography
                        variant='body2'
                        color='text.secondary'
                        component='span'>
                        {` · ${task.projectName} · due ${formatDate(task.dueDate)}`}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          )}
        </Panel>
      )}

      <FormDialog
        open={formOpen}
        title={editTarget ? 'Edit Member' : 'Add Member'}
        onSubmit={handleSubmit}
        onCancel={() => setFormOpen(false)}
        submitText={editTarget ? 'Update' : 'Add'}
        maxWidth='sm'
        fullWidth>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <CustomTextField
              label='Name'
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Email'
              value={form.email}
              onChange={(e) =>
                setForm((f) => ({ ...f, email: e.target.value }))
              }
              required
              fullWidth
              type='email'
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Phone'
              value={form.phone}
              onChange={(e) =>
                setForm((f) => ({ ...f, phone: e.target.value }))
              }
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Role'
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Department'
              value={form.department}
              onChange={(e) =>
                setForm((f) => ({ ...f, department: e.target.value }))
              }
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CustomSelect
              label='Status'
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  status: e.target.value as MemberStatus,
                }))
              }
              options={statusOptions}
              fullWidth
            />
          </Grid>
        </Grid>
      </FormDialog>

      <ConfirmDialog
        open={deleteOpen}
        title='Remove Member'
        message={`Are you sure you want to remove "${deleteTarget?.name}" from the team?`}
        onCancel={() => {
          setDeleteOpen(false)
          setDeleteTarget(null)
        }}
        onConfirm={handleDelete}
        confirmColor='error'
        confirmText='Remove'
      />
    </Box>
  )
}
