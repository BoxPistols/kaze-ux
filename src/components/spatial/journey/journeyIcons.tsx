import BlockIcon from '@mui/icons-material/Block'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import DeliveryDiningIcon from '@mui/icons-material/DeliveryDining'
import HomeIcon from '@mui/icons-material/Home'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import RestaurantIcon from '@mui/icons-material/Restaurant'
import StorefrontIcon from '@mui/icons-material/Storefront'
import UndoIcon from '@mui/icons-material/Undo'
import WarehouseIcon from '@mui/icons-material/Warehouse'

import type { JourneyCarrier, JourneyStage } from './journeyTypes'
import type { SvgIconComponent } from '@mui/icons-material'

/** 運ぶものごとのアイコン（DS のアイコン = MUI Icons の Filled） */
const CARRIER_ICONS = {
  truck: {
    vehicle: LocalShippingIcon,
    origin: WarehouseIcon,
    waiting: Inventory2Icon,
  },
  scooter: {
    vehicle: DeliveryDiningIcon,
    origin: StorefrontIcon,
    waiting: RestaurantIcon,
  },
} as const satisfies Record<
  JourneyCarrier,
  {
    vehicle: SvgIconComponent
    origin: SvgIconComponent
    waiting: SvgIconComponent
  }
>

export interface JourneyIcons {
  /** いまの位置の印（段階で変わる） */
  marker: SvgIconComponent
  origin: SvgIconComponent
  destination: SvgIconComponent
}

/** 段階と運ぶものから、図に置くアイコンを選ぶ */
export const journeyIcons = (
  carrier: JourneyCarrier,
  stage: JourneyStage
): JourneyIcons => {
  const set = CARRIER_ICONS[carrier]
  const marker: Record<JourneyStage, SvgIconComponent> = {
    waiting: set.waiting,
    moving: set.vehicle,
    arrived: CheckCircleIcon,
    returned: UndoIcon,
    stopped: BlockIcon,
  }
  return { marker: marker[stage], origin: set.origin, destination: HomeIcon }
}
