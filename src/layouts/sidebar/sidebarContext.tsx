import { useMediaQuery, useTheme } from '@mui/material'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { useSidebarWidth } from './useSidebarWidth'

type SidebarContextValue = {
  isSidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  toggleSidebar: () => void
  /** 本文の横に空ける幅（px）。狭い画面では 0 */
  sidebarWidth: number
  isHydrated: boolean
  /**
   * 狭い画面（md 未満）かどうか。
   * 狭い画面ではサイドバーは本文を押しのけず、上に重ねて開く
   */
  isMobile: boolean
}

const SidebarContext = createContext<SidebarContextValue | null>(null)

const STORAGE_KEY = 'kaze-ux-sidebar-open'

/** 保存した開閉を読む。未保存・読めないときは開いた状態から始める */
const loadDockedOpen = (): boolean => {
  if (typeof window === 'undefined') return true
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

const saveDockedOpen = (open: boolean) => {
  try {
    localStorage.setItem(STORAGE_KEY, String(open))
  } catch (error) {
    console.warn('サイドバーの開閉を保存できませんでした:', error)
  }
}

export const SidebarProvider = ({ children }: { children: ReactNode }) => {
  // 常設（広い画面）と重ね表示（狭い画面）の開閉は別の状態として持つ。
  // 1 つにすると「PC で開いたまま」がスマホへ持ち越され、
  // 最初の表示で本文が半分隠れる。保存するのも常設のほうだけ
  const [isDockedOpen, setIsDockedOpen] = useState(loadDockedOpen)
  const [isOverlayOpen, setIsOverlayOpen] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)

  const theme = useTheme()
  const isMobile = !useMediaQuery(theme.breakpoints.up('md'), {
    defaultMatches: true,
  })
  const dockedWidth = useSidebarWidth(isDockedOpen)

  useEffect(() => setIsHydrated(true), [])

  useEffect(() => {
    // 開いただけの画面では書き込まない
    if (isDockedOpen !== loadDockedOpen()) saveDockedOpen(isDockedOpen)
  }, [isDockedOpen])

  // 画面幅を跨いだら、重ねて開いた状態を持ち越さない
  useEffect(() => {
    if (!isMobile) setIsOverlayOpen(false)
  }, [isMobile])

  const setSidebarOpen = isMobile ? setIsOverlayOpen : setIsDockedOpen
  const toggleSidebar = useCallback(
    () => setSidebarOpen((open) => !open),
    [setSidebarOpen]
  )

  const value = useMemo<SidebarContextValue>(
    () => ({
      isSidebarOpen: isMobile ? isOverlayOpen : isDockedOpen,
      setSidebarOpen,
      toggleSidebar,
      sidebarWidth: isMobile ? 0 : dockedWidth,
      isHydrated,
      isMobile,
    }),
    [
      dockedWidth,
      isDockedOpen,
      isHydrated,
      isMobile,
      isOverlayOpen,
      setSidebarOpen,
      toggleSidebar,
    ]
  )

  return (
    <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
  )
}

/** サイドバーの開閉と幅を読む。SidebarProvider の外では使えない */
export const useSidebar = (): SidebarContextValue => {
  const sidebar = useContext(SidebarContext)
  if (sidebar === null) {
    throw new Error(
      'サイドバーの状態がありません。画面を <SidebarProvider> で囲んでください'
    )
  }
  return sidebar
}
