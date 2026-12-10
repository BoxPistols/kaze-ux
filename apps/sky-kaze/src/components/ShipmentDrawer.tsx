/**
 * 荷物の詳細 — 一覧のどこからでも開く
 *
 * 配車担当が電話を受けながら読む画面なので、上から
 * 「いまどこか・間に合うか」→「誰が運ぶか」→「誰に連絡するか」の順に置く
 */
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import { Box, Drawer, Typography } from '@mui/material'
import { toast } from 'sonner'

import { Button } from '@/components/ui/Button'
import { ICON_SIZE } from '@/components/ui/icon'
import { IconButton } from '@/components/ui/icon-button'

import { IDENTIFIER_SX } from './dataTableSx'
import { RouteLine } from './RouteLine'
import { StatusBadge } from './StatusBadge'
import { VehicleTile } from './VehicleTile'

import {
  DELAY_REASON_LABELS,
  DRIVERS,
  HANDOVER_LABELS,
  SHIPMENTS,
  findHub,
  type Customer,
  type DelayReason,
  type DeliveryProof,
  type HandoverMethod,
  type Driver,
  type Shipment,
} from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import { dutyStatus } from '~/utils/departure'
import { formatCurrency } from '~/utils/format'
import { HANDOVER_ICON, MILESTONE_ICONS } from '~/utils/iconMeta'
import {
  ASSIGN_BLOCK_LABEL,
  checkAssign,
  deliveryRecord,
  deliveryRisk,
  formatDay,
  formatDayTime,
  hubCity,
  isReassignable,
  localDay,
  shipmentMilestones,
  routeStage,
  type DeliveryRisk,
  type ShipmentMilestone,
} from '~/utils/shipment'
import {
  PRIORITY_META,
  DUTY_STATUS_META,
  SHIPMENT_STATUS_META,
  type Tone,
} from '~/utils/statusMeta'
import { trackingHash } from '~/utils/tracking'

const TITLE_ID = 'shipment-drawer-title'
const DRAWER_WIDTH = 480
const MILESTONE_DOT = 24

const PAYMENT_LABEL: Record<Shipment['paymentMethod'], string> = {
  prepaid: '元払い',
  collect: '着払い',
  monthly: '月締め',
}

const RISK_META: Record<
  Exclude<DeliveryRisk, 'done'>,
  { label: string; tone: Tone }
> = {
  late: { label: '納期超過', tone: 'error' },
  due_today: { label: '本日納期', tone: 'warning' },
  on_track: { label: '納期内', tone: 'success' },
}

const DRIVER_BY_ID = new Map(DRIVERS.map((d) => [d.id, d]))

const ROSTER_RANK: Record<Driver['status'], number> = {
  available: 0,
  break: 1,
  on_route: 2,
  off_duty: 3,
}

/** 頼みやすい順。積めて、すぐ出られて、余裕の大きい車両を上にする */
const rankDrivers = (shipment: Shipment, shipments: Shipment[]): Driver[] => {
  const scored = DRIVERS.map((d) => ({
    driver: d,
    check: checkAssign(d, shipment, shipments, SHIPMENTS),
  }))
  return scored
    .sort(
      (a, b) =>
        Number(b.check.ok) - Number(a.check.ok) ||
        ROSTER_RANK[a.driver.status] - ROSTER_RANK[b.driver.status] ||
        b.check.remaining - a.check.remaining
    )
    .map((x) => x.driver)
}

/** 区画の見出し。詳細の中の階層なので h3 */
const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <Typography
    component='h3'
    sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', mb: 2 }}>
    {children}
  </Typography>
)

