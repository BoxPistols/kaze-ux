import { describe, expect, it, vi } from 'vitest'

/**
 * 公開入口（@/index）を import しても three が読み込まれないことを確かめる。
 *
 * three を import しようとした瞬間に例外を投げるよう mock しておき、入口を
 * 丸ごと import する。殻が runtime を静的に import していたり、公開入口が
 * runtime を export していたりすると、ここで落ちる。
 *
 * 静的な依存グラフの検査（pnpm check:3d-boundary）と対になる。
 * こちらは実際にモジュールを評価するので、正規表現で拾えない経路
 * （re-export の連鎖・バレルの評価順）も含めて確かめられる。
 */

// vi.mock は import より前に巻き上げられるので、工場関数も vi.hoisted で先に作る
const { fail } = vi.hoisted(() => ({
  fail: (name: string) => () => {
    throw new Error(
      `${name} が公開入口から読み込まれました。three を import してよいのは ` +
        'src/components/spatial/three だけで、殻からは lazy() で遅延読み込みします'
    )
  },
}))

vi.mock('three', fail('three'))
vi.mock('@react-three/fiber', fail('@react-three/fiber'))
vi.mock('@react-three/drei', fail('@react-three/drei'))
vi.mock('camera-controls', fail('camera-controls'))
vi.mock('three-stdlib', fail('three-stdlib'))

describe('公開入口に three が乗らない', () => {
  it('three を禁止した状態で @/index を import できる', async () => {
    const entry = await import('@/index')
    // 何も export していない入口でも緑になるのを防ぐ
    expect(Object.keys(entry).length).toBeGreaterThan(0)
    expect(entry.ThemeProvider).toBeDefined()
  }, 60000)
})
