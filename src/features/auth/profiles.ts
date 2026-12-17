import { useQuery } from '@tanstack/react-query'
import { requireBackend } from '../../lib/amplify'
import type { AccountUser } from './session'

export function profileKey(userId: string) {
  return ['private', userId, 'profile'] as const
}

export function useProfile(user: AccountUser) {
  return useQuery({
    queryKey: profileKey(user.id),
    queryFn: async () => {
      const client = requireBackend()
      const readProfile = () => client.from('profiles')
        .select('user_id, display_name').eq('user_id', user.id).maybeSingle()

      const existing = await readProfile()
      if (existing.error) throw existing.error
      if (existing.data) return existing.data

      const name = Array.from(user.name?.trim() || 'SeatRelay member').slice(0, 80).join('').trim()
      const saved = await client.from('profiles').upsert({
        user_id: user.id,
        display_name: name,
      }, { onConflict: 'user_id', ignoreDuplicates: true })
      if (saved.error) throw saved.error
      const created = await readProfile()
      if (created.error || !created.data) throw created.error ?? new Error('Profile was not returned')
      return created.data
    },
  })
}
