import { NextResponse } from 'next/server'
import { getInviteManagerContext } from '@/lib/invites-server'
import { createAdminClient } from '@/lib/supabase/admin'

type RouteContext = { params: Promise<{ token: string }> }

function invalidInvite() {
  return NextResponse.json(
    { valid: false, error: 'Link undangan tidak valid, sudah kedaluwarsa, atau tidak lagi aktif.' },
    { status: 404, headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{16}$/.test(token)) return invalidInvite()

  try {
    const adminClient = createAdminClient()
    const { data: invite, error } = await adminClient
      .from('company_invites')
      .select('company_id, default_location_id, max_uses, used_count, expires_at, is_active, status, invited_name, invited_email')
      .eq('token', token)
      .maybeSingle()

    if (error || !invite) return invalidInvite()
    const isAvailable =
      invite.is_active &&
      invite.status === 'pending' &&
      Date.parse(invite.expires_at) > Date.now() &&
      (invite.max_uses === null || invite.used_count < invite.max_uses)
    if (!isAvailable) return invalidInvite()

    const { data: company, error: companyError } = await adminClient
      .from('companies')
      .select('name')
      .eq('id', invite.company_id)
      .maybeSingle()

    if (companyError || !company) return invalidInvite()

    let locationName: string | null = null
    if (invite.default_location_id) {
      const { data: location } = await adminClient
        .from('locations')
        .select('branch_name')
        .eq('id', invite.default_location_id)
        .eq('company_id', invite.company_id)
        .maybeSingle()
      locationName = location?.branch_name ?? null
    }

    return NextResponse.json(
      {
        valid: true,
        companyName: company.name,
        locationName,
        invited_name: invite.invited_name,
        invited_email: invite.invited_email,
        expiresAt: invite.expires_at,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    return invalidInvite()
  }
}

export async function PATCH(_request: Request, { params }: RouteContext) {
  const manager = await getInviteManagerContext()
  if (!manager.ok) {
    return NextResponse.json({ error: manager.message }, { status: manager.status })
  }

  const { token } = await params
  if (!/^[A-Za-z0-9_-]{16}$/.test(token)) {
    return NextResponse.json({ error: 'Link undangan tidak ditemukan.' }, { status: 404 })
  }

  try {
    const adminClient = createAdminClient()
    const { data, error } = await adminClient
      .from('company_invites')
      .update({ is_active: false, status: 'revoked' })
      .eq('company_id', manager.companyId)
      .eq('token', token)
      .eq('is_active', true)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) return NextResponse.json({ error: 'Link undangan tidak ditemukan atau sudah nonaktif.' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Gagal menonaktifkan link undangan.' }, { status: 500 })
  }
}