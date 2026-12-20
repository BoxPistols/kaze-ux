# Kaze Design System — 空間（3D）設計 / Spatial Design

3D を「機能としての立体（情報の立体・data）」と「意匠としての立体（decor）」に
分けて扱うための指針。インタラクション・人間工学・デザイニングの 3 部で書く。

This guide covers 3D as **function** (data) and as **ornament** (decor), in three
parts: interaction, ergonomics and designing.

- 理念と置き場所: [design_philosophy.md](./design_philosophy.md)「空間（3D）の構造」
- 禁止パターン S01〜S13: [prohibited.md](./prohibited.md)
- 値の単一ソース: `src/themes/spatialTokens.ts`（計算は `src/themes/spatialMath.ts`、地図固有は `src/themes/mapTokens.ts`）
- 境界の単一ソース: `scripts/spatial-boundary.mjs`

**値の表は生成物です。** `<!-- spatial:generated:* -->` の区間は
`pnpm export-spatial-doc` が `spatialTokens` から作ります。文章で値を
言い換えず、トークン名で指します（文章と値が食い違わないように）。

Tables inside `<!-- spatial:generated:* -->` are generated from
`spatialTokens` by `pnpm export-spatial-doc`. Prose refers to token names rather
than restating numbers.

---

## 裁定 / Rulings

設計の案どうしで食い違った値は、次のとおりに決めた。理由は各部に書く。

Where the proposals disagreed, these values were chosen. Reasons are given in
each part.

<!-- spatial:generated:rulings -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| 裁定 / Ruling                                        | トークン / Token                   | 値 / Value                 |
| ---------------------------------------------------- | ---------------------------------- | -------------------------- |
| 見下ろす角度の上限 / Max pitch（°）                  | `spatialCamera.pitch.max`          | `60`                       |
| 縦の画角（固定）/ Vertical FOV, fixed（°）           | `spatialCamera.fov`                | `36.87`                    |
| ロール / Roll（°）                                   | `spatialCamera.roll`               | `0`                        |
| 回転の慣性 / Rotate inertia                          | `spatialInertia.rotate`            | `null`                     |
| 傾きの慣性 / Pitch inertia                           | `spatialInertia.pitch`             | `null`                     |
| 金属感の上限 / Max metalness                         | `spatialMaterial.maxMetalness`     | `0.1`                      |
| ポインタ視差の上限 / Pointer parallax（px）          | `spatialDecor.parallax.pointerPx`  | `8`                        |
| 意匠の動きを止めるまで / Decor auto-stop（ms）       | `spatialDecor.autoStopMs`          | `5000`                     |
| 焦点になる意匠の数 / Focal decor per viewport        | `spatialDecor.maxPerViewport`      | `1`                        |
| 同時に生かす canvas / Live WebGL contexts            | `spatialTier.maxLiveContexts`      | `2`                        |
| data の既定の視点 / Default data view                | `spatialCamera.preset.top`         | `{ pitch: 0, bearing: 0 }` |
| 比べる・形を見る投影 / Projection for compare・shape | `spatialCamera.projection.compare` | `'orthographic'`           |
| data のトーンマッピング / Tone mapping for data      | `spatialLight.toneMapping.data`    | `'none'`                   |

<!-- /spatial:generated:rulings -->

- **data は既定が平面。** 立体は使う人が選ぶ。真上は位置と距離が歪まず、酔いもない
- **data は無照明。** 光で状態色を濁らせない。光・霧・被写界深度は decor だけ
- **意匠は動いても必ず止まる。** 待機の動きは `spatialDecor.autoStopMs` で止める（WCAG 2.2.2）
- **WebGL は遅延読み込みだけ。** 初期チャンクに three は 0 バイト。`manualChunks` は使わない
- **kaze-eats で WebGL を使うのは注文追跡の Journey（progress）だけ。** tier が medium 以上・画面内・
  idle のときに DS の `JourneyScene` が遅延で読む。それ以外の面と低性能端末は SVG / CSS の遠近で描く

EN: Data defaults to flat; data is unlit; decor motion always stops; WebGL is
lazy-only with zero bytes of three in initial chunks; kaze-eats uses WebGL only
for the order-tracking Journey (tier ≥ medium, in view, idle).

---

## 第 1 部 インタラクション / Part 1 — Interaction

### 1.1 カメラは周回だけ / Orbit-only camera

視点は「注視点のまわりを回る」周回カメラだけにする。一人称の自由移動（WASD）は
プロダクトの UI では使わない。注視点が画面の中央に残るので迷子にならない。

- 視点は `CameraState`（pitch / bearing / zoom / center）の 4 値で表す。
  リセット・保存・URL 共有・テストが単純になる
- 地図（MapLibre）と three（camera-controls）は同じ `SpatialViewApi` で操作する。
  `ViewControls` も `useSpatialKeyboard` もどちらかを意識しない
- 動かし方は 2 種類。`map`（地面をつかんで動かす）と `orbit`（物を回して見る）。
  制約は `cameraLimitsOf(navigation, encoding)` が決める
- 視点はすべて `clampCamera` を通す。上限は部品の側で強制し、アプリに任せない

EN: Only an orbit camera; no free flight. A view is four values (`CameraState`).
Maps and three share `SpatialViewApi`. Every view passes through `clampCamera`.

### 1.2 入力機器ごとの対応表 / Input mapping

| 操作 / Action        | マウス / Mouse                        | トラックパッド / Trackpad    | タッチ / Touch                | キーボード（フォーカス中だけ）/ Keyboard (focused only) |
| -------------------- | ------------------------------------- | ---------------------------- | ----------------------------- | ------------------------------------------------------- |
| 移動 / Pan           | map: 左ドラッグ。orbit: 右・Shift+左  | 2 本指スクロール（全画面時） | map: 1 本指。埋め込み: 2 本指 | map: 矢印。orbit: Shift+矢印                            |
| 回転 / Rotate        | map: 右・Ctrl/⌘+左。orbit: 左ドラッグ | 2 本指の回転                 | 2 本指のひねり                | map: Shift+←→。orbit: ←→                                |
| 傾き / Pitch         | map: 右ドラッグの上下                 | Shift+2 本指の上下           | 2 本指を揃えて上下            | map: Shift+↑↓。orbit: ↑↓                                |
| 拡大 / Zoom          | ホイール（カーソル位置へ）            | ピンチ（ctrlKey 付き wheel） | ピンチ                        | `+` / `-`（Shift で 2 段）                              |
| 選ぶ / Select        | クリック                              | クリック                     | タップ                        | `]` / `[` で巡回、Enter / Space で選ぶ、`f` で寄る      |
| 戻す / Reset         | `ViewControls` のリセット             | 同左                         | 同左                          | Home / `0`                                              |
| 一段戻る / Step back | —                                     | —                            | —                             | Esc（ドラッグの取消 → 選択の解除 → 全画面を出る）       |

