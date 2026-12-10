/**
 * 絵（アイコン）と意味の対応表。
 *
 * 状態の絵は statusMeta に、対象・注意・点検の絵はここに置く。
 * 画面ごとに絵を選ばない（同じ意味には同じ絵）
 */
import AcUnitIcon from '@mui/icons-material/AcUnit'
import AirportShuttleIcon from '@mui/icons-material/AirportShuttle'
import BuildIcon from '@mui/icons-material/Build'
import CarCrashIcon from '@mui/icons-material/CarCrash'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import DoorFrontIcon from '@mui/icons-material/DoorFront'
import FactCheckIcon from '@mui/icons-material/FactCheck'
import HowToRegIcon from '@mui/icons-material/HowToReg'
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import MarkunreadMailboxIcon from '@mui/icons-material/MarkunreadMailbox'
import MemoryIcon from '@mui/icons-material/Memory'
import MoveToInboxIcon from '@mui/icons-material/MoveToInbox'
import NoDrinksIcon from '@mui/icons-material/NoDrinks'
import PersonOffIcon from '@mui/icons-material/PersonOff'
import PlaceIcon from '@mui/icons-material/Place'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import ThunderstormIcon from '@mui/icons-material/Thunderstorm'
import TrafficIcon from '@mui/icons-material/Traffic'
import WineBarIcon from '@mui/icons-material/WineBar'

import type { SvgIconComponent } from '@mui/icons-material'
import type { HandoverMethod } from '~/data/logistics'
import type { IncidentType } from '~/data/simulation'
import type { CargoCaution, DepartureCheck } from '~/utils/departure'

/** 車両の種類。バンとトラックを形で見分ける */
export const vehicleIcon = (vehicle: string): SvgIconComponent =>
  vehicle.includes('バン') ? AirportShuttleIcon : LocalShippingIcon

/** 積荷の扱いの注意 */
export const CAUTION_ICON: Record<CargoCaution, SvgIconComponent> = {
  温度管理: AcUnitIcon,
  割れ物: WineBarIcon,
  精密機器: MemoryIcon,
  火気厳禁: LocalFireDepartmentIcon,
}

/** 出発前点検の項目 */
export const DEPARTURE_CHECK_ICON: Record<
  DepartureCheck['id'],
  SvgIconComponent
> = {
  alcohol: NoDrinksIcon,
  vehicle: BuildIcon,
  cargo: FactCheckIcon,
}

/** 進み具合の節目（受付 → 集荷 → 輸送 → 配達 → 完了）。並び順で引く */
export const MILESTONE_ICONS: SvgIconComponent[] = [
  ReceiptLongIcon,
  MoveToInboxIcon,
  LocalShippingIcon,
  PlaceIcon,
  CheckCircleIcon,
]

/** 受け渡しの方法。人 = 対面 / 箱 = 宅配ボックス / 扉 = 置き配 */
export const HANDOVER_ICON: Record<HandoverMethod, SvgIconComponent> = {
  in_person: HowToRegIcon,
  locker: MarkunreadMailboxIcon,
  doorstep: DoorFrontIcon,
}

/** インシデントの種類 */
export const INCIDENT_ICON: Record<IncidentType, SvgIconComponent> = {
  traffic_jam: TrafficIcon,
  breakdown: BuildIcon,
  weather: ThunderstormIcon,
  customer_absent: PersonOffIcon,
  accident_ahead: CarCrashIcon,
}
