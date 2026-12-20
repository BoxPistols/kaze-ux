/**
 * 道のり（data / progress）— DOM の殻
 *
 * three を import しない。立体は JourneyScene が allowWebGL のときだけ
 * lazy で runtime（JourneyScene3D）を読む。
 */

export { JourneyScene } from './JourneyScene'
export type { JourneySceneProps } from './JourneyScene'
export { JourneyFigure } from './JourneyFigure'
export type { JourneyFigureProps } from './JourneyFigure'
export { journeyIcons } from './journeyIcons'
export type { JourneyIcons } from './journeyIcons'
export {
  useJourneyTravel,
  journeyIntroMs,
  journeyStepMs,
  JOURNEY_INTRO_MAX_MS,
  JOURNEY_INTRO_MIN_MS,
  JOURNEY_STEP_MAX_MS,
} from './useJourneyTravel'
export type { UseJourneyTravelOptions } from './useJourneyTravel'
export { JOURNEY_MESSAGES, useJourneyMessages } from './journeyMessages'
export type { JourneyMessages, JourneySummaryInput } from './journeyMessages'
export { isJourneyMuted } from './journeyTypes'
export type { JourneyCarrier, JourneySize, JourneyStage } from './journeyTypes'
export {
  JOURNEY_PATH,
  JOURNEY_POINTS,
  JOURNEY_VIEW,
  JOURNEY_WORLD_RADIUS,
  JOURNEY_WORLD_UNIT,
  ROAD_OUTLINE,
  depthScale,
  journeyPoint,
  journeyWorldPoint,
  journeyWorldSegment,
  remainingPath,
  traveledPath,
} from './journeyPath'
export type { Point as JourneyPoint } from './journeyPath'
