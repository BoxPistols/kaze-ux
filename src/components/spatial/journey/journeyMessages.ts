/**
 * Journey の文言は src/locale/messages.ts の spatial.journey にある。
 * ここは部品側の名前で引くための薄い入口。
 */

import { useDsMessages } from '@/locale/DsLocaleProvider'
import {
  EN_MESSAGES,
  JA_MESSAGES,
  type DsLocale,
  type JourneyMessages,
} from '@/locale/messages'

export type { JourneyMessages, JourneySummaryInput } from '@/locale/messages'

export const JOURNEY_MESSAGES: Record<DsLocale, JourneyMessages> = {
  ja: JA_MESSAGES.spatial.journey,
  en: EN_MESSAGES.spatial.journey,
}

/** DsLocaleProvider の文言から Journey の部分を引く */
export const useJourneyMessages = (): JourneyMessages =>
  useDsMessages().spatial.journey
