/**
 * 積み付け（data / shape）— DOM の殻
 *
 * three を import しない。立体は ContainerView3D が lazy で runtime を読む。
 */

export { ContainerView3D } from './ContainerView3D'
export type { ContainerView3DProps } from './ContainerView3D'
export { ContainerPlan2D } from './ContainerPlan2D'
export type { ContainerPlan2DProps } from './ContainerPlan2D'
export { MoveModePanel } from './MoveModePanel'
export type { MoveModePanelProps } from './MoveModePanel'
export { ContainerPositionFields } from './ContainerPositionFields'
export type { ContainerPositionFieldsProps } from './ContainerPositionFields'
export { useMoveMode, screenToGround } from './useMoveMode'
export type {
  MoveDirection,
  MoveMode,
  MoveModeKey,
  MoveModeMessages,
  UseMoveModeOptions,
} from './useMoveMode'
export {
  containerModel,
  snapCm,
  snapPosition,
  boxesOverlap,
  isOutsideBay,
  clampToBay,
  overlapsOthers,
  resolveContainerItems,
  resolveContainerMove,
  loadRateOf,
  statusTextOf,
  toWorldBox,
  toWorldCorner,
  fromWorldCorner,
  CONTAINER_GRID_CM,
  CONTAINER_BIG_STEP,
  CM_PER_UNIT,
} from './containerModel'
export type {
  ContainerModel,
  ContainerModelInput,
  ContainerWorldBox,
} from './containerModel'
export {
  containerItemColor,
  containerPlanFill,
  CONTAINER_HATCH_ANGLE,
} from './containerColor'
export { CONTAINER_MESSAGES, useContainerMessages } from './containerMessages'
export type {
  ContainerMessages,
  ContainerSummaryInput,
} from './containerMessages'
export type {
  ContainerBay,
  ContainerItem,
  ContainerItemStatus,
  ContainerMoveResult,
  ContainerPosition,
  ContainerResolvedItem,
  ContainerSize,
} from './containerTypes'
