import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

type RouteContext = { params: Promise<{ token: string }> }

interface AcceptInviteBody {
  email?: unknown
  password?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request, { params }: RouteContext) {
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{16}$/.test(token)) {
    return errorResponse('Link undangan tidak valid atau sudah tidak aktif.', 404)
  }

  let body: AcceptInviteBody
  try {
    const parsed: unknown = await request.json()
    if (!isRecord(parsed)) return errorResponse('Format data pendaftaran tidak valid.', 400)
    body = parsed
  } catch {
    return errorResponse('Format data pendaftaran tidak valid.', 400)
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return errorResponse('Masukkan alamat email yang valid.', 400)
  }
  if (password.length < 6 || password.length > 72) {
    return errorResponse('Password harus terdiri dari 6 sampai 72 karakter.', 400)
  }

  let adminClient: ReturnType<typeof createAdminClient>
  try {
    adminClient = createAdminClient()
  } catch {
    return errorResponse('Layanan pendaftaran sedang tidak tersedia. Hubungi admin perusahaan.', 500)
  }

  const { data: claimRows, error: claimError } = await adminClient.rpc('claim_company_invite', {
    p_token: token,
  })
  const claim = Array.isArray(claimRows) ? claimRows[0] : null
  if (claimError) {
    return errorResponse('Layanan undangan belum siap. Hubungi admin perusahaan.', 500)
  }
  if (!claim?.id || !claim.company_id) {
    return errorResponse('Link undangan tidak valid, sudah kedaluwarsa, atau kuotanya habis.', 404)
  }
  const invitedName = typeof claim.invited_name === 'string' ? claim.invited_name.trim() : ''
  if (!invitedName) {
    await adminClient.rpc('release_company_invite', { p_invite_id: claim.id })
    return errorResponse('Nama pada undangan tidak tersedia. Minta admin mengirim undangan baru.', 409)
  }

  let newUserId: string | null = null
  const rollback = async () => {
    if (newUserId) {
      await adminClient
        .from('employee_locations')
        .delete()
        .eq('company_id', claim.company_id)
        .eq('user_id', newUserId)
      await adminClient
        .from('company_members')
        .delete()
        .eq('company_id', claim.company_id)
        .eq('user_id', newUserId)
      await adminClient.from('profiles').delete().eq('id', newUserId)
      await adminClient.auth.admin.deleteUser(newUserId)
    }
    await adminClient.rpc('release_company_invite', { p_invite_id: claim.id })
  }

  try {
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: invitedName, role: 'employee' },
    })

    if (createError || !created.user) {
      await rollback()
      const alreadyExists =
        createError?.code === 'email_exists' ||
        createError?.code === 'user_already_exists' ||
        /already (?:been )?registered|already exists|email.*(taken|exists)|user.*already/i.test(
          createError?.message ?? ''
        )
      return errorResponse(
        alreadyExists ? 'Email ini sudah memiliki akun Tabsen. Silakan masuk.' : 'Akun tidak dapat dibuat. Periksa email dan coba kembali.',
        alreadyExists ? 409 : 400
      )
    }

    newUserId = created.user.id
    const baseProfile = {
      id: newUserId,
      full_name: invitedName,
      company_id: claim.company_id,
      role: 'employee',
    }
    const profileWithLocation = claim.default_location_id
      ? { ...baseProfile, location_id: claim.default_location_id }
      : baseProfile
    const { error: profileError } = await adminClient
      .from('profiles')
      .upsert(profileWithLocation, { onConflict: 'id' })

    if (profileError) {
      const missingLocationColumn = /location_id.*(column|schema cache)|column.*location_id/i.test(
        profileError.message
      )
      if (!missingLocationColumn) throw new Error('Gagal menyimpan profil karyawan.')
      const { error: fallbackProfileError } = await adminClient
        .from('profiles')
        .upsert(baseProfile, { onConflict: 'id' })
      if (fallbackProfileError) throw new Error('Gagal menyimpan profil karyawan.')
    }

    const { error: memberError } = await adminClient.from('company_members').insert({
      company_id: claim.company_id,
      user_id: newUserId,
      role: 'employee',
      is_active: true,
    })
    if (memberError) throw new Error('Gagal menambahkan keanggotaan karyawan.')

    if (claim.default_location_id) {
      const { error: assignmentError } = await adminClient.from('employee_locations').insert({
        company_id: claim.company_id,
        user_id: newUserId,
        location_id: claim.default_location_id,
        is_main: true,
      })
      if (assignmentError) throw new Error('Gagal menetapkan lokasi karyawan.')
    }

    const { data: inviteAccepted, error: acceptError } = await adminClient.rpc(
      'accept_company_invite',
      { p_invite_id: claim.id, p_user_id: newUserId }
    )
    if (acceptError || inviteAccepted !== true) {
      throw new Error('Undangan tidak dapat ditandai sebagai diterima.')
    }

    return NextResponse.json(
      { success: true, fullName: invitedName },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    await rollback()
    return errorResponse('Pendaftaran belum dapat diselesaikan. Silakan hubungi admin perusahaan.', 500)
  }
}