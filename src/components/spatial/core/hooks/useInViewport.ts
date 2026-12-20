import { useEffect, useState, type RefObject } from 'react'

export interface UseInViewportOptions {
  /** 画面に入る少し前から true にする（読み込みを先回りする） */
  rootMargin?: string
  /** false の間は監視しない */
  enabled?: boolean
}

/**
 * 要素が画面内にあるか。IntersectionObserver が無い環境では常に true
 * （描画を止める手段が無いので、見えているものとして扱う）。
 */
export const useInViewport = (
  ref: RefObject<Element | null>,
  { rootMargin = '0px', enabled = true }: UseInViewportOptions = {}
): boolean => {
  const supported = typeof IntersectionObserver === 'function'
  const [inView, setInView] = useState(!supported)

  useEffect(() => {
    const el = ref.current
    if (!enabled || !el || typeof IntersectionObserver !== 'function') return
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (entry) setInView(entry.isIntersecting)
      },
      { rootMargin }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, rootMargin, enabled])

  return inView
}