- 中ボタンには何も割り当てない（トラックパッドに無いため）
- トラックパッドの 2 本指スクロールを拡大に割り当てない。ピンチは OS が `ctrlKey` 付きの
  wheel として渡すので、それだけを拡大として扱う。`deltaMode` は正規化する
- 1 文字キー（`f` / `]` / `[` / `0`）は視点の領域にフォーカスがあるときだけ効かせ、
  `aria-keyshortcuts` に載せる（WCAG 2.1.4。スクリーンリーダーの操作キーと衝突させない）
- IME の変換中のキーは扱わない（`spatialKeymap.ignoreWhileComposing`）
- 地図のキーの効きは MapLibre の KeyboardHandler と同じ値にする（DS と地図で同じキーの効きを変えない）

EN: One mapping for all devices; no middle button; pinch is the only trackpad
zoom; single-key shortcuts only while focused; IME composition is ignored; map
keys match MapLibre's keyboard handler.

<!-- spatial:generated:input -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| 入力 / Input          | map        | orbit      | embedded（上書き） |
| --------------------- | ---------- | ---------- | ------------------ |
| `primaryDrag`         | `'pan'`    | `'rotate'` | —                  |
| `secondaryDrag`       | `'rotate'` | `'pan'`    | —                  |
| `modifiedPrimaryDrag` | `'rotate'` | `'pan'`    | —                  |
| `wheel`               | `'dolly'`  | `'dolly'`  | `'none'`           |
| `touchOne`            | `'pan'`    | `'rotate'` | `'none'`           |
| `touchTwo`            | `'dolly'`  | `'dolly'`  | —                  |

| トークン / Token                      | 値 / Value |
| ------------------------------------- | ---------- |
| `spatialInput.pointerSlop.mouse`      | `3`        |
| `spatialInput.pointerSlop.touch`      | `8`        |
| `spatialInput.longPress`              | `500`      |
| `spatialInput.cooperative.embedded`   | `true`     |
| `spatialInput.cooperative.fullscreen` | `false`    |
| `spatialInput.cooperative.hintMs`     | `1500`     |
| `spatialInput.edgePan.zone`           | `32`       |
| `spatialInput.edgePan.maxSpeed`       | `600`      |
| `spatialInput.wheelZoomRate`          | `0.002222` |

| トークン / Token                     | 値 / Value                                         |
| ------------------------------------ | -------------------------------------------------- |
| `spatialKeymap.map.panStep`          | `100`                                              |
| `spatialKeymap.map.bearingStep`      | `15`                                               |
| `spatialKeymap.map.pitchStep`        | `10`                                               |
| `spatialKeymap.orbit.rotateStep`     | `15`                                               |
| `spatialKeymap.orbit.pitchStep`      | `10`                                               |
| `spatialKeymap.orbit.panStep`        | `100`                                              |
| `spatialKeymap.zoom.in`              | `'+', '='`                                         |
| `spatialKeymap.zoom.out`             | `'-', '_'`                                         |
| `spatialKeymap.zoom.step`            | `1`                                                |
| `spatialKeymap.reset`                | `'Home', '0'`                                      |
| `spatialKeymap.frame`                | `'f', 'F'`                                         |
| `spatialKeymap.next`                 | `']'`                                              |
| `spatialKeymap.prev`                 | `'['`                                              |
| `spatialKeymap.select`               | `'Enter', ' '`                                     |
| `spatialKeymap.escapeOrder`          | `'cancelDrag', 'clearSelection', 'exitFullscreen'` |
| `spatialKeymap.ignoreWhileComposing` | `true`                                             |

<!-- /spatial:generated:input -->

### 1.3 クリックとドラッグ、2 本指、協調ジェスチャー / Click vs drag, two-finger gestures, cooperative gestures

- **押してから離すまでの移動で見分ける。** `spatialInput.pointerSlop` 未満なら「選ぶ」、
  以上なら「視点を動かす」。指は揺れるのでマウスより広く取る
- **長押し**（`spatialInput.longPress`）は補助の操作に使う（方位磁針の長押しで真上へ、
  タッチで地面ドラッグを始める）。視点の操作そのものには使わない
- **2 本指の操作はライブラリの既定に従う（DS 独自の固定はしない）。**
  three（camera-controls）の 2 本指は「つまむと寄る・引く、2 本指のまま動かすと
  回す（埋め込みでは平行移動）」で、ひねって回す操作は持たない。地図（MapLibre）は
  つまむ・ひねるを同時に受け、小さなひねりはライブラリのしきい値で無視される。
  方位をずらしたくないときは方位磁針（押すと北）で戻す
- **ページに埋め込んだ 3D は協調ジェスチャー。** 修飾キーなしのホイールと 1 本指は
  ページのスクロールに譲る（`spatialInput.bindings.embedded`）。受け付けなかったときは
  `GestureHint` を `spatialInput.cooperative.hintMs` だけ重ねる。`preventDefault` はしない。
  全画面の地図（sky-kaze の監視など）と「大きく開く」のダイアログの中では外す
- camera-controls が付ける `touch-action: none` はページのスクロールを奪うので
  `pan-x pan-y` に戻し、2 本指の `touchstart` だけを止める

EN: Distinguish click from drag by travel (`pointerSlop`); long-press is for
secondary actions only; two-finger gestures follow the library defaults
(camera-controls has no twist-rotate; MapLibre ignores small twists); embedded
scenes yield the wheel and one-finger drag to the page and show `GestureHint`.

