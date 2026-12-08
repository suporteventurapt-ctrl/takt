const KEY = 'pendingInvite'

export const normalizeCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
export const formatCode = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c)
export const inviteLink = (c: string) => `${window.location.origin}/join/${c}`

export const pendingInvite = {
  get: () => localStorage.getItem(KEY),
  set: (c: string) => localStorage.setItem(KEY, normalizeCode(c)),
  clear: () => localStorage.removeItem(KEY),
}
