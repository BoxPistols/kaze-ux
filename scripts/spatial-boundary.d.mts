/**
 * scripts/spatial-boundary.mjs の型。
 *
 * vite.config.ts（TypeScript）から単一ソースの表を読むために置く。
 * 値は .mjs 側にだけ書く。ここは形だけを宣言する。
 */
export declare const RUNTIME_PACKAGES: readonly string[]
export declare const RUNTIME_DIR: string
export declare const BANNED_DREI_IMPORTS: readonly string[]
export declare const ENTRY_FILES: readonly string[]
export declare const SINGLE_VERSION_PACKAGES: readonly string[]
export declare const BUILD_CONFIG_FILES: readonly string[]
export declare const THREE_DEDUPE: string[]
export declare const THREE_OPTIMIZE_DEPS: string[]
export declare const THREE_EXTERNAL: (string | RegExp)[]
export declare const isRuntimePackage: (spec: string) => boolean
export declare const SPATIAL_BOUNDARY_MESSAGE: string
export declare const BANNED_DREI_MESSAGE: string
