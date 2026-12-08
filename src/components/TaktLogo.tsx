import { APP_NAME } from '../config'

/** Ícone quadrado do Takt (mesmo desenho dos ícones da PWA). */
export function TaktMark({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={`shrink-0 drop-shadow-[0_8px_20px_rgba(225,29,56,0.3)] ${className}`} aria-hidden>
      <defs>
        <linearGradient id="takt-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#D91432" />
          <stop offset=".75" stopColor="#F42544" />
          <stop offset="1" stopColor="#FF4D4D" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#takt-g)" />
      <g fill="#fff">
        <rect x="146" y="148" width="220" height="58" rx="16" />
        <rect x="227" y="148" width="58" height="216" rx="16" />
        <circle cx="342" cy="336" r="28" />
      </g>
    </svg>
  )
}

/** Logótipo em texto, vermelho. */
export function TaktWordmark({ className = 'text-xl' }: { className?: string }) {
  return (
    <span className={`font-extrabold tracking-tight text-brand ${className}`}>
      {APP_NAME}
      <span className="text-brand-500">.</span>
    </span>
  )
}
