/**
 * 道のり（progress）の型
 */

/**
 * 荷物の段階。
 * - waiting: 出発前（準備中）
 * - moving: 移動中
 * - arrived: 届いた
 * - returned: 届かずに戻った
 * - stopped: 止まった（取り消し・中止）
 */
export type JourneyStage =
  'waiting' | 'moving' | 'arrived' | 'returned' | 'stopped'

/** 運ぶもの。製品の世界観（logistics / eats）に対応する */
export type JourneyCarrier = 'truck' | 'scooter'

/**
 * 図の大きさ。
 * - hero: ページの主役（名前の上に「発送元」などの見出しも出す）
 * - compact: カードの中など。見出しを省き、目印を小さくする
 */
export type JourneySize = 'hero' | 'compact'

/** 届かずに終わった（色を抜いて示す）段階か */
export const isJourneyMuted = (stage: JourneyStage): boolean =>
  stage === 'returned' || stage === 'stopped'
