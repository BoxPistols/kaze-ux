import AddIcon from '@mui/icons-material/Add'
import CenterFocusStrongIcon from '@mui/icons-material/CenterFocusStrong'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import NavigationIcon from '@mui/icons-material/Navigation'
import OpenInFullIcon from '@mui/icons-material/OpenInFull'
import RemoveIcon from '@mui/icons-material/Remove'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import RotateLeftIcon from '@mui/icons-material/RotateLeft'
import RotateRightIcon from '@mui/icons-material/RotateRight'
import {
  Box,
  ToggleButtonGroup as MuiToggleButtonGroup,
  type SxProps,
  type Theme,
} from '@mui/material'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'

import { IconButton } from '@/components/ui/icon-button'
import { ToggleButton } from '@/components/ui/toggle-button'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import { touchTargets } from '@/themes/breakpoints'
import { sameCamera } from '@/themes/spatialMath'
import {
  spatialCamera,
  spatialInput,
  spatialKeymap,
} from '@/themes/spatialTokens'
import { COARSE_POINTER_QUERY } from '@/themes/touchTarget'
import type { CameraState, SpatialViewApi } from '@/types/spatial'

/** ViewControls に並べられる視点（文言は messages.spatial.controls.presets） */
export type ViewControlPreset = 'top' | 'iso' | 'front' | 'side'

export interface ViewControlAction {
  id: string
  label: string
  icon: ReactNode
  onClick: () => void
  /** Tooltip に添えるキー（例: 'F'） */
  shortcut?: string
  disabled?: boolean
}

export interface ViewControlsProps {
  api: SpatialViewApi | null | undefined
  /** 既定の視点。省略時は api を受け取った時点の視点 */
  home?: CameraState
  /** 回転のボタンを出すか。既定は orbit のとき */
  showRotate?: boolean
  /** 傾きのボタンを出すか（MapLibre の平面地図では false） */
  showTilt?: boolean
  /** 方位磁針を出すか。既定は map のとき */
  showCompass?: boolean
  /** 名前付きの視点 */
  presets?: readonly ViewControlPreset[]
  /** 末尾に足す操作（「全体を表示」など） */
  extraActions?: readonly ViewControlAction[]
  /** 「大きく開く」。渡すとボタンを出す */
  onExpand?: () => void
  orientation?: 'vertical' | 'horizontal'
  sx?: SxProps<Theme>
}

/** 指の端末では 44px、マウスでは DS の IconButton の大きさのまま */
const coarseSx = {
  [COARSE_POINTER_QUERY]: {
    minWidth: touchTargets.minimum,
    minHeight: touchTargets.minimum,
  },
} as const

const withKey = (label: string, key?: string) =>
  key ? `${label} (${key})` : label

/** 視点が名前付きの視点と同じ向きか */
const matchesPreset = (camera: CameraState | null, name: ViewControlPreset) =>
  camera !== null &&
  Math.abs(camera.pitch - spatialCamera.preset[name].pitch) < 0.5 &&
  Math.abs(camera.bearing - spatialCamera.preset[name].bearing) < 0.5

/**
 * 視点の操作ボタン（拡大・縮小・回転・傾き・方位磁針・元に戻す）。
 * ジェスチャーとキー操作の代わりになる手段で、MapLibre の NavigationControl を置き換える。
 *
 * - Tooltip に対応するキーを出す（キー操作を覚える手がかり）
 * - 方位磁針は押すと北、長押し（または Shift + 押す）で真上から
 * - 「元の視点に戻す」は既定の視点にいないときだけ押せる
 * - 指の端末では各ボタンを 44px にする
 */