const Section = ({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) => (
  <Box
    component='section'
    sx={{ px: 5, py: 4, borderTop: 1, borderColor: 'divider' }}>
    <SectionTitle>{title}</SectionTitle>
    {children}
  </Box>
)

/** 「ラベル: 値」の 1 行 */
const DELAY_REASONS = Object.keys(DELAY_REASON_LABELS) as DelayReason[]

const Row = ({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) => (
  <Box sx={{ display: 'flex', gap: 3, py: 1.5, fontSize: 14 }}>
    <Box
      component='dt'
      sx={{ width: 96, flexShrink: 0, color: 'text.secondary' }}>
      {label}
    </Box>
    <Box
      component='dd'
      sx={{ m: 0, minWidth: 0, flex: 1, overflowWrap: 'anywhere' }}>
      {children}
    </Box>
  </Box>
)

/** どう渡したか。絵と言葉で示し、渡した時刻を添える */
const HandoverMethodLabel = ({ method }: { method: HandoverMethod }) => {
  const Icon = HANDOVER_ICON[method]
  return (
    <Box
      component='span'
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
      <Icon
        aria-hidden='true'
        sx={{ fontSize: ICON_SIZE.inline, color: 'text.secondary' }}
      />
      {HANDOVER_LABELS[method]}
    </Box>
  )
}

const Handover = ({ proof }: { proof: DeliveryProof }) => {
  return (
    <>
      <HandoverMethodLabel method={proof.method} />
      <Box component='span' sx={{ ml: 2, color: 'text.secondary' }}>
        {formatDayTime(proof.at)}
      </Box>
    </>
  )
}

const Milestones = ({ steps }: { steps: ShipmentMilestone[] }) => (
  <Box component='ol' sx={{ m: 0, p: 0, listStyle: 'none' }}>
    {steps.map((step, i) => {
      const reached = step.state !== 'upcoming'
      const StepIcon = MILESTONE_ICONS[i] ?? MILESTONE_ICONS[0]
      return (
        <Box
          component='li'
          key={step.label}
          aria-current={step.state === 'current' ? 'step' : undefined}
          sx={{ display: 'flex', gap: 3, minHeight: 40 }}>
          {/* 点と、次の節目へつなぐ線 */}
          <Box
            aria-hidden='true'
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              pt: 1,
            }}>
            <Box
              sx={{
                width: MILESTONE_DOT,
                height: MILESTONE_DOT,
                borderRadius: '50%',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 2,
                borderColor: reached ? 'primary.main' : 'divider',
                bgcolor:
                  step.state === 'done' ? 'primary.main' : 'background.paper',
                color:
                  step.state === 'done'
                    ? 'primary.contrastText'
                    : reached
                      ? 'primary.textContrast'
                      : 'text.secondary',
              }}>
              <StepIcon sx={{ fontSize: 14 }} />
            </Box>
            {i < steps.length - 1 && (
              <Box
                sx={{
                  flex: 1,
                  width: 2,
                  my: 0.5,
                  bgcolor: step.state === 'done' ? 'primary.main' : 'divider',
                }}
              />
            )}
          </Box>
          <Box sx={{ pb: 2, minWidth: 0, flex: 1 }}>
            <Typography
              sx={{
                fontSize: 14,
                fontWeight: step.state === 'current' ? 700 : 400,
                color: reached ? 'text.primary' : 'text.secondary',
              }}>
              {step.label}
              {step.state === 'current' && (
                <Box component='span' sx={{ ml: 2, fontSize: 12 }}>
                  いまここ
                </Box>
              )}
            </Typography>
            {step.at && (
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                {formatDayTime(step.at)}
                {step.planned && '（予定）'}
              </Typography>
            )}
          </Box>
        </Box>
      )
    })}
  </Box>
)

