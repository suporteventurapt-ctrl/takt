import { useEffect, useRef, useState } from 'react'
import { Camera } from 'lucide-react'

interface Props {
  file: File | null
  onChange: (f: File | null) => void
  currentUrl?: string | null
  label?: string
  rounded?: 'full' | 'xl'
  fallback: React.ReactNode
}

export default function ImagePicker({ file, onChange, currentUrl, label = 'Carregar imagem', rounded = 'xl', fallback }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const src = preview ?? currentUrl
  const radius = rounded === 'full' ? 'rounded-full' : 'rounded-3xl'

  return (
    <button type="button" onClick={() => input.current?.click()} className="group flex flex-col items-center gap-2">
      <div className={`relative size-24 overflow-hidden ${radius} border border-black/5 bg-neutral-100`}>
        {src ? <img src={src} alt="" className="size-full object-cover" /> : <div className="grid size-full place-items-center">{fallback}</div>}
        <div className="bg-brand-gradient absolute bottom-1 right-1 grid size-8 place-items-center rounded-full text-white shadow ring-2 ring-white">
          <Camera className="size-4" />
        </div>
      </div>
      <span className="text-sm font-medium text-brand-600">{label}</span>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          onChange(e.target.files?.[0] ?? null)
          e.target.value = ''
        }}
      />
    </button>
  )
}
