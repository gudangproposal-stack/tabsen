import { createClient } from '@/lib/supabase/server'

type InviteManagerResult =
  | { ok: true; userId: string; companyId: string }
  | { ok: false; status: 401 | 403 | 500; message: string }

export async function getInviteManagerContext(): Promise<InviteManagerResult> {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return { ok: false, status: 401, message: 'Sesi login tidak valid. Silakan login ulang.' }
  }

  const { data: membership, error } = await supabase
    .from('company_members')
    .select('company_id, role')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error) {
    return { ok: false, status: 500, message: 'Gagal memverifikasi perusahaan aktif.' }
  }
  if (!membership?.company_id) {
    return { ok: false, status: 403, message: 'Perusahaan aktif tidak ditemukan.' }
  }
  if (membership.role !== 'owner' && membership.role !== 'admin') {
    return { ok: false, status: 403, message: 'Hanya owner atau admin yang dapat mengelola undangan.' }
  }

  return { ok: true, userId: user.id, companyId: membership.company_id }
}