const Party = ({ label, customer }: { label: string; customer: Customer }) => (
  <Box sx={{ flex: 1, minWidth: 0 }}>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
      {label}
    </Typography>
    <Typography
      sx={{ fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>
      {customer.company}
    </Typography>
    {customer.name && (
      <Typography sx={{ fontSize: 13 }}>{customer.name}</Typography>
    )}
    {customer.phone ? (
      <Typography
        sx={{
          fontSize: 13,
          color: 'text.secondary',
          fontVariantNumeric: 'tabular-nums',
        }}>
        {customer.phone}
      </Typography>
    ) : (
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
        連絡先は未登録
      </Typography>
    )}
    {customer.address && (
      <Typography
        sx={{
          fontSize: 13,
          color: 'text.secondary',
          overflowWrap: 'anywhere',
        }}>
        {customer.address}
      </Typography>
    )}
  </Box>
)

const HubLine = ({ label, code }: { label: string; code: string }) => {
  const hub = findHub(code)
  return (
    <Row label={label}>
      {hub ? hub.name : code}
      <Box
        component='span'
        sx={{ ml: 2, fontSize: 13, color: 'text.secondary' }}>
        {hubCity(code)}・{code}
      </Box>
    </Row>
  )
}

const DriverOption = ({
  driver,
  shipment,
  shipments,
  isCurrent,
  onAssign,
}: {
  driver: Driver
  shipment: Shipment
  shipments: Shipment[]
  isCurrent: boolean
  onAssign: (driver: Driver) => void
}) => {
  const check = checkAssign(driver, shipment, shipments, SHIPMENTS)
  return (
    <Box
      component='li'
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 3,
        py: 2.5,
        borderTop: 1,
        borderColor: 'divider',
        '&:first-of-type': { borderTop: 0 },
      }}>
      <VehicleTile vehicle={driver.vehicle} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            flexWrap: 'wrap',
          }}>
          <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
            {driver.name}
          </Typography>
          <StatusBadge {...DUTY_STATUS_META[dutyStatus(driver, shipments)]} />
        </Box>
        <Typography
          sx={{
            fontSize: 13,
            color: check.ok ? 'text.secondary' : 'error.textContrast',
            fontVariantNumeric: 'tabular-nums',
          }}>
          {driver.vehicle}・
          {check.block
            ? check.block === 'overweight'
              ? `${ASSIGN_BLOCK_LABEL.overweight}（${Math.abs(check.remaining).toLocaleString()} kg 超過）`
              : ASSIGN_BLOCK_LABEL[check.block]
            : `積んだ後の余裕 ${check.remaining.toLocaleString()} kg`}
        </Typography>
      </Box>
      {isCurrent ? (
        <Typography sx={{ fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
          担当中
        </Typography>
      ) : (
        <Button
          variant='outline'
          size='sm'
          disabled={!check.ok}
          aria-label={`${driver.name}に割り当てる`}
          onClick={() => onAssign(driver)}>
          割り当てる
        </Button>
      )}
    </Box>
  )
}

