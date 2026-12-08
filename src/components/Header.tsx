import { useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import Avatar from './Avatar'
import { TaktWordmark } from './TaktLogo'
import Sheet from './Sheet'
import ProfileSheet from './ProfileSheet'
import { useAuth } from '../context/AuthContext'

export default function Header() {
  const { profile, user } = useAuth()
  const [profileOpen, setProfileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white pt-[env(safe-area-inset-top)] backdrop-blur-lg">
        <div className="mx-auto grid h-16 max-w-md grid-cols-[48px_1fr_48px] items-center px-4">
          <button onClick={() => setProfileOpen(true)} aria-label="Perfil" className="justify-self-start">
            <Avatar name={profile?.full_name ?? user?.email} url={profile?.avatar_url} size={38} />
          </button>
          <div className="flex justify-center">
            <TaktWordmark className="text-[22px]" />
          </div>
          <button
            onClick={() => setNotifOpen(true)}
            aria-label="Notificações"
            className="relative grid size-10 place-items-center justify-self-end rounded-full text-neutral-700 active:bg-neutral-100"
          >
            <Bell className="size-[22px]" />
          </button>
        </div>
      </header>

      <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} />

      <Sheet open={notifOpen} onClose={() => setNotifOpen(false)} title="Notificações">
        <div className="flex flex-col items-center py-10 text-center">
          <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-neutral-100 text-neutral-400">
            <BellOff className="size-7" />
          </div>
          <p className="font-semibold">Tudo em dia</p>
          <p className="mt-1 text-sm text-neutral-500">Ainda não há notificações.</p>
        </div>
      </Sheet>
    </>
  )
}
