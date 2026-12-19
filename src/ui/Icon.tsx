import { ICON_VIEWBOX, ICONS, type IconName } from '../icons'

/** A Material Symbols icon (see ../icons.ts), decorative. */
export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox={ICON_VIEWBOX} width={size} height={size} fill="currentColor" aria-hidden="true" focusable="false">
      <path d={ICONS[name]} />
    </svg>
  )
}