### 1.4 ホバーは輪郭で示す / Hover is an outline

ホバーで対象を浮かせたり拡大したりしない。**高さは量を表す**ので、浮かせると
量が変わったように見える。輪郭の太さ（`spatialEmphasis.hover.outline`）で示し、
補足は `spatialEmphasis.tooltipDelay` 待ってから出す。タッチにはホバーが無いので、
1 回目のタップで選択と名札を同時に出す。

EN: Never lift or scale on hover (height encodes quantity). Use an outline;
delay tooltips; on touch, the first tap selects and shows the label.

### 1.5 選択、x-ray、画面外の対象 / Selection, x-ray, off-screen targets

- 選択は色だけでなく輪郭の太さ（`spatialEmphasis.selected.outline`）で示す。
  地図のマーカー（`mapMarker.stroke.selected`）と同じ値
- 選んだ対象・異常の対象が手前の物に隠れたら、隠れた部分を破線の輪郭で透かし
  （`spatialEmphasis.occluded`）、遮っている物を薄くする（`spatialEmphasis.occluderFade`）
- 選んだ対象が画面の外に出たら、縁に方向の印を出す（`OffscreenIndicator`、`spatialHit.offscreen`）。
  押すとその対象へ寄る
- 選択は `SceneObjectList`（DOM の表）と双方向に同期する。どちらで選んでも同じ状態
- 巡回の順は画面上の位置ではなくデータの優先度（`traversalOrder`）。回すたびに順序を変えない
- 候補が `spatialHit.disambiguateGap` 以内に複数あれば、どれを選ぶかを一覧で尋ねる

EN: Selection uses outline weight, not colour alone; occluded parts are drawn
as a dashed x-ray outline; off-screen selections get an edge indicator; the 3D
view and `SceneObjectList` stay in sync; traversal follows data priority.

### 1.6 遷移の順序、慣性、追従、リセットと北への吸着 / Transitions, inertia, follow, reset, north snap

- **平面 → 立体は「傾ける → 立てる」の順。** 視点を傾け（`spatialMotion.tilt`）てから柱を
  立てる（`rise`、1 本ずつ `riseStagger` ずらす）。戻りは逆順で、各時間は `exitRatio` 倍
  （`sink` → `flatten`）。同時に動かすと、何が変わったのか読めない
- **自動の視点移動は `transitionPlan` に従う。** 近ければ jump / ease、回転量が
  `spatialMotion.crossfadeAboveDeg` を超えるなら飛ばずに結果の視点へ溶かす（crossfade）。
  時間は `spatialMotion.flyMax` を超えない。回転は `maxRotateSpeed`、傾きは `maxPitchSpeed` が上限。
  遠回りの向きには回さない（`shortestBearingDelta`）
- **慣性はパンにだけ付ける**（`spatialInertia.pan`）。回転と傾きは手を離した瞬間に止める。
  地図（MapLibre）のパンは `spatialInertia.pan` を `dragPan` に渡す（`maxDuration` は
  MapLibre に指定が無く、ライブラリの内部の上限に従う）。MapLibre の回転の慣性は
  ライブラリの内部で固定されているため、これだけは例外として残る。
  three の視点（camera-controls）は対象の周りを回る操作が主で、パンも含めて**慣性を
  付けない**（`draggingSmoothTime` 0）。ホイールの拡大だけ `wheelZoomSmoothing` で
  滑らかにし、reduced motion ではそれも 0 にする。reduced motion では `jumpTo` にする
- **追従は、手でパンしたら止め、拡大・回転では続ける。** 1 回の移動は `spatialMotion.follow`。
  止まったら `FollowChip` を「追従を再開」に変える
- **リセットは常に 1 手で届く。** `ViewControls` のリセットは home 以外のとき有効（`isAtHome`）。
  方位磁針を押すと北向き、長押しで真上にも戻す（`resetNorth({ topDown: true })`）。
  勝手に home へ戻す自動リセットはしない
- **北への吸着。** 北から `spatialCamera.bearingSnap` 以内で手を離したら北へ寄せる
- **読み上げは一連の操作に 1 回だけ。** moveend の後に要約を polite で読む（`SceneAnnouncer`）。
  操作のたびには読まない

EN: Tilt first, then raise columns; reverse on exit at `exitRatio`. Automatic
moves follow `transitionPlan` (jump / ease / crossfade) within `flyMax` and the
speed caps. Inertia on pan only. Follow stops on pan, continues on zoom/rotate.
Reset is always one action away; the compass long-press returns to top-down.
Snap to north within `bearingSnap`. Announce once per gesture.

<!-- spatial:generated:motion -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| トークン / Token                    | 値 / Value                     |
| ----------------------------------- | ------------------------------ |
| `spatialMotion.focus`               | `800`                          |
| `spatialMotion.reset`               | `800`                          |
| `spatialMotion.tilt`                | `900`                          |
| `spatialMotion.rise`                | `700`                          |
| `spatialMotion.riseStagger`         | `40`                           |
| `spatialMotion.sink`                | `525`                          |
| `spatialMotion.flatten`             | `675`                          |
| `spatialMotion.follow`              | `400`                          |
| `spatialMotion.flyMax`              | `950`                          |
| `spatialMotion.exitRatio`           | `0.75`                         |
| `spatialMotion.crossfade`           | `180`                          |
| `spatialMotion.crossfadeAboveDeg`   | `108`                          |
| `spatialMotion.journeyIntro`        | `1200`                         |
| `spatialMotion.maxRotateSpeed`      | `90`                           |
| `spatialMotion.maxPitchSpeed`       | `45`                           |
| `spatialInertia.pan.maxSpeed`       | `1400`                         |
| `spatialInertia.pan.deceleration`   | `2500`                         |
| `spatialInertia.pan.linearity`      | `0.3`                          |
| `spatialInertia.pan.maxDuration`    | `600`                          |
| `spatialInertia.pan.easing`         | `'cubic-bezier(0, 0, 0.3, 1)'` |
| `spatialInertia.rotate`             | `null`                         |
| `spatialInertia.pitch`              | `null`                         |
| `spatialInertia.wheelZoomSmoothing` | `120`                          |

