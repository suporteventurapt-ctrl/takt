import { Shield } from 'lucide-react'

export default function Crest({ url, name, size = 40 }: { url?: string | null; name?: string; size?: number }) {
  if (url) {
    return <img src={url} alt={name ?? 'Escudo'} style={{ width: size, height: size }} className="shrink-0 rounded-xl object-cover" />
  }
  return (
    <div style={{ width: size, height: size }} className="bg-brand-gradient grid shrink-0 place-items-center rounded-xl text-white shadow-sm">
      <Shield style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={2.2} />
    </div>
  )
}
