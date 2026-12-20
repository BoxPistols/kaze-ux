/**
 * 空間（3D）表示の DOM の殻 — core
 *
 * three を import しない。runtime（src/components/spatial/three）へは
 * 各部品が lazy で繋ぐ（renderSpatial の中）。ここは平面表示・キーボード代替・
 * DOM の等価物・設定・描画の段の判定を持つ。
 */

// 部品
export { SceneFrame } from './SceneFrame'
export type {
  SceneFrameProps,
  SceneFrameDataProps,
  SceneFrameDecorProps,
  SceneRenderContext,
} from './SceneFrame'
export { SceneErrorBoundary } from './SceneErrorBoundary'
export type { SceneErrorBoundaryProps } from './SceneErrorBoundary'
export { SceneViewport } from './SceneViewport'
export type { SceneViewportProps } from './SceneViewport'
export { SceneAnnouncer, ANNOUNCE_DELAY_MS } from './SceneAnnouncer'
export type { SceneAnnouncerProps } from './SceneAnnouncer'
export { ViewModeToggle } from './ViewModeToggle'
export type { ViewModeToggleProps } from './ViewModeToggle'
export { ViewControls, fitAllAction } from './ViewControls'
export type {
  ViewControlsProps,
  ViewControlAction,
  ViewControlPreset,
} from './ViewControls'
export { SceneObjectList } from './SceneObjectList'
export type {
  SceneObjectListProps,
  SceneObjectListColumn,
} from './SceneObjectList'
export { GestureHint } from './GestureHint'
export type { GestureHintProps } from './GestureHint'
export { FollowChip } from './FollowChip'
export type { FollowChipProps } from './FollowChip'
export { OffscreenIndicator, offscreenPlacement } from './OffscreenIndicator'
export type {
  OffscreenIndicatorProps,
  OffscreenTarget,
  OffscreenPlacement,
} from './OffscreenIndicator'
export { SpatialSettingsProvider } from './SpatialSettingsProvider'
export type { SpatialSettingsProviderProps } from './SpatialSettingsProvider'
export { SpatialPreferences } from './SpatialPreferences'
export type { SpatialPreferencesProps } from './SpatialPreferences'

// 設定
export {
  useSpatialSettings,
  createSpatialSettingsStore,
  readSpatialSettings,
  SPATIAL_SETTINGS_KEY,
  DEFAULT_SPATIAL_SETTINGS,
} from './spatialSettings'
export type {
  SpatialSettings,
  SpatialMotionSetting,
  SpatialSettingsStore,
  UseSpatialSettingsResult,
} from './spatialSettings'

// hooks
export { useWebGLSupport } from './hooks/useWebGLSupport'
export { useRenderTier } from './hooks/useRenderTier'
export {
  useViewModePreference,
  viewModeStorageKey,
  NARROW_VIEWPORT_QUERY,
} from './hooks/useViewModePreference'
export type { ViewModePreference } from './hooks/useViewModePreference'
export { useInViewport } from './hooks/useInViewport'
export type { UseInViewportOptions } from './hooks/useInViewport'
export { usePageVisible } from './hooks/usePageVisible'
export { useIdleReady, IDLE_FALLBACK_MS } from './hooks/useIdleReady'
export { useSpatialKeyboard } from './hooks/useSpatialKeyboard'
export type {
  UseSpatialKeyboardOptions,
  SpatialEscapeHandlers,
} from './hooks/useSpatialKeyboard'
export {
  useCooperativeGestures,
  normalizeWheelDelta,
  wheelToZoomSteps,
} from './hooks/useCooperativeGestures'
export type {
  GestureHintKind,
  UseCooperativeGesturesOptions,
} from './hooks/useCooperativeGestures'
export { useFollowCamera } from './hooks/useFollowCamera'
export type {
  FollowTarget,
  FollowCameraState,
  UseFollowCameraOptions,
} from './hooks/useFollowCamera'
export { usePointerTilt, tiltFromPointer } from './hooks/usePointerTilt'
export type { PointerTilt, UsePointerTiltOptions } from './hooks/usePointerTilt'
export { useSceneSelection } from './hooks/useSceneSelection'
export type {
  SceneSelection,
  UseSceneSelectionOptions,
} from './hooks/useSceneSelection'
export { useSpatialReducedMotion } from './hooks/useSpatialReducedMotion'
export { useCanvasSlot } from './hooks/useCanvasSlot'
export type { CanvasSlotState } from './hooks/useCanvasSlot'
export {
  useMediaQueryMatch,
  FINE_POINTER_QUERY,
  COARSE_POINTER_MEDIA,
  FORCED_COLORS_QUERY,
} from './hooks/useMediaQueryMatch'

// 純関数
export { detectWebGLSupport, resetWebGLSupportCache } from './support'
export type { WebGLSupportOptions, WebGLSupportEnv } from './support'
export {
  resolveRenderTier,
  readTierOverride,
  tierAtLeast,
  downgradeTier,
  tierCanvasOptions,
  tierStatusKey,
  isRenderTier,
} from './renderTier'
export type {
  SpatialQuality,
  RenderTierReason,
  RenderTierInput,
  RenderTierResult,
  TierCanvasOptions,
} from './renderTier'
export { createCanvasBudget } from './canvasBudget'
export type { CanvasBudget, CanvasBudgetOptions } from './canvasBudget'
export {
  createSceneTheme,
  rampColor,
  shadeColor,
  mixColor,
  opaqueOn,
  sceneSurfaceContrast,
  SCENE_RAMP_STEPS,
} from './sceneTheme'
export type { SceneTheme, SceneThemePalette } from './sceneTheme'
export { isMacLike } from './platform'
export {
  useReducerViewApi,
  cameraCssTransform,
} from './hooks/useReducerViewApi'
export type {
  ReducerViewApi,
  UseReducerViewApiOptions,
} from './hooks/useReducerViewApi'
