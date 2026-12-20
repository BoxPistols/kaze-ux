/**
 * Columns の文言は src/locale/messages.ts の spatial.columns にある。
 * ここは部品側の名前で引くための薄い入口。
 */

import { useDsMessages } from '@/locale/DsLocaleProvider'
import {
  EN_MESSAGES,
  JA_MESSAGES,
  type DsLocale,
  type ColumnsMessages,
} from '@/locale/messages'

export type { ColumnsMessages, ColumnsSummaryInput } from '@/locale/messages'

export const COLUMNS_MESSAGES: Record<DsLocale, ColumnsMessages> = {
  ja: JA_MESSAGES.spatial.columns,
  en: EN_MESSAGES.spatial.columns,
}

/** DsLocaleProvider の文言から Columns の部分を引く */
export const useColumnsMessages = (): ColumnsMessages =>
  useDsMessages().spatial.columns
