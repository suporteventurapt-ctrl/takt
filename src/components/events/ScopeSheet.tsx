import { CalendarClock, CalendarRange } from 'lucide-react'
import Sheet from '../Sheet'

export type Scope = 'single' | 'following'

interface Props {
  open: boolean
  action: 'edit' | 'delete'
  onPick: (s: Scope) => void
  onClose: () => void
}

export default function ScopeSheet({ open, action, onPick, onClose }: Props) {
  const danger = action === 'delete'
  const opts = [
    { scope: 'single' as Scope, icon: CalendarClock, title: danger ? 'Apagar apenas esta sessão' : 'Alterar apenas esta sessão', text: 'As restantes sessões da série ficam iguais.' },
    { scope: 'following' as Scope, icon: CalendarRange, title: danger ? 'Apagar esta e as sessões seguintes' : 'Esta e as sessões seguintes', text: 'As sessões anteriores não são afetadas.' },
  ]
  return (
    <Sheet open={open} onClose={onClose} title="Evento recorrente">
      <div className="space-y-2">
        {opts.map(({ scope, icon: Icon, title, text }) => (
          <button key={scope} onClick={() => onPick(scope)} className="card flex w-full items-center gap-3 p-4 text-left active:bg-neutral-50">
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${danger ? 'bg-red-50 text-red-600' : 'bg-brand-50 text-brand'}`}>
              <Icon className="size-5" />
            </span>
            <span>
              <span className={`block font-semibold ${danger ? 'text-red-600' : ''}`}>{title}</span>
              <span className="block text-sm text-neutral-500">{text}</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
