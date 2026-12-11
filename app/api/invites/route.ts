import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getInviteManagerContext } from '@/lib/invites-server'
import { createAdminClient } from '@/lib/supabase/admin'

interface CreateInviteBody {
  invited_name?: unknown
  invited_email?: unknown
  invited_phone?: unknown
  default_location_id?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function managerError(status: number, message: string) {
  return NextResponse.json({ error: message }, { status })
}

export async function GET(request: Request) {
  const manager = await getInviteManagerContext()
  if (!manager.ok) return managerError(manager.status, manager.message)

  try {
    const adminClient = createAdminClient()
    const { data: rows, error } = await adminClient
      .from('company_invites')
      .select('id, token, invited_name, invited_email, invited_phone, default_location_id, max_uses, used_count, expires_at, created_at, status')
      .eq('company_id', manager.companyId)
      .eq('is_active', true)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })

    if (error) throw error

    const now = Date.now()
    const invites = (rows ?? []).filter(
      (invite) =>
        Date.parse(invite.expires_at) > now &&
        (invite.max_uses === null || invite.used_count < invite.max_uses)
    )
    const locationIds = [...new Set(invites.map((invite) => invite.default_location_id).filter(Boolean))]
    const locationNames = new Map<string, string>()

    if (locationIds.length > 0) {
      const { data: locations } = await adminClient
        .from('locations')
        .select('id, branch_name')
        .eq('company_id', manager.companyId)
        .in('id', locationIds)
      for (const location of locations ?? []) {
        locationNames.set(location.id, location.branch_name || 'Lokasi tanpa nama')
      }
    }

    return NextResponse.json(
      {
        invites: invites.map((invite) => ({
          id: invite.id,
          token: invite.token,
          url: new URL(`/join/${invite.token}`, request.url).toString(),
          invited_name: invite.invited_name,
          invited_email: invite.invited_email,
          invited_phone: invite.invited_phone,
          defaultLocationId: invite.default_location_id,
          locationName: invite.default_location_id
            ? locationNames.get(invite.default_location_id) ?? null
            : null,
          status: invite.status,
          maxUses: invite.max_uses,
          usedCount: invite.used_count,
          expiresAt: invite.expires_at,
          createdAt: invite.created_at,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    return managerError(500, 'Gagal memuat link undangan.')
  }
}

export async function POST(request: Request) {
  const manager = await getInviteManagerContext()
  if (!manager.ok) return managerError(manager.status, manager.message)

  let body: CreateInviteBody = {}
  try {
    const parsed: unknown = await request.json()
    if (!isRecord(parsed)) return managerError(400, 'Format data permintaan tidak valid.')
    body = parsed
  } catch {
    return managerError(400, 'Format JSON tidak valid.')
  }

  const invitedName = typeof body.invited_name === 'string' ? body.invited_name.trim() : ''
  const invitedEmail =
    typeof body.invited_email === 'string' && body.invited_email.trim()
      ? body.invited_email.trim().toLowerCase()
      : null
  const invitedPhone =
    typeof body.invited_phone === 'string' && body.invited_phone.trim()
      ? body.invited_phone.trim()
      : null
  if (!invitedName || invitedName.length > 120) {
    return managerError(400, 'Nama karyawan wajib diisi (maksimal 120 karakter).')
  }
  if (invitedEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invitedEmail) || invitedEmail.length > 254)) {
    return managerError(400, 'Alamat email undangan tidak valid.')
  }
  if (invitedPhone && invitedPhone.length > 32) {
    return managerError(400, 'Nomor WhatsApp maksimal 32 karakter.')
  }

  const defaultLocationId =
    typeof body.default_location_id === 'string' && body.default_location_id.trim()
      ? body.default_location_id.trim()
      : null

  try {
    const adminClient = createAdminClient()

    if (defaultLocationId) {
      const { data: location, error } = await adminClient
        .from('locations')
        .select('id')
        .eq('id', defaultLocationId)
        .eq('company_id', manager.companyId)
        .or('is_active.is.null,is_active.eq.true')
        .maybeSingle()

      if (error) throw error
      if (!location) return managerError(400, 'Lokasi tidak aktif atau bukan milik perusahaan ini.')
    }

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    let createdInvite: { id: string; token: string } | null = null
    let insertError: { code?: string } | null = null

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const token = randomBytes(12).toString('base64url')
      const result = await adminClient
        .from('company_invites')
        .insert({
          company_id: manager.companyId,
          token,
          invited_name: invitedName,
          invited_email: invitedEmail,
          invited_phone: invitedPhone,
          default_location_id: defaultLocationId,
          max_uses: 1,
          expires_at: expiresAt,
          created_by: manager.userId,
          status: 'pending',
        })
        .select('id, token')
        .single()

      if (result.data) {
        createdInvite = result.data
        break
      }
      insertError = result.error
      if (result.error?.code !== '23505') break
    }

    if (!createdInvite) {
      if (insertError) throw insertError
      throw new Error('Token undangan tidak dapat dibuat.')
    }

    return NextResponse.json(
      {
        invite: {
          id: createdInvite.id,
          token: createdInvite.token,
          url: new URL(`/join/${createdInvite.token}`, request.url).toString(),
          invited_name: invitedName,
          invited_email: invitedEmail,
          invited_phone: invitedPhone,
          expiresAt,
          max_uses: 1,
          usedCount: 0,
          defaultLocationId,
          status: 'pending',
        },
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    return managerError(500, 'Gagal membuat link undangan. Silakan coba kembali.')
  }
}