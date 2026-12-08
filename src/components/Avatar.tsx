interface Props {
  name?: string | null
  url?: string | null
  size?: number
  className?: string
}

export function initials(name?: string | null) {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

export default function Avatar({ name, url, size = 40, className = '' }: Props) {
  const style = { width: size, height: size, fontSize: size * 0.38 }
  if (url) {
    return <img src={url} alt={name ?? ''} style={style} className={`shrink-0 rounded-full object-cover ring-2 ring-white ${className}`} />
  }
  return (
    <div style={style} className={`grid shrink-0 place-items-center rounded-full bg-neutral-200 font-semibold text-neutral-600 ring-2 ring-white ${className}`}>
      {initials(name)}
    </div>
  )
}
