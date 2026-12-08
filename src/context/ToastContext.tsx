import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertCircle } from 'lucide-react'

type Kind = 'success' | 'error'
const ToastContext = createContext<(msg: string, kind?: Kind) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; kind: Kind; id: number } | null>(null)
  const timer = useRef<number>()

  const show = useCallback((msg: string, kind: Kind = 'success') => {
    window.clearTimeout(timer.current)
    setToast({ msg, kind, id: Date.now() })
    timer.current = window.setTimeout(() => setToast(null), 2800)
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div
          key={toast.id}
          role="status"
          className="animate-toast fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[60] mx-auto flex w-[calc(100%-32px)] max-w-sm items-center gap-2 rounded-2xl bg-neutral-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="size-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="size-5 shrink-0 text-red-400" />
          )}
          {toast.msg}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
