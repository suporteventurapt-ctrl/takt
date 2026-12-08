import { supabase } from './supabase'
import { toSquareWebp } from './image'

async function uploadSquare(bucket: 'crests' | 'avatars', folder: string, file: File) {
  const blob = await toSquareWebp(file)
  const path = `${folder}/${Date.now()}.webp`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: 'image/webp',
    cacheControl: '31536000',
  })
  if (error) throw error
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

export async function uploadCrest(teamId: string, file: File) {
  const url = await uploadSquare('crests', teamId, file)
  const { error } = await supabase.from('teams').update({ crest_url: url }).eq('id', teamId)
  if (error) throw error
  return url
}

export async function uploadAvatar(userId: string, file: File) {
  const url = await uploadSquare('avatars', userId, file)
  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId)
  if (error) throw error
  return url
}
