import { createContext, useContext, type ReactNode } from 'react'

import {
  DEFAULT_DS_LOCALE,
  DS_MESSAGES,
  type DsLocale,
  type DsMessages,
} from './messages'

const DsMessagesContext = createContext<DsMessages>(
  DS_MESSAGES[DEFAULT_DS_LOCALE]
)

export interface DsLocaleProviderProps {
  /** DS 部品の文言の言語。既定は日本語 */
  locale: DsLocale
  children: ReactNode
}

/**
 * DS 部品が持つ文言の言語を選ぶ。アプリの根元に 1 つ置く。
 * 置かない場合は日本語になる
 */
export const DsLocaleProvider = ({
  locale,
  children,
}: DsLocaleProviderProps) => (
  <DsMessagesContext.Provider value={DS_MESSAGES[locale]}>
    {children}
  </DsMessagesContext.Provider>
)

/** DS 部品の中で文言を引く */
export const useDsMessages = (): DsMessages => useContext(DsMessagesContext)
