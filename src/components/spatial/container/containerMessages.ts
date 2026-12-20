/**
 * Container の文言は src/locale/messages.ts の spatial.container にある。
 * ここは部品側の名前で引くための薄い入口。
 */

import { useDsMessages } from '@/locale/DsLocaleProvider'
import {
  EN_MESSAGES,
  JA_MESSAGES,
  type DsLocale,
  type ContainerMessages,
} from '@/locale/messages'

export type {
  ContainerMessages,
  ContainerSummaryInput,
} from '@/locale/messages'

export const CONTAINER_MESSAGES: Record<DsLocale, ContainerMessages> = {
  ja: JA_MESSAGES.spatial.container,
  en: EN_MESSAGES.spatial.container,
}

/** DsLocaleProvider の文言から Container の部分を引く */
export const useContainerMessages = (): ContainerMessages =>
  useDsMessages().spatial.container
