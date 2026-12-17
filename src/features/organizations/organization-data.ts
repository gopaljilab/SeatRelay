import { requireBackend } from '../../lib/amplify'
import type { Database } from '../../lib/database.types'

export type Organization = Database['public']['Tables']['organizations']['Row']
export type TeamRole = 'member' | 'organizer'

export const organizationKey = (userId: string) => ['private', userId, 'organizations'] as const
export const rosterKey = (userId: string, organizationId: string) =>
  ['private', userId, 'roster', organizationId] as const

export async function listOrganizations(userId: string) {
  const client = requireBackend()
  const [organizations, memberships] = await Promise.all([
    client.from('organizations').select().order('name').order('id'),
    client.from('organization_members').select('organization_id, role').eq('user_id', userId),
  ])
  if (organizations.error) throw organizations.error
  if (memberships.error) throw memberships.error
  const roles = new Map(memberships.data.map(({ organization_id, role }) => [organization_id, role]))
  return organizations.data.flatMap((organization) => {
    const access = organization.owner_id === userId ? 'owner' : roles.get(organization.id)
    return access ? [{ ...organization, access }] : []
  })
}

export async function createOrganization(values: { name: string; slug: string }) {
  const { data, error } = await requireBackend().from('organizations').insert(values).select().single()
  if (error) throw error
  return data
}

export async function readRoster(organizationId: string) {
  const { data, error } = await requireBackend().from('organization_members').select()
    .eq('organization_id', organizationId).order('created_at').order('user_id')
  if (error) throw error
  return data
}

export async function addMember(organizationId: string, values: { user_id: string; role: TeamRole }) {
  const { error } = await requireBackend().from('organization_members').insert({
    organization_id: organizationId, ...values,
  }).select('user_id').single()
  if (error) throw error
}

export async function manageMember(organizationId: string, userId: string, role: TeamRole | null) {
  const table = requireBackend().from('organization_members')
  const change = role ? table.update({ role }) : table.delete()
  const { error } = await change.eq('organization_id', organizationId).eq('user_id', userId).select('user_id').single()
  if (error) throw error
}
