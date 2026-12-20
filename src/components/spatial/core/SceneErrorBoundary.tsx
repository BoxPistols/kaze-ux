import { Component, type ErrorInfo, type ReactNode } from 'react'

export interface SceneErrorBoundaryProps {
  children: ReactNode
  /** 失敗したときに出すもの（data は平面、decor は静止画） */
  fallback: ReactNode
  onError?: (error: unknown, info: ErrorInfo) => void
  /** この値が変わると失敗状態を解除して描画し直す（再表示） */
  resetKey?: string | number
}

interface SceneErrorBoundaryState {
  hasError: boolean
}

/**
 * 立体の読み込み・描画の失敗を受け止める境界。
 *
 * runtime（three）のチャンク取得の失敗や、描画中の例外で画面全体が
 * 白紙にならないよう、立体の部分だけを平面・静止画に差し替える。
 * 失敗を捕まえられるのはクラスコンポーネントだけなので class で書く
 * （PageErrorBoundary と同じ理由）。
 */
export class SceneErrorBoundary extends Component<
  SceneErrorBoundaryProps,
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): SceneErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError?.(error, info)
  }

  componentDidUpdate(prevProps: SceneErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false })
    }
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}