<!-- /spatial:generated:motion -->

### 1.7 地面ドラッグと MoveMode / Ground drag and MoveMode

立体の中で物を動かすときは、既定で地面（水平面）に沿わせる。2D の画面で 3 軸を
動かすと奥行き方向の位置が決まらないため。

- Shift で 1 軸に固定、Alt で高さ方向だけ、Alt+Shift で格子への吸着を外す
- 動かしている間は地面への影と垂線を描く（置いた瞬間にも奥行きが読める）
- Esc で元の位置へ戻す。画面の縁に寄せたら視点を送る（`spatialInput.edgePan`）
- **ドラッグには必ず代わりの操作を付ける（WCAG 2.5.7）。** `MoveMode`: Enter で入り、
  矢印で 1 目、Shift+矢印で 10 目、PageUp / PageDown で上下、Enter で確定、Esc で取消。
  確定と取消は読み上げる。タッチでは操作メニューから入る。数値の入力でも動かせる

EN: Drags are constrained to the ground plane, with axis lock, vertical mode,
shadow and plumb line, Esc to cancel and edge panning. Every drag has a keyboard
`MoveMode` alternative and numeric input (WCAG 2.5.7).

### 1.8 1 画面に 1 視点 / One viewpoint per screen

操作できる 3D の視点は 1 画面に 1 つまで。並べて比べたいときは、同じ `CameraState` を
共有する同期した表示にする。独立に回せる視点が 2 つあると、どちらがどの向きか分からない。

EN: At most one interactive viewpoint per screen; comparisons share one
`CameraState`.

<!-- spatial:generated:emphasis -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| トークン / Token                   | 値 / Value |
| ---------------------------------- | ---------- |
| `spatialEmphasis.hover.outline`    | `2`        |
| `spatialEmphasis.hover.lift`       | `0`        |
| `spatialEmphasis.selected.outline` | `3.5`      |
| `spatialEmphasis.tooltipDelay`     | `300`      |
| `spatialEmphasis.occluded.opacity` | `0.6`      |
| `spatialEmphasis.occluded.dash`    | `4, 3`     |
| `spatialEmphasis.occluderFade`     | `0.3`      |
| `spatialHit.fine`                  | `24`       |
| `spatialHit.coarse`                | `44`       |
| `spatialHit.disambiguateGap`       | `8`        |
| `spatialHit.offscreen.edgeInset`   | `16`       |
| `spatialHit.offscreen.size`        | `24`       |

<!-- /spatial:generated:emphasis -->

---

## 第 2 部 人間工学 / Part 2 — Ergonomics

### 2.1 pitch、FOV、ロール / Pitch, FOV, roll

- **pitch の上限は `spatialCamera.pitch.max`。** これを超えると奥が潰れ、地平と空が画面に入って
  距離も量も読めない。立体の既定（`preset.tilted`）は上限の手前に置く
- **FOV は `spatialCamera.fov` に固定する。** 外接球が画面に収まる距離が半径の約 3.16 倍になる値。
  広げると手前が歪み周辺の動きが増えて酔う。ズームの代わりに FOV を変えない（ドリーズーム禁止）。
  スマホの縦向きでも同じ値を使い、画角で埋め合わせない
- **ロールは 0。** 地平が傾くと前庭の感覚と映像が食い違い、強い酔いを招く。真下への回り込みも禁止
  （orbit の pitch は `spatialCamera.orbit.pitch` の範囲）

EN: Pitch is capped; FOV is fixed (no dolly-zoom, no compensation on portrait
phones); roll is always zero.

<!-- spatial:generated:camera -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| トークン / Token                       | 値 / Value       |
| -------------------------------------- | ---------------- |
| `spatialCamera.fov`                    | `36.87`          |
| `spatialCamera.fovRange.min`           | `30`             |
| `spatialCamera.fovRange.max`           | `45`             |
| `spatialCamera.roll`                   | `0`              |
| `spatialCamera.pitch.min`              | `0`              |
| `spatialCamera.pitch.max`              | `60`             |
| `spatialCamera.orbit.pitch.min`        | `15`             |
| `spatialCamera.orbit.pitch.max`        | `80`             |
| `spatialCamera.orbit.bearingFromHome`  | `45`             |
| `spatialCamera.orbit.distance.min`     | `1.5`            |
| `spatialCamera.orbit.distance.max`     | `6`              |
| `spatialCamera.orbit.orthoZoom.min`    | `0.5`            |
| `spatialCamera.orbit.orthoZoom.max`    | `4`              |
| `spatialCamera.bearingSnap`            | `7`              |
| `spatialCamera.zoom.min`               | `2.5`            |
| `spatialCamera.zoom.max`               | `18`             |
| `spatialCamera.preset.top.pitch`       | `0`              |
| `spatialCamera.preset.top.bearing`     | `0`              |
| `spatialCamera.preset.oblique.pitch`   | `35`             |
| `spatialCamera.preset.oblique.bearing` | `-20`            |
| `spatialCamera.preset.tilted.pitch`    | `55`             |
| `spatialCamera.preset.tilted.bearing`  | `-12`            |
| `spatialCamera.preset.iso.pitch`       | `55`             |
| `spatialCamera.preset.iso.bearing`     | `-45`            |
| `spatialCamera.preset.front.pitch`     | `90`             |
| `spatialCamera.preset.front.bearing`   | `0`              |
| `spatialCamera.preset.side.pitch`      | `90`             |
| `spatialCamera.preset.side.bearing`    | `90`             |
| `spatialCamera.preset.hero.pitch`      | `20`             |
| `spatialCamera.preset.hero.bearing`    | `-24`            |
| `spatialCamera.projection.compare`     | `'orthographic'` |
| `spatialCamera.projection.shape`       | `'orthographic'` |
| `spatialCamera.projection.progress`    | `'perspective'`  |
| `spatialCamera.projection.geo`         | `'perspective'`  |

<!-- /spatial:generated:camera -->

### 2.2 3D 酔い / Motion sickness

酔いは「目に見える動き」と「体が感じる動き」の食い違いで起きる。原因ごとに抑える。

