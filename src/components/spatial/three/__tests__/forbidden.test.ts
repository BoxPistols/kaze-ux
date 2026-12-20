import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { BANNED_DREI_IMPORTS } from '../../../../../scripts/spatial-boundary.mjs'
import { DREI_ALLOWLIST } from '../drei'

/**
 * runtime（src/components/spatial/three）の中で使わない API を、ソースを読んで確かめる。
 * ESLint（kaze/spatial-no-banned-drei）と対になる。こちらは drei の入口を 1 つに
 * 絞れているか、外部ネットワークの資産を取りに行く書き方が無いかも見る。
 */

const RUNTIME_ROOT = resolve(__dirname, '..')

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      return name === '__tests__' ? [] : sourceFiles(path)
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : []
  })

const files = sourceFiles(RUNTIME_ROOT).map((path) => ({
  path: relative(RUNTIME_ROOT, path),
  source: readFileSync(path, 'utf8'),
}))

/** import / export ... from の指定子 */
const specifiersOf = (source: string) =>
  [...source.matchAll(/(?:import|export)[\s\S]*?from\s+['"]([^'"]+)['"]/g)].map(
    (m) => m[1]
  )

/** 使わないパッケージ（後処理・ばね・GPU の表・地図の外の 3D 部品） */
const BANNED_PACKAGES = [
  'postprocessing',
  '@react-three/postprocessing',
  '@react-spring/three',
  'maath',
  'detect-gpu',
  'troika-three-text',
]

describe('runtime の禁止 API', () => {
  it('runtime のソースを読めている', () => {
    expect(files.map((f) => f.path)).toContain('drei.ts')
    expect(files.length).toBeGreaterThan(5)
  })

  it('drei を import するのは drei.ts だけ', () => {
    const offenders = files.filter(
      (f) =>
        f.path !== 'drei.ts' &&
        specifiersOf(f.source).some(
          (s) => s === '@react-three/drei' || s.startsWith('@react-three/drei/')
        )
    )
    expect(offenders.map((f) => f.path)).toEqual([])
  })

  it('drei の許可リストに禁止部品が無い', () => {
    for (const name of DREI_ALLOWLIST) {
      expect(BANNED_DREI_IMPORTS).not.toContain(name)
    }
    const drei = files.find((f) => f.path === 'drei.ts')?.source ?? ''
    const exported = /export\s*\{([^}]*)\}\s*from\s*'@react-three\/drei'/.exec(
      drei
    )?.[1]
    const names = (exported ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    // 許可リストと実際の再 export が一致する
    expect([...names].sort()).toEqual([...DREI_ALLOWLIST].sort())
  })

  it('使わないパッケージを import しない', () => {
    for (const f of files) {
      for (const s of specifiersOf(f.source)) {
        expect(
          BANNED_PACKAGES.some((b) => s === b || s.startsWith(`${b}/`)),
          `${f.path}: ${s}`
        ).toBe(false)
      }
    }
  })

  it('外部ネットワークの資産（URL）を読まない', () => {
    for (const f of files) {
      expect(/['"`]https?:\/\//.test(f.source), f.path).toBe(false)
    }
  })

  it('文字を canvas に焼かない・CDN の資産を取る drei 部品を JSX で使わない', () => {
    for (const f of files) {
      for (const name of BANNED_DREI_IMPORTS) {
        expect(
          new RegExp(`<${name}[\\s/>]`).test(f.source),
          `${f.path}: <${name}>`
        ).toBe(false)
      }
    }
  })

  it('WebGPU を使わない', () => {
    for (const f of files) {
      expect(/WebGPU|three\/webgpu/.test(f.source), f.path).toBe(false)
    }
  })
})
