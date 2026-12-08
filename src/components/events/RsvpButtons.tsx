import { Check, X } from 'lucide-react'
import type { RsvpStatus } from '../../lib/types'

interface Props {
  status: RsvpStatus | null
  onChange: (s: RsvpStatus | null) => void
  disabled?: boolean
  full?: boolean
  size?: 'sm' | 'lg'
}

/** Tocar no estado ativo limpa a resposta. */
export default function RsvpButtons({ status, onChange, disabled, full, size = 'sm' }: Props) {
  const base = size === 'sm' ? 'h-8 px-3 text-xs gap-1 rounded-lg' : 'h-12 flex-1 text-sm gap-2 rounded-xl'
  const icon = size === 'sm' ? 'size-3.5' : 'size-5'
  const presentBlocked = full && status !== 'present'

  return (
    <div className={`flex ${size === 'lg' ? 'w-full gap-3' : 'gap-1.5'}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        disabled={disabled || presentBlocked}
        onClick={() => onChange(status === 'present' ? null : 'present')}
        aria-pressed={status === 'present'}
        className={`inline-flex items-center justify-center border font-semibold transition active:scale-95 disabled:opacity-40 ${base} ${
          status === 'present' ? 'border-transparent bg-[#22C55E] text-white shadow-sm shadow-green-500/30' : 'border-line bg-white text-neutral-700'
        }`}
      >
        <Check className={icon} strokeWidth={3} /> {presentBlocked ? 'Lotado' : 'Presente'}
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(status === 'absent' ? null : 'absent')}
        aria-pressed={status === 'absent'}
        className={`inline-flex items-center justify-center border font-semibold transition active:scale-95 disabled:opacity-40 ${base} ${
          status === 'absent' ? 'border-transparent bg-[#F59E0B] text-white shadow-sm shadow-amber-500/30' : 'border-line bg-white text-neutral-700'
        }`}
      >
        <X className={icon} strokeWidth={3} /> Ausente
      </button>
    </div>
  )
}