| 原因 / Cause                 | 抑え方 / Mitigation                                                              |
| ---------------------------- | -------------------------------------------------------------------------------- |
| 予期しない視点の動き         | 自動の移動は短く・遅く（`spatialMotion`）。data の自動回転は禁止                 |
| 手を離した後も回り続ける     | 回転と傾きに慣性を付けない                                                       |
| 地平の傾き・上下の反転       | ロール 0、pitch の上限、真下へ回り込ませない                                     |
| 広い画角と周辺の流れ         | FOV を固定する                                                                   |
| 回転と拡大が同時に大きく動く | 回転量が大きいときは crossfade（`transitionPlan`）                               |
| コマ落ち                     | tier を自動で下げる（`spatialTier.downgrade`）                                   |
| 読んでいる最中に背景が動く   | 意匠の動きは遅く小さく、`spatialDecor.autoStopMs` で止める。操作を始めたら止める |

EN: Sickness comes from a mismatch between seen and felt motion; each cause has
a matching limit.

### 2.3 奥行きの手がかりは 2 つ以上 / At least two depth cues

両眼立体視や運動視差だけに頼らない（片眼の人、立体視のできない人、動きを止めた人がいる）。
必ず **遮蔽** と **接地影** の 2 つを持ち、透視・格子・大気遠近（decor のみ）で補う。
運動視差は補助で、reduced motion では消える前提にする。

EN: Never rely on stereo or motion parallax alone. Always occlusion plus a
contact shadow; perspective, grid and (decor-only) fog are extras.

### 2.4 遮蔽 / Occlusion

3D は視点によって情報が隠れる。平面では起きない欠落なので、部品の側で防ぐ。
選んだ対象・異常の対象は x-ray の輪郭で必ず見せる（1.5）。名札は深度テストなしで
最前面に置き、重なったら消さずに畳む（`declutter`）。柱は不透明度を下げて奥を透かす
（`mapColumn.opacity`）。

EN: Selected and alerting targets are always revealed by x-ray outlines; labels
render on top and are decluttered, never removed.

### 2.5 ビルボード / Billboards

文字は 3D の面に貼らず、常に正面を向く DOM の名札（`Label3D`）で描く。透視で縮めない
（`spatialLabel.sizeAttenuation`）。最小の文字・数値の文字・縁取り・コントラストは下の表。
傾けてよい上限を超えるなら正面を向ける。出す数には上限を持ち、超えた分は畳む。

EN: Text is a DOM billboard (`Label3D`), never a texture; no size attenuation;
minimum sizes, halo and contrast below.

<!-- spatial:generated:label -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| トークン / Token               | 値 / Value    |
| ------------------------------ | ------------- |
| `spatialLabel.minFontPx`       | `12`          |
| `spatialLabel.numberFontPx`    | `14`          |
| `spatialLabel.haloPx`          | `2`           |
| `spatialLabel.minContrast`     | `4.5`         |
| `spatialLabel.maxSkewDeg`      | `15`          |
| `spatialLabel.maxLabels`       | `50`          |
| `spatialLabel.sizeAttenuation` | `false`       |
| `spatialLabel.overflow`        | `'declutter'` |

<!-- /spatial:generated:label -->

### 2.6 当たり判定の補正 / Hit-target correction

透視では奥の物ほど小さくなり、押せなくなる。当たり判定は見た目と切り離し、画面上の大きさで
保証する（`projectedHitRadius`）。指（coarse）は `spatialHit.coarse`、マウス・ペン（fine）は
`spatialHit.fine` を下回らない（WCAG 2.5.8）。重なった候補は選択中 > 異常 > 手前の順に優先し、
近すぎるときは一覧で尋ねる。

EN: Hit areas are sized in screen space (`projectedHitRadius`): never below the
coarse / fine minimums; overlaps resolve by priority or a disambiguation list.

### 2.7 reduced motion で止めるもの・残すもの / What reduced motion stops and keeps

| 止める / Stop                               | 残す / Keep                                  |
| ------------------------------------------- | -------------------------------------------- |
| 視点の移動（jump にする）                   | 手で回す・寄せる操作そのもの                 |
| 慣性                                        | 柱の高さ（量）                               |
| 柱が立ち上がる・沈む動き                    | 静止した陰影・接地影                         |
| 平面 ⇔ 立体の遷移（結果へ即時に切り替える） | 遮蔽と x-ray                                 |
| 追従のなめらかな移動                        | 透視・正射影                                 |
| 視差・ポインタ追従の傾き                    | 平面 ⇔ 立体の切替（即時）                    |
| 意匠の動き（WebGL の意匠は読み込まない）    | 意匠の静止画（poster）・CSS の静止した重なり |
| Journey の最初の見せ方（intro）             | 進み具合の線と点                             |

判定は OS の `prefers-reduced-motion` と、DS の設定（`SpatialPreferences` の motion）の OR。

EN: Reduced motion removes every automatic movement but keeps all information
(height, shading, occlusion, the flat/3D switch). It is the OR of the OS setting
and the in-app preference.

<!-- spatial:generated:reduced -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| 時間 / Duration（ms）             | 通常 / Default | reduced |
| --------------------------------- | -------------- | ------- |
| `spatialDuration('focus')`        | `800`          | `0`     |
| `spatialDuration('reset')`        | `800`          | `0`     |
| `spatialDuration('tilt')`         | `900`          | `0`     |
| `spatialDuration('rise')`         | `700`          | `0`     |
| `spatialDuration('riseStagger')`  | `40`           | `0`     |
| `spatialDuration('sink')`         | `525`          | `0`     |
| `spatialDuration('flatten')`      | `675`          | `0`     |
| `spatialDuration('follow')`       | `400`          | `0`     |
| `spatialDuration('flyMax')`       | `950`          | `0`     |
| `spatialDuration('crossfade')`    | `180`          | `0`     |
| `spatialDuration('journeyIntro')` | `1200`         | `0`     |

