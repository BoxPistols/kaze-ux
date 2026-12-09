import { Button } from '@mui/material'
import { Component, type ErrorInfo, type ReactNode } from 'react'

import { EmptyState } from './emptyState'

export interface PageErrorBoundaryProps {
  children: ReactNode
  /**
   * この値が変わると失敗状態を解除して描画し直す。経路（pathname）や
   * 表示中のビュー名を渡すと、別の画面へ移動したときに自動で復帰する
   */
  resetKey?: string
  title?: string
  description?: string
  retryLabel?: string
  /** 再試行の動作。省略時はページを再読み込みする */
  onRetry?: () => void
  /** 失敗の通知先（ログ送信など）。DS は console に出さない */
  onError?: (error: unknown, info: ErrorInfo) => void
}

interface PageErrorBoundaryState {
  hasError: boolean
}

const DEFAULT_TITLE = '画面を読み込めませんでした'
const DEFAULT_DESCRIPTION =
  '通信が不安定な可能性があります。接続を確認してから、もう一度お試しください。'
const DEFAULT_RETRY_LABEL = '再読み込み'

/**
 * 画面の読み込み・描画の失敗を受け止める境界。
 *
 * 画面ごとにコードを分割（`React.lazy`）すると、移動先のコード取得が
 * 通信断などで失敗しうる。`Suspense` は待ち時間しか扱わないため、境界が
 * 無いと React はツリー全体を外し、ヘッダーやナビゲーションごと白紙になる。
 * `Suspense` の外側に置き、失敗した領域だけを説明と再試行に差し替える。
 *
 * 失敗を捕まえられるのはクラスコンポーネントだけなので、DS の中で
 * ここだけ class で書いている。
 *
 * 待ち時間には PageLoading、経路の誤りには NotFoundView を使う。
 */
export class PageErrorBoundary extends Component<
  PageErrorBoundaryProps,
  PageErrorBoundaryState
> {
  state: PageErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): PageErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError?.(error, info)
  }

  componentDidUpdate(prevProps: PageErrorBoundaryProps) {
    // 別の画面へ移動したら、前の画面の失敗を持ち越さない
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false })
    }
  }

  handleRetry = () => {
    if (this.props.onRetry) {
      this.setState({ hasError: false })
      this.props.onRetry()
      return
    }
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const {
      title = DEFAULT_TITLE,
      description = DEFAULT_DESCRIPTION,
      retryLabel = DEFAULT_RETRY_LABEL,
    } = this.props

    return (
      <div role='alert'>
        <EmptyState
          title={title}
          description={description}
          action={
            <Button variant='contained' onClick={this.handleRetry}>
              {retryLabel}
            </Button>
          }
        />
      </div>
    )
  }
}
