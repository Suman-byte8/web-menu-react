import { cn } from '../lib/cn.js'
import Icon from './Icon.jsx'

const SIZES = {
  sm: { box: 'size-12', icon: 'text-[24px]', glow: 'blur-lg' },
  md: { box: 'size-24', icon: 'text-[44px]', glow: 'blur-2xl' },
  lg: { box: 'size-36', icon: 'text-[64px]', glow: 'blur-3xl' },
  xl: { box: 'size-44', icon: 'text-[80px]', glow: 'blur-3xl' },
}

/**
 * Glowing glass disc with an icon: stands in for a dish photo (the menu has
 * no item photos). Decorative, so hidden from screen readers.
 *   animated  the glow breathes and the icon floats — use for one or two
 *             large orbs per screen, not for every card in a list
 * The disc is drawn without backdrop blur: behind it there is only its own
 * glow, and a blur layer there would re-render whenever the glow moves.
 */
function IconOrb({ icon = 'restaurant', size = 'md', animated = false, className }) {
  const s = SIZES[size]

  return (
    <span aria-hidden="true" className={cn('relative flex shrink-0 items-center justify-center', s.box, className)}>
      <span className={cn('absolute inset-0 rounded-full bg-ember/12', s.glow, animated && 'animate-breathe')} />
      <span className="absolute inset-0 rounded-full border border-ember/15 bg-[linear-gradient(135deg,#ffffff,#fff3e4)] shadow-[0_8px_20px_-10px_rgb(120_60_0/0.35)]" />
      <span className="absolute inset-[16%] rounded-full bg-[radial-gradient(circle_at_35%_30%,rgb(255_179_71/0.35),rgb(255_138_0/0.08)_60%,transparent_75%)]" />
      <Icon
        name={icon}
        filled
        className={cn(
          'relative text-ember',
          s.icon,
          animated && 'animate-float',
        )}
      />
    </span>
  )
}

export default IconOrb