export const ViewControls = ({
  api,
  home,
  showRotate,
  showTilt = true,
  showCompass,
  presets = [],
  extraActions = [],
  onExpand,
  orientation = 'vertical',
  sx,
}: ViewControlsProps) => {
  const t = useDsMessages().spatial.controls
  const navigation = api?.navigation ?? 'orbit'
  const [camera, setCamera] = useState<CameraState | null>(() =>
    api ? api.getCamera() : null
  )
  const [capturedHome, setCapturedHome] = useState<CameraState | null>(() =>
    api ? api.getCamera() : null
  )
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )
  const longPressed = useRef(false)

  useEffect(() => {
    if (!api) return
    const current = api.getCamera()
    setCamera(current)
    setCapturedHome((prev) => prev ?? current)
    return api.onMoveEnd((next) => setCamera(next))
  }, [api])

  useEffect(() => () => clearTimeout(longPressTimer.current), [])

  const homeView = home ?? capturedHome
  const atHome =
    camera === null || homeView === null || sameCamera(camera, homeView)
  const rotate = showRotate ?? navigation === 'orbit'
  const compass = showCompass ?? navigation === 'map'
  const reason = { reason: 'user' as const }
  const rotateKey = navigation === 'map' ? 'Shift + ' : ''
  const tiltKey = navigation === 'map' ? 'Shift + ' : ''

  const startLongPress = useCallback(() => {
    longPressed.current = false
    clearTimeout(longPressTimer.current)
    longPressTimer.current = setTimeout(() => {
      longPressed.current = true
      api?.resetNorth({ topDown: true, ...reason })
    }, spatialInput.longPress)
    // reason は毎回同じ値なので依存に入れない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api])
  const cancelLongPress = useCallback(() => {
    clearTimeout(longPressTimer.current)
  }, [])
  const onCompassClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (longPressed.current) {
      // 長押しで真上に戻した直後の click は無視する
      longPressed.current = false
      return
    }
    api?.resetNorth({ topDown: e.shiftKey, ...reason })
  }

  const button = (
    key: string,
    label: string,
    icon: ReactNode,
    onClick: () => void,
    options: {
      shortcut?: string
      disabled?: boolean
      /**
       * 押した結果として押せなくなるボタン（元の視点に戻す）。
       * disabled にするとフォーカスが外れて body へ落ちるので、
       * aria-disabled にしてフォーカスを留め、押しても何もしない
       */
      softDisabled?: boolean
    } = {}
  ) => (
    <IconButton
      key={key}
      size='small'
      variant='ghost'
      color='inherit'
      aria-label={label}
      tooltip={withKey(label, options.shortcut)}
      tooltipPlacement={orientation === 'vertical' ? 'left' : 'top'}
      disabled={!api || options.disabled}
      aria-disabled={options.softDisabled || undefined}
      onClick={options.softDisabled ? undefined : onClick}
      sx={[
        coarseSx,
        Boolean(options.softDisabled) && {
          opacity: 0.5,
          cursor: 'not-allowed',
        },
      ]}>
      {icon}
    </IconButton>
  )

  return (
    <Box
      role='toolbar'
      aria-label={t.label}
      aria-orientation={orientation}
      sx={[
        {
          display: 'inline-flex',
          flexDirection: orientation === 'vertical' ? 'column' : 'row',
          alignItems: 'center',
          gap: 0.5,
          p: 0.5,
          borderRadius: 1,
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      {button('zoom-in', t.zoomIn, <AddIcon />, () => api?.zoomBy(1, reason), {
        shortcut: '+',
      })}
      {button(
        'zoom-out',
        t.zoomOut,
        <RemoveIcon />,
        () => api?.zoomBy(-1, reason),
        { shortcut: '-' }
      )}
      {rotate &&
        button(
          'rotate-left',
          t.rotateLeft,
          <RotateLeftIcon />,
          () => api?.rotateBy(-spatialRotateStep(navigation), reason),
          { shortcut: `${rotateKey}←` }
        )}
      {rotate &&
        button(
          'rotate-right',
          t.rotateRight,
          <RotateRightIcon />,
          () => api?.rotateBy(spatialRotateStep(navigation), reason),
          { shortcut: `${rotateKey}→` }
        )}
      {showTilt &&
        button(
          'tilt-up',
          t.tiltUp,
          <KeyboardArrowUpIcon />,
          () => api?.pitchBy(-spatialPitchStep(navigation), reason),
          { shortcut: `${tiltKey}↓` }
        )}
      {showTilt &&
        button(
          'tilt-down',
          t.tiltDown,
          <KeyboardArrowDownIcon />,
          () => api?.pitchBy(spatialPitchStep(navigation), reason),
          { shortcut: `${tiltKey}↑` }
        )}
      {compass && (
        <IconButton
          size='small'
          variant='ghost'
          color='inherit'
          aria-label={t.north}
          tooltip={`${t.north} (${t.northHint})`}
          tooltipPlacement={orientation === 'vertical' ? 'left' : 'top'}
          disabled={!api}
          onClick={onCompassClick}
          onPointerDown={startLongPress}
          onPointerUp={cancelLongPress}
          onPointerLeave={cancelLongPress}
          onPointerCancel={cancelLongPress}
          sx={coarseSx}>
          <NavigationIcon
            data-bearing={camera?.bearing ?? 0}
            sx={{ transform: `rotate(${-(camera?.bearing ?? 0)}deg)` }}
          />
        </IconButton>
      )}
      {button(
        'reset',
        t.reset,
        <RestartAltIcon />,
        () => api?.resetView(reason),
        {
          shortcut: 'Home',
          softDisabled: atHome,
        }
      )}
      {presets.length > 0 && (
        // DS の ToggleButtonGroup は options から MUI の ToggleButton を作る形で、
        // 項目ごとの 44px（coarseSx）を group の指定が上書きしてしまうため、
        // DS の ToggleButton を MUI の group で束ねる（scripts/ds-equivalents.mjs の例外）
        <MuiToggleButtonGroup
          exclusive
          size='small'
          orientation={orientation}
          aria-label={t.presets.label}
          value={presets.find((p) => matchesPreset(camera, p)) ?? null}
          onChange={(_e, name: ViewControlPreset | null) => {
            if (!name || !api) return
            const p = spatialCamera.preset[name]
            api.setCamera(
              { pitch: p.pitch, bearing: p.bearing },
              { reason: 'preset' }
            )
          }}>
          {presets.map((name) => (
            <ToggleButton
              key={name}
              value={name}
              disabled={!api}
              sx={{ ...coarseSx, px: 1 }}>
              {t.presets[name]}
            </ToggleButton>
          ))}
        </MuiToggleButtonGroup>
      )}
      {extraActions.map((action) =>
        button(action.id, action.label, action.icon, action.onClick, {
          shortcut: action.shortcut,
          disabled: action.disabled,
        })
      )}
      {onExpand && button('expand', t.expand, <OpenInFullIcon />, onExpand)}
    </Box>
  )
}

/** 全体を表示（extraActions に入れる既定の操作） */
export const fitAllAction = (
  api: SpatialViewApi | null | undefined,
  label: string
): ViewControlAction => ({
  id: 'fit-all',
  label,
  icon: <CenterFocusStrongIcon />,
  onClick: () => api?.frame(undefined, { reason: 'frame' }),
  shortcut: 'F',
})

/** ボタン 1 回で回す量。キー操作と同じ値にする */
const spatialRotateStep = (navigation: 'map' | 'orbit') =>
  navigation === 'map'
    ? spatialKeymap.map.bearingStep
    : spatialKeymap.orbit.rotateStep

/** ボタン 1 回で傾ける量。キー操作と同じ値にする */
const spatialPitchStep = (navigation: 'map' | 'orbit') =>
  navigation === 'map'
    ? spatialKeymap.map.pitchStep
    : spatialKeymap.orbit.pitchStep