| CSS 変数 / CSS variable | 通常 / Default | reduced  |
| ----------------------- | -------------- | -------- |
| `--kaze-3d-perspective` | `1000px`       | `1000px` |
| `--kaze-3d-tilt-text`   | `4deg`         | `0deg`   |
| `--kaze-3d-tilt-art`    | `6deg`         | `0deg`   |
| `--kaze-3d-lift`        | `8px`          | `0px`    |
| `--kaze-3d-parallax`    | `8px`          | `0px`    |
| `--kaze-3d-layer-gap`   | `46px`         | `46px`   |
| `--kaze-3d-return`      | `320ms`        | `0ms`    |

<!-- /spatial:generated:reduced -->

### 2.8 tier と電池 / Render tier and battery

端末の力で描画の段（`RenderTier`）を決め、意匠から先に省く。どの段でも情報は欠けない。

| tier     | 決め方 / Condition                                                                         |
| -------- | ------------------------------------------------------------------------------------------ |
| `off`    | WebGL が無い・forced-colors・利用者が off を選んだ                                         |
| `low`    | ソフトウェア描画（`SOFTWARE_RENDERER_PATTERN`）・コア数やメモリが下限以下・Save-Data・電池 |
| `medium` | coarse pointer、または判定できない（Safari は GPU 名を隠す）                               |
| `high`   | それ以外                                                                                   |

- WebGL のコンストラクタが無ければ `getContext` を呼ばずに off。あれば
  `failIfMajorPerformanceCaveat` を付けて 1 回だけ試す
- 実測の fps が下限を下回り続けたら 1 段下げる（`spatialTier.downgrade`）
- localStorage の `TIER_OVERRIDE_KEY` と URL の `?{TIER_OVERRIDE_PARAM}=` で固定できる（検査・不具合の再現用）
- 描画は `frameloop='demand'`。画面外（IntersectionObserver）とタブが隠れたとき（visibilitychange）は止める
- 同時に生かす canvas は `spatialTier.maxLiveContexts` まで（canvasBudget）。超えたものは平面・静止画に戻す
- context lost になったら平面表示に戻し、読み上げで知らせ、再表示のボタンを出す

EN: Tier is chosen from device capability and lowered on sustained low fps;
decor degrades first; information never does. Rendering is on demand and stops
off-screen or in hidden tabs; at most `maxLiveContexts` canvases live at once;
context loss falls back to flat with an announcement.

<!-- spatial:generated:tier -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| tier     | dprMax | antialias | data      | decor      |
| -------- | ------ | --------- | --------- | ---------- |
| `high`   | `2`    | `true`    | `'webgl'` | `'webgl'`  |
| `medium` | `1.5`  | `true`    | `'webgl'` | `'webgl'`  |
| `low`    | `1`    | `false`   | `'webgl'` | `'css'`    |
| `off`    | `1`    | `false`   | `'flat'`  | `'poster'` |

| トークン / Token                    | 値 / Value                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| `spatialTier.downgrade.minFps`      | `24`                                                                         |
| `spatialTier.downgrade.sustainMs`   | `2000`                                                                       |
| `spatialTier.downgrade.maxCores`    | `2`                                                                          |
| `spatialTier.downgrade.maxMemoryGb` | `2`                                                                          |
| `spatialTier.downgrade.minBattery`  | `0.2`                                                                        |
| `spatialTier.downgrade.saveData`    | `true`                                                                       |
| `spatialTier.maxLiveContexts`       | `2`                                                                          |
| `spatialShadow.cast.mapSize.high`   | `2048`                                                                       |
| `spatialShadow.cast.mapSize.medium` | `1024`                                                                       |
| `spatialShadow.cast.mapSize.low`    | `0`                                                                          |
| `spatialBreakpoint.flatBelowPx`     | `480`                                                                        |
| `SOFTWARE_RENDERER_PATTERN`         | `/swiftshader\|llvmpipe\|softpipe\|software\|basic render\|mesa offscreen/i` |
| `TIER_OVERRIDE_KEY`                 | `'kaze:3d-tier'`                                                             |
| `TIER_OVERRIDE_PARAM`               | `'3d'`                                                                       |

<!-- /spatial:generated:tier -->

### 2.9 forced-colors / Forced colors

Windows のハイコントラストなど `forced-colors: active` では tier を off にし、
data は表（`SceneObjectList`）と平面で出す。意匠は描かない。輪郭や選択は system color
（`Highlight` / `CanvasText`）で描き、色だけに頼らない。

EN: Under `forced-colors: active`, tier is off: data is shown as a table and
flat view; decor is hidden; outlines use system colours.

### 2.10 幅 480 未満 / Narrow screens

幅が `spatialBreakpoint.flatBelowPx` 未満の画面では、立体を選んでいても平面で描く。
指で 2 本指の操作をする余地が無く、名札も重なるため。意匠は静止画にする。

EN: Below `flatBelowPx`, data renders flat even if 3D was chosen; decor is a
still image.

---

## 第 3 部 デザイニング / Part 3 — Designing

### 3.1 1 つの物理 / One physics

光は画面の上手前から 1 つ。2D の elevation（影は x=0、下に落ちる）と同じ向きにし、
3D の影も画面の下へ落とす。左右には振らない。同じ画面でカードの影と立体の影の向きが
ずれると、空間が 2 つあるように見える。

EN: One key light from top-front, matching 2D elevation; shadows fall down the
screen, never sideways.

### 3.2 data は無照明 / Data is unlit

情報の立体は光を使わない。`MeshBasicMaterial` に状態色をそのまま載せ、面ごとに係数
（`spatialShade`）を掛けて上面・光の側・影の側を描き分ける。`toneMapped=false`、
柱や箱は `InstancedMesh` で 1 回の描画にする。光やトーンマッピングは色をずらし、
6 テーマで同じ色が同じ意味に読めなくなるため（ΔE は check:3d-render が測る）。

EN: Data uses `MeshBasicMaterial` with face factors (`spatialShade`),
`toneMapped=false` and instancing, so state colours read identically across all
six themes.

### 3.3 decor の光と 6 テーマ / Decor lighting across six themes

意匠だけが光を持つ（`KazeLighting`）。主光は和紙寄りの暖白、補助光、半球光（空はテーマの
背景色、地は地図の地色）、ダークだけのリムライト（primary の淡色。Monotone では無彩色）。
色は `sceneTheme` がテーマのパレットから導き、直値を書かない。Kaze / Dracula / Monotone ×
Light / Dark の 6 テーマで自動で切り替わる。

