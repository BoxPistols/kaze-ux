/** Mac / iOS か（修飾キーの表示を ⌘ にする） */
export const isMacLike = (): boolean => {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  const platform = nav.userAgentData?.platform ?? nav.platform ?? ''
  return /mac|iphone|ipad|ipod/i.test(platform)
}

/** キー操作の検出で、修飾キー（Ctrl / ⌘）が押されているか */
export const hasZoomModifier = (e: { ctrlKey: boolean; metaKey: boolean }) =>
  e.ctrlKey || e.metaKey
