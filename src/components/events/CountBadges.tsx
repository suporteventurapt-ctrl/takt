interface Props {
  present: number
  absent: number
  noResponse: number
  size?: 'sm' | 'md'
}

const ITEMS = [
  { key: 'present', bg: '#22C55E', label: 'Presentes' },
  { key: 'absent', bg: '#F59E0B', label: 'Ausentes' },
  { key: 'noResponse', bg: '#9CA3AF', label: 'Sem resposta' },
] as const

export default function CountBadges({ present, absent, noResponse, size = 'sm' }: Props) {
  const values = { present, absent, noResponse }
  const box = size === 'sm' ? 'h-6 min-w-6 text-xs' : 'h-8 min-w-8 text-sm'
  return (
    <div className="flex items-center gap-1.5">
      {ITEMS.map((it) => (
        <span
          key={it.key}
          title={it.label}
          aria-label={`${it.label}: ${values[it.key]}`}
          style={{ backgroundColor: it.bg }}
          className={`grid place-items-center rounded-md px-1.5 font-bold tabular-nums text-white ${box}`}
        >
          {values[it.key]}
        </span>
      ))}
    </div>
  )
}