EN: Only decor is lit (`KazeLighting`): warm key, fill, hemisphere from theme
background and map ground, rim light in dark mode only. Colours come from the
theme via `sceneTheme`.

### 3.4 材質、影 / Materials and shadows

- 材質は和紙（washi）・墨（sumi、輪郭線を伴う）・霞（kasumi、奥の薄い層）の 3 つ。
  鏡面・金属・屈折は使わない（`spatialMaterial.maxMetalness`、`transmission: false`）。
  映り込みは色の意味を壊し、ハイライトは文字のコントラストを落とす
- 影は二層。対象の直下を締める接地影と、方向のある落ち影。elevation の「近接影 + 遠方影」と
  同じ構造。low では落ち影を描かず、接地影だけで接地感を残す
- 影は情報の対象から地面へ落とすだけ。意匠の影を情報の上に、名札や UI に落とさない

EN: Three materials only (washi, sumi, kasumi); no metal, mirror or
transmission. Two-layer shadows like 2D elevation; never cast decor shadows on
information or UI.

<!-- spatial:generated:light -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| トークン / Token                          | 値 / Value     |
| ----------------------------------------- | -------------- |
| `spatialShade.top`                        | `1`            |
| `spatialShade.sideLit`                    | `0.88`         |
| `spatialShade.sideShade`                  | `0.76`         |
| `spatialLight.key.azimuth`                | `0`            |
| `spatialLight.key.elevation`              | `60`           |
| `spatialLight.key.intensity.light`        | `1`            |
| `spatialLight.key.intensity.dark`         | `0.55`         |
| `spatialLight.key.color`                  | `'#F7F4EE'`    |
| `spatialLight.fill.azimuth`               | `180`          |
| `spatialLight.fill.elevation`             | `30`           |
| `spatialLight.fill.intensity`             | `0.25`         |
| `spatialLight.rim.azimuth`                | `180`          |
| `spatialLight.rim.elevation`              | `25`           |
| `spatialLight.rim.intensity.light`        | `0`            |
| `spatialLight.rim.intensity.dark`         | `0.8`          |
| `spatialLight.hemisphere.intensity.light` | `0.6`          |
| `spatialLight.hemisphere.intensity.dark`  | `0.35`         |
| `spatialLight.ambientMin`                 | `0.35`         |
| `spatialLight.toneMapping.decor`          | `'ACESFilmic'` |
| `spatialLight.toneMapping.data`           | `'none'`       |
| `spatialShadow.cast.opacity.light`        | `0.18`         |
| `spatialShadow.cast.opacity.dark`         | `0.45`         |
| `spatialShadow.cast.mapSize.high`         | `2048`         |
| `spatialShadow.cast.mapSize.medium`       | `1024`         |
| `spatialShadow.cast.mapSize.low`          | `0`            |
| `spatialShadow.cast.rgb.light`            | `'15, 23, 42'` |
| `spatialShadow.cast.rgb.dark`             | `'0, 0, 0'`    |
| `spatialShadow.contact.opacity.light`     | `0.25`         |
| `spatialShadow.contact.opacity.dark`      | `0.5`          |
| `spatialShadow.contact.blurRatio`         | `2.5`          |
| `spatialMaterial.washi.roughness`         | `0.9`          |
| `spatialMaterial.washi.metalness`         | `0`            |
| `spatialMaterial.sumi.roughness`          | `0.7`          |
| `spatialMaterial.sumi.metalness`          | `0`            |
| `spatialMaterial.sumi.edge`               | `true`         |
| `spatialMaterial.kasumi.opacity.min`      | `0.12`         |
| `spatialMaterial.kasumi.opacity.max`      | `0.24`         |
| `spatialMaterial.kasumi.depthWrite`       | `false`        |
| `spatialMaterial.maxMetalness`            | `0.1`          |
| `spatialMaterial.transmission`            | `false`        |

<!-- /spatial:generated:light -->

### 3.5 カメラと投影 / Camera and projection

| 符号化 / Encoding | 何を表すか                     | 投影 / Projection | 既定の視点 / Home    |
| ----------------- | ------------------------------ | ----------------- | -------------------- |
| `compare`         | 行列の量を比べる（負荷・OD）   | 正射影            | top（立体は iso）    |
| `shape`           | 形と配置（積み付け）           | 正射影            | top（front / side）  |
| `progress`        | 進み具合・道のり（Journey）    | 透視              | 固定の斜め           |
| `geo`             | 地図の上の量（拠点の柱・高度） | 透視              | top（立体は tilted） |

比べるものは正射影にする（奥が縮まないので高さを比べられる）。透視は道のりや地図のように
「どこにあるか」を読ませるときに使う。名前付きの視点は `spatialCamera.preset`、投影は
`spatialCamera.projection`（2.1 の表）。意匠の視点は hero で、操作を受けない。

EN: Compare and shape use orthographic projection; progress and geo use
perspective. Presets and projections live in `spatialCamera`.

### 3.6 被写界深度と霧 / Depth of field and fog

data では被写界深度も霧も使わない（ぼけた数字は読めない。霞んだ対象は WCAG 1.4.11 を満たせない）。
decor では背景の層だけをぼかし、焦点は情報の面に固定する。霧は decor の奥行きの手がかりとして
使ってよいが、名札と data は霧の対象から外す。

EN: No depth of field or fog on data. Decor may blur only its backdrop layer and
may use fog; labels and data are excluded.

### 3.7 奥行きの階層 / Depth layers

重なりの順を描画順のトークンにする（`spatialDepth.layer`）。地図の「対象 → 名札 → 経路 →
柱 → 地」の奥に意匠の層、手前に HTML の UI。ダイアログ・フォーム・カードは 3D の中に描かない
（文字のにじみ、フォーカス、読み上げを失う）。CSS 3D の意匠は `--kaze-3d-*` の変数で層を重ね、
文字は Z=0 に置く。

EN: Stacking order is a token (`spatialDepth.layer`): decor behind, HTML UI in
front. Never render dialogs, forms or cards inside WebGL. CSS 3D decor stacks
with `--kaze-3d-*` and keeps text at Z=0.

