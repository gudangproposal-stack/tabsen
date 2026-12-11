import { createClient } from '@/lib/supabase/server'

export type CompanyRole = 'owner' | 'admin' | 'employee'

export interface ActiveCompanyContext {
  userId: string
  companyId: string
  companyName: string
  role: CompanyRole
}

export async function getActiveCompanyContext(): Promise<ActiveCompanyContext | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: membership, error } = await supabase
    .from('company_members')
    .select('company_id, role, companies(id, name)')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error || !membership) return null

  const companyRecord = Array.isArray(membership.companies)
    ? membership.companies[0]
    : membership.companies

  if (!companyRecord) return null

  return {
    userId: user.id,
    companyId: membership.company_id,
    companyName: companyRecord.name,
    role: membership.role as CompanyRole,
  }
}
