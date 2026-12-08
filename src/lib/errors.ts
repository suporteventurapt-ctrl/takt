// Traduz erros do Supabase/Postgres para mensagens humanas (PT-PT).
export function friendlyError(err: unknown): string {
  const e = err as { message?: string; code?: string } | null
  const msg = e?.message ?? ''
  const low = msg.toLowerCase()
  const code = e?.code ?? ''

  if (msg.includes('Invalid login credentials')) return 'E-mail ou palavra-passe incorretos.'
  if (msg.includes('Email not confirmed')) return 'Confirme o seu e-mail antes de entrar.'
  if (msg.includes('User already registered')) return 'Já existe uma conta com este e-mail.'
  if (low.includes('password should be')) return 'A palavra-passe deve ter pelo menos 6 caracteres.'
  if (low.includes('should be different from the old')) return 'A nova palavra-passe tem de ser diferente da anterior.'
  if (low.includes('rate limit') || low.includes('only request this after')) return 'Demasiadas tentativas. Aguarde um pouco.'
  if (low.includes('auth session missing') || low.includes('expired')) return 'O link expirou. Peça um novo.'
  if (code === '23505' && msg.includes('shirt_number')) return 'Esse número de camisola já está atribuído.'
  if (code === '23514') return 'Valor inválido.'
  if (code === 'P0001' || code === 'P0002' || code === '42501') return msg
  if (msg.includes('Failed to fetch')) return 'Sem ligação. Verifique a internet.'
  return msg || 'Algo correu mal. Tente novamente.'
}