export const ShipmentDrawer = () => {
  const shipments = useShipments((s) => s.shipments)
  const selectedId = useShipments((s) => s.selectedId)
  const close = useShipments((s) => s.close)
  const assign = useShipments((s) => s.assign)
  const setDelayReason = useShipments((s) => s.setDelayReason)

  const shipment = shipments.find((s) => s.id === selectedId)
  const risk = shipment ? deliveryRisk(shipment, localDay(new Date())) : 'done'
  const record = shipment ? deliveryRecord(shipment) : null
  const driver = shipment?.driver
    ? DRIVER_BY_ID.get(shipment.driver)
    : undefined
  const canReassign = shipment ? isReassignable(shipment) : false
  const anyAssignable = shipment
    ? DRIVERS.some((d) => checkAssign(d, shipment, shipments, SHIPMENTS).ok)
    : false

  const handleAssign = (target: Driver) => {
    if (!shipment) return
    assign(shipment.id, target.id)
    toast.success(`${shipment.trackingNo} を ${target.name} に割り当てました`)
  }

  const handleUnassign = () => {
    if (!shipment) return
    assign(shipment.id, null)
    toast.success(`${shipment.trackingNo} の担当を外しました`)
  }

  return (
    <Drawer
      anchor='right'
      open={Boolean(shipment)}
      onClose={close}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-labelledby': TITLE_ID,
          sx: { width: { xs: '100%', sm: DRAWER_WIDTH }, maxWidth: '100%' },
        },
      }}>
      {shipment && (
        <>
          {/* ── 見出し: 何の荷物で、間に合うか ── */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 2,
              px: 5,
              pt: 4,
              pb: 4,
            }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  flexWrap: 'wrap',
                  mb: 2,
                }}>
                <StatusBadge {...SHIPMENT_STATUS_META[shipment.status]} />
                <StatusBadge
                  {...PRIORITY_META[shipment.priority]}
                  plain={!PRIORITY_META[shipment.priority].icon}
                />
                {risk !== 'done' && <StatusBadge {...RISK_META[risk]} plain />}
              </Box>
              <Typography
                id={TITLE_ID}
                component='h2'
                sx={{ ...IDENTIFIER_SX, fontSize: 18 }}>
                {shipment.trackingNo}
              </Typography>
              <Typography
                sx={{ fontSize: 14, mt: 1, overflowWrap: 'anywhere' }}>
                {shipment.contents}
              </Typography>
              <Typography
                component='div'
                sx={{
                  fontSize: 13,
                  color: 'text.secondary',
                  mt: 2,
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}>
                <RouteLine
                  origin={hubCity(shipment.originHub)}
                  destination={hubCity(shipment.destinationHub)}
                  stage={routeStage(shipment)}
                  trackWidth={96}
                />
                <Box component='span' sx={{ ml: 2 }}>
                  納期 {formatDay(shipment.estimatedDelivery)}
                </Box>
              </Typography>
              {/* 受け取る人に見えている内容を、同じ画面で確かめられるようにする */}
              <Box
                component='a'
                href={trackingHash(shipment.trackingNo)}
                target='_blank'
                rel='noopener noreferrer'
                aria-label='お客様向けの追跡ページ（新しいタブで開きます）'
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 1,
                  mt: 2,
                  fontSize: 13,
                  color: 'primary.main',
                  textDecoration: 'underline',
                  textUnderlineOffset: 3,
                  borderRadius: 1,
                }}>
                お客様向けの追跡ページ
                <OpenInNewIcon
                  aria-hidden='true'
                  sx={{ fontSize: ICON_SIZE.inline }}
                />
              </Box>
            </Box>
            <IconButton aria-label='詳細を閉じる' onClick={close}>
              <CloseIcon />
            </IconButton>
          </Box>

          <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
            <Section title='進み具合'>
              <Milestones steps={shipmentMilestones(shipment)} />
            </Section>

            {record && (
              <Section title='配達の記録'>
                <Box component='dl' sx={{ m: 0 }}>
                  <Row label='配達日'>{formatDay(record.deliveredDay)}</Row>
                  <Row label='納期'>
                    {formatDay(shipment.estimatedDelivery)}
                    <Box
                      component='span'
                      sx={{
                        ml: 2,
                        fontWeight: 700,
                        color:
                          record.daysLate > 0
                            ? 'error.textContrast'
                            : 'success.textContrast',
                      }}>
                      {record.daysLate > 0
                        ? `${record.daysLate}日遅れ`
                        : '納期内'}
                    </Box>
                  </Row>
                  {/* 届け先の担当者名を「受領」として出すと、記録が無くても
                      受け取ったように見える。渡した記録だけを出す */}
                  <Row label='受け渡し'>
                    {shipment.proof ? (
                      <Handover proof={shipment.proof} />
                    ) : (
                      <Box component='span' sx={{ color: 'text.secondary' }}>
                        記録がありません
                      </Box>
                    )}
                  </Row>
                  {shipment.proof?.receivedBy && (
                    <Row label='受取人'>{shipment.proof.receivedBy}</Row>
                  )}
                  {record.daysLate > 0 && (
                    <Row label='遅れの理由'>
                      <Box
                        role='group'
                        aria-label='遅れの理由'
                        sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                        {DELAY_REASONS.map((reason) => {
                          const picked = shipment.delayReason === reason
                          return (
                            <Button
                              key={reason}
                              size='sm'
                              variant={picked ? 'default' : 'outline'}
                              aria-pressed={picked}
                              onClick={() =>
                                setDelayReason(
                                  shipment.id,
                                  picked ? null : reason
                                )
                              }>
                              {/* 選んだ理由は、色だけでなく印でも分かるようにする */}
                              {picked && (
                                <CheckIcon
                                  aria-hidden='true'
                                  sx={{ fontSize: ICON_SIZE.inline, mr: 1 }}
                                />
                              )}
                              {DELAY_REASON_LABELS[reason]}
                            </Button>
                          )
                        })}
                      </Box>
                      {!shipment.delayReason && (
                        <Typography
                          sx={{
                            mt: 1.5,
                            fontSize: 13,
                            color: 'text.secondary',
                          }}>
                          まだ記録がありません。当てはまるものを選んでください。
                        </Typography>
                      )}
                    </Row>
                  )}
                </Box>
              </Section>
            )}

            <Section title='担当ドライバー'>
              {driver ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                      {driver.name}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: 13,
                        color: 'text.secondary',
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                      {driver.vehicle}・{driver.licensePlate}・{driver.phone}
                    </Typography>
                  </Box>
                  {canReassign && (
                    <Button variant='ghost' size='sm' onClick={handleUnassign}>
                      担当を外す
                    </Button>
                  )}
                </Box>
              ) : (
                <Typography sx={{ fontSize: 14 }}>
                  {canReassign
                    ? '未割当です。下から担当を選んでください。'
                    : '担当の記録がありません。'}
                </Typography>
              )}

              {canReassign && !anyAssignable && (
                <Typography
                  role='status'
                  sx={{
                    mt: 2,
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'error.textContrast',
                  }}>
                  いま積める車両がありません。荷物を分けるか、車両の空きを待ってください。
                </Typography>
              )}

              {canReassign ? (
                <Box
                  component='ul'
                  aria-label='割り当てできるドライバー'
                  sx={{
                    listStyle: 'none',
                    m: 0,
                    mt: 3,
                    px: 3,
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2,
                  }}>
                  {rankDrivers(shipment, shipments).map((d) => (
                    <DriverOption
                      key={d.id}
                      driver={d}
                      shipment={shipment}
                      shipments={shipments}
                      isCurrent={d.id === shipment.driver}
                      onAssign={handleAssign}
                    />
                  ))}
                </Box>
              ) : (
                driver && (
                  <Typography
                    sx={{ fontSize: 13, color: 'text.secondary', mt: 2 }}>
                    集荷後の荷物は、ここから担当を変えられません。
                  </Typography>
                )
              )}
            </Section>

            <Section title='荷主と届け先'>
              <Box sx={{ display: 'flex', gap: 4 }}>
                <Party label='荷主' customer={shipment.sender} />
                <Party label='届け先' customer={shipment.receiver} />
              </Box>
            </Section>

            <Section title='荷物'>
              <Box component='dl' sx={{ m: 0 }}>
                <HubLine label='発地' code={shipment.originHub} />
                <HubLine label='着地' code={shipment.destinationHub} />
                <Row label='重量'>{shipment.weight.toLocaleString()} kg</Row>
                {shipment.dimensions && (
                  <Row label='寸法'>{shipment.dimensions} cm</Row>
                )}
                {shipment.specialInstructions && (
                  <Row label='特記事項'>
                    <Box component='span' sx={{ fontWeight: 700 }}>
                      {shipment.specialInstructions}
                    </Box>
                  </Row>
                )}
                {/* 受け取る人が追跡ページで選んだ方法。届ける前にだけ意味がある */}
                {shipment.handoverRequest && !shipment.proof && (
                  <Row label='受け取りの希望'>
                    <HandoverMethodLabel method={shipment.handoverRequest} />
                  </Row>
                )}
                {shipment.insuranceValue > 0 && (
                  <Row label='保険金額'>
                    {formatCurrency(shipment.insuranceValue)}
                  </Row>
                )}
              </Box>
            </Section>

            <Section title='料金'>
              <Box
                component='dl'
                sx={{
                  m: 0,
                  '& dd': {
                    textAlign: 'right',
                    fontVariantNumeric: 'tabular-nums',
                  },
                }}>
                <Row label='基本料金'>{formatCurrency(shipment.baseFee)}</Row>
                <Row label='距離料金'>
                  {formatCurrency(shipment.distanceFee)}
                </Row>
                <Row label='重量料金'>{formatCurrency(shipment.weightFee)}</Row>
                {shipment.surcharge > 0 && (
                  <Row label='割増'>{formatCurrency(shipment.surcharge)}</Row>
                )}
                <Box
                  sx={{ borderTop: 1, borderColor: 'divider', mt: 1, pt: 1 }}>
                  <Row label='合計'>
                    <Box component='span' sx={{ fontWeight: 700 }}>
                      {formatCurrency(shipment.totalFee)}
                    </Box>
                    <Box
                      component='span'
                      sx={{
                        display: 'block',
                        fontSize: 13,
                        color: 'text.secondary',
                      }}>
                      {PAYMENT_LABEL[shipment.paymentMethod]}
                    </Box>
                  </Row>
                </Box>
              </Box>
            </Section>
          </Box>
        </>
      )}
    </Drawer>
  )
}