<!-- spatial:generated:depth -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| トークン / Token                    | 値 / Value                                      |
| ----------------------------------- | ----------------------------------------------- |
| `spatialDepth.layer.backdrop`       | `0`                                             |
| `spatialDepth.layer.ground`         | `10`                                            |
| `spatialDepth.layer.column`         | `20`                                            |
| `spatialDepth.layer.route`          | `30`                                            |
| `spatialDepth.layer.label`          | `40`                                            |
| `spatialDepth.layer.target`         | `50`                                            |
| `spatialDepth.layer.overlay`        | `100`                                           |
| `spatialDepth.fog.near`             | `1.5`                                           |
| `spatialDepth.fog.far`              | `4`                                             |
| `spatialDepth.fog.maxOpacity`       | `0.4`                                           |
| `spatialDepth.fog.intent`           | `'decor'`                                       |
| `spatialDepth.dof.data`             | `false`                                         |
| `spatialDepth.dof.decorMaxBlurPx`   | `6`                                             |
| `spatialDecor.perspective`          | `1000`                                          |
| `spatialDecor.tiltText`             | `4`                                             |
| `spatialDecor.tiltArt`              | `6`                                             |
| `spatialDecor.lift`                 | `8`                                             |
| `spatialDecor.layerGap`             | `46`                                            |
| `spatialDecor.returnMs`             | `320`                                           |
| `spatialDecor.parallax.pointerPx`   | `8`                                             |
| `spatialDecor.parallax.scrollRatio` | `0.15`                                          |
| `spatialDecor.maxRotateDegPerSec`   | `4`                                             |
| `spatialDecor.minLoopMs`            | `12000`                                         |
| `spatialDecor.autoStopMs`           | `5000`                                          |
| `spatialDecor.maxPerViewport`       | `1`                                             |
| `spatialDecor.behindTextMaxOpacity` | `0.24`                                          |
| `spatialDecor.fps`                  | `30`                                            |
| `spatialDecor.forbiddenColors`      | `'beni', 'success', 'warning', 'error', 'info'` |
| `spatialDecor.easing`               | `'cubic-bezier(0.33, 0, 0, 1)'`                 |

<!-- /spatial:generated:depth -->

### 3.8 世界観 / World

風シリーズの立体の世界観は「墨・和紙・風」。宙に浮かぶ薄い和紙の層、縁を締める墨の細い線、
浅葱色で流れる風。艶・ネオン・ガラス調にはしない。

- 製品ごとに基本立体を 1 つ持つ（`spatialWorld`）。どの製品も同じ素材と光で描く
- **ロゴは立体にしない。** ロゴは平面のまま、世界観は基本立体で出す
- 紅と状態色（成功・警告・エラー・情報）は意匠に使わない（`spatialDecor.forbiddenColors`）。
  強調と状態のために取っておく
- 文字の背後に来る意匠は不透明度を抑える（`spatialDecor.behindTextMaxOpacity`）

EN: The world is ink, washi paper and wind. Each product has one primitive
(`spatialWorld`); logos stay flat; beni and state colours are reserved and never
used in decor.

<!-- spatial:generated:world -->

_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_

| トークン / Token         | 値 / Value      |
| ------------------------ | --------------- |
| `spatialWorld.kaze`      | `'sphere'`      |
| `spatialWorld.eats`      | `'cube'`        |
| `spatialWorld.logistics` | `'tetrahedron'` |
| `spatialWorld.neutral`   | `'cylinder'`    |

<!-- /spatial:generated:world -->

### 3.9 使い分けの規則 / When to use which

1. **まず役割を決める。** 量・位置・形・進み具合を読ませるなら data、世界観なら decor。
   両方を 1 つの部品に混ぜない（`intent` は必須で、既定値を持たない）
2. **手段は梯子の下から選ぶ。** 平面（SVG / DOM）→ CSS の遠近 → WebGL。目的が下の段で
   果たせるなら上に登らない。data の WebGL は利用者が「立体」を選んだときに読み、
   decor の WebGL は LP のヒーローだけ
3. **置き場所の表に従う。** どの面に何を置いてよいかは
   [design_philosophy.md](./design_philosophy.md)「空間（3D）の構造」の表が正
4. **下限を測る。** 当たり判定・名札・コントラスト・reduced motion・tier off の表示を実際に確かめる

EN: Decide the role first (data or decor, never both); climb the ladder (flat →
CSS perspective → WebGL) only as far as needed; follow the placement table;
measure the minimums.

### 3.10 S 規則 / S rules

禁止パターンの「空間（3D）」は [prohibited.md](./prohibited.md) にある（生成物。単一ソースは
`scripts/lib/ds-rules.mjs`）。各規則が何に止められているかも同じ表に書いてある。

| ID  | 要点 / Gist                                                 | 本文 / Section |
| --- | ----------------------------------------------------------- | -------------- |
| S01 | three を import してよいのは runtime だけ                   | 3.9            |
| S02 | 外部の資産を取りに行く drei 部品を使わない                  | 2.5、3.3       |
| S03 | data の既定は平面。DOM の等価物を持つ                       | 1.5、3.9       |
| S04 | 高さだけで量を示さない                                      | 1.4            |
| S05 | 意匠に状態色・数値・フォーカスを持たせない                  | 3.8            |
| S06 | 作業面に意匠を置かない。焦点の意匠は 1 viewport に 1 つ     | 3.9            |
| S07 | pitch・FOV・ロール・慣性・自動回転の上限                    | 1.6、2.1       |
| S08 | reduced motion で動きを残さない                             | 2.7            |
| S09 | スクロールを奪わない                                        | 1.3            |
| S10 | 文字を WebGL の中に描かない                                 | 2.5            |
| S11 | manualChunks・同期読み込みをしない                          | 2.8            |
| S12 | 描き続けない（`frameloop='always'` 禁止）                   | 2.8            |
| S13 | アプリに直値・ライブラリ既定の操作 UI・立体のロゴを置かない | 1.1、3.8       |

EN: The S rules are generated into `prohibited.md` from `ds-rules.mjs`,
together with what enforces each one.
