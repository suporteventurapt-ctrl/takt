export default function Spinner({ className = 'size-5' }: { className?: string }) {
  return <span className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />
}

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface">
      <Spinner className="size-8 text-brand" />
    </div>
  )
}
