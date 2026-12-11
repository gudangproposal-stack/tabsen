'use client'

import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type RawRecord = Record<string, unknown>

interface LocationOption {
  id: string
  name: string
}

interface ShiftOption {
  id: string
  name: string
}

interface InviteLink {
  id: string
  token: string
  url: string
  invited_name: string
  invited_email: string | null
  invited_phone: string | null
  defaultLocationId: string | null
  locationName?: string | null
  status: 'pending'
  usedCount: number
  expiresAt: string
  createdAt?: string
}

interface Employee {
  userId: string
  name: string
  email: string
  phone: string
  role: string
  isActive: boolean
  locationIds: string[]
  relationRefId: string
  profileKeyColumn: 'id' | 'user_id' | null
  profileLookupValue: string
  profileNameColumn: string | null
  profilePhoneColumn: string | null
  profileHasLocationColumn: boolean
  defaultShiftId: string | null
}

interface EmployeeForm {
  role: string
  isActive: boolean
  locationIds: string[]
  profileName: string
  profilePhone: string
  defaultShiftId: string
}

const EMPTY_FORM: EmployeeForm = {
  role: 'employee',
  isActive: true,
  locationIds: [],
  profileName: '',
  profilePhone: '',
  defaultShiftId: '',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getText(record: RawRecord | undefined, keys: string[]): string {
  for (const key of keys) {
    const value = record?.[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function formatRole(role: string): string {
  if (role === 'owner') return 'Pemilik'
  if (role === 'admin') return 'Admin'
  if (role === 'employee') return 'Karyawan'
  return role || 'Tidak tersedia'
}

export default function EmployeesPage() {
  const supabase = useMemo(() => createClient(), [])
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [companyName, setCompanyName] = useState('')
  const [currentRole, setCurrentRole] = useState('')
  const canManage = currentRole === 'owner' || currentRole === 'admin'
  const [employees, setEmployees] = useState<Employee[]>([])
  const [locations, setLocations] = useState<LocationOption[]>([])
  const [shifts, setShifts] = useState<ShiftOption[]>([])
  const [inviteLinks, setInviteLinks] = useState<InviteLink[]>([])
  const [inviteLoading, setInviteLoading] = useState(false)
  const [revokingToken, setRevokingToken] = useState<string | null>(null)
  const [copiedInviteToken, setCopiedInviteToken] = useState<string | null>(null)
  const [inviteError, setInviteError] = useState('')
  const [inviteNotice, setInviteNotice] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteContact, setInviteContact] = useState('')
  const [assignmentColumn, setAssignmentColumn] = useState<string | null>(null)
  const [relationKeyColumn, setRelationKeyColumn] = useState<string | null>(null)
  const [profileLocationSupported, setProfileLocationSupported] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [noticeMsg, setNoticeMsg] = useState('')
  const [profileWarning, setProfileWarning] = useState('')
  const [isOpenModal, setIsOpenModal] = useState(false)
  const [editingUserId, setEditingUserId] = useState<string | null>(null)
  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM)

  async function loadInviteLinks(silent = false) {
    if (!silent) {
      setInviteLoading(true)
      setInviteError('')
    }
    try {
      const response = await fetch('/api/invites', { cache: 'no-store' })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message =
          isRecord(result) && typeof result.error === 'string'
            ? result.error
            : 'Gagal memuat link undangan.'
        throw new Error(message)
      }
      setInviteLinks(
        isRecord(result) && Array.isArray(result.invites)
          ? (result.invites as InviteLink[])
          : []
      )
    } catch (error: unknown) {
      if (!silent) {
        setInviteError(error instanceof Error ? error.message : 'Gagal memuat link undangan.')
      }
    } finally {
      if (!silent) setInviteLoading(false)
    }
  }

  async function copyInviteLink(invite: InviteLink) {
    try {
      await navigator.clipboard.writeText(invite.url)
      setCopiedInviteToken(invite.token)
      window.setTimeout(() => setCopiedInviteToken(null), 2000)
    } catch {
      setInviteError('Link tidak dapat disalin otomatis. Tekan lama URL untuk menyalinnya.')
    }
  }

  async function revokeInviteLink(invite: InviteLink) {
    if (!window.confirm(`Batalkan undangan untuk ${invite.invited_name}?`)) {
      return
    }
    setRevokingToken(invite.token)
    setInviteError('')
    setInviteNotice('')
    try {
      const response = await fetch(`/api/invites/${encodeURIComponent(invite.token)}`, {
        method: 'PATCH',
      })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message =
          isRecord(result) && typeof result.error === 'string'
            ? result.error
            : 'Gagal menonaktifkan link undangan.'
        throw new Error(message)
      }
      setInviteNotice('Undangan berhasil dibatalkan.')
      await loadInviteLinks()
    } catch (error: unknown) {
      setInviteError(error instanceof Error ? error.message : 'Gagal menonaktifkan link undangan.')
    } finally {
      setRevokingToken(null)
    }
  }

  async function loadData(silent = false): Promise<boolean> {
    if (!silent) {
      setLoading(true)
      setErrorMsg('')
      setNoticeMsg('')
      setProfileWarning('')
    }

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) throw new Error(userError.message)
      if (!user) throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')

      const { data: activeMembership, error: activeMemberError } = await supabase
        .from('company_members')
        .select('company_id, role, companies(name)')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()

      if (activeMemberError) {
        throw new Error(`Gagal memuat perusahaan aktif: ${activeMemberError.message}`)
      }
      if (!activeMembership?.company_id) {
        throw new Error('Akun Anda belum terhubung ke perusahaan aktif.')
      }

      const companyRecord = Array.isArray(activeMembership.companies)
        ? activeMembership.companies[0]
        : activeMembership.companies
      const activeCompanyId = String(activeMembership.company_id)
      setCompanyId(activeCompanyId)
      setCompanyName(companyRecord?.name ?? '')
      setCurrentRole(String(activeMembership.role ?? ''))
      const { data: shiftRows, error: shiftsError } = await supabase
        .from('shifts')
        .select('id, name')
        .eq('company_id', activeCompanyId)
        .eq('is_active', true)
        .order('name', { ascending: true })

      if (shiftsError) {
        setShifts([])
        setNoticeMsg(`Daftar shift default gagal dimuat: ${shiftsError.message}`)
      } else {
        setShifts((shiftRows ?? []).map((shift) => ({ id: String(shift.id), name: String(shift.name) })))
      }

      if (activeMembership.role === 'owner' || activeMembership.role === 'admin') {
        void loadInviteLinks(silent)
      } else {
        setInviteLinks([])
      }

      const { data: memberRows, error: membersError } = await supabase
        .from('company_members')
        .select('*')
        .eq('company_id', activeCompanyId)
        .order('created_at', { ascending: true })

      if (membersError) {
        throw new Error(`Gagal memuat daftar karyawan: ${membersError.message}`)
      }

      const memberships = (memberRows ?? []) as RawRecord[]
      const userIds = memberships
        .map((member) => getText(member, ['user_id']))
        .filter(Boolean)

      const detectedAssignmentColumn =
        memberships[0] && Object.hasOwn(memberships[0], 'location_id')
          ? 'location_id'
          : memberships[0] && Object.hasOwn(memberships[0], 'assigned_location_id')
            ? 'assigned_location_id'
            : null
      setAssignmentColumn(detectedAssignmentColumn)

      let profiles: RawRecord[] = []
      let profileKeyColumn: 'id' | 'user_id' | null = null
      if (userIds.length > 0) {
        const byId = await supabase.from('profiles').select('*').in('id', userIds)
        if (!byId.error) {
          profiles = (byId.data ?? []) as RawRecord[]
          profileKeyColumn = 'id'
          if (profiles.length < userIds.length) {
            const byUserId = await supabase
              .from('profiles')
              .select('*')
              .in('user_id', userIds)
            if (!byUserId.error) {
              const profileRows = byUserId.data as RawRecord[]
              const knownProfileIds = new Set(
                profiles.map((profile) => getText(profile, ['id', 'user_id']))
              )
              profiles = [
                ...profiles,
                ...profileRows.filter(
                  (profile) => !knownProfileIds.has(getText(profile, ['id', 'user_id']))
                ),
              ]
            }
          }
        } else {
          const byUserId = await supabase.from('profiles').select('*').in('user_id', userIds)
          if (!byUserId.error) {
            profiles = (byUserId.data ?? []) as RawRecord[]
            profileKeyColumn = 'user_id'
          } else {
            setProfileWarning(
              `Informasi nama, email, dan nomor kontak tambahan tidak dapat dimuat dari tabel profiles. Data keanggotaan tetap ditampilkan; detail profil memakai fallback. (${byUserId.error.message})`
            )
          }
        }
      }
      setProfileLocationSupported(profiles.some((profile) => Object.hasOwn(profile, 'location_id')))

      const profileByUserId = new Map<string, RawRecord>()
      for (const profile of profiles) {
        const profileId = getText(profile, ['id'])
        const profileUserId = getText(profile, ['user_id'])
        if (profileId) profileByUserId.set(profileId, profile)
        if (profileUserId) profileByUserId.set(profileUserId, profile)
      }
      if (profileKeyColumn && profileByUserId.size < userIds.length) {
        setProfileWarning(
          'Sebagian anggota belum memiliki baris profil yang dapat dibaca. Nama/email/kontak yang tidak tersedia ditampilkan dengan fallback.'
        )
      }

      const { data: locationRows, error: locationsError } = await supabase
        .from('locations')
        .select('id, branch_name')
        .eq('company_id', activeCompanyId)
        .or('is_active.is.null,is_active.eq.true')
        .order('created_at', { ascending: true })

      if (locationsError) {
        setLocations([])
        setNoticeMsg(`Daftar lokasi gagal dimuat: ${locationsError.message}`)
      } else {
        const nextLocations = (locationRows ?? []).map((location) => ({
            id: String(location.id),
            name: String(location.branch_name || 'Lokasi tanpa nama'),
          }))
        setLocations(nextLocations)
      }

      const memberIdByUserId = new Map(
        memberships.map((member) => [
          getText(member, ['user_id']),
          getText(member, ['id']),
        ])
      )
      const relationReferences = [
        ...userIds,
        ...Array.from(memberIdByUserId.values()).filter(Boolean),
      ]
      const relationCandidates = ['employee_id', 'user_id', 'company_member_id', 'member_id']
      let detectedRelationKey: string | null = null
      let assignmentRows: RawRecord[] = []
      let relationError = ''

      for (const candidate of relationCandidates) {
        const result = await supabase
          .from('employee_locations')
          .select('*')
          .in(candidate, relationReferences)
        if (!result.error) {
          detectedRelationKey = candidate
          assignmentRows = (result.data ?? []) as RawRecord[]
          break
        }
        relationError = result.error.message
      }
      setRelationKeyColumn(detectedRelationKey)
      const membershipIds = new Set(Array.from(memberIdByUserId.values()).filter(Boolean))

      const relationLocationIdsByReference = new Map<string, string[]>()
      for (const assignment of assignmentRows) {
        if (assignment.is_active === false) continue
        const reference = getText(assignment, [detectedRelationKey ?? ''])
        const locationId = getText(assignment, ['location_id'])
        if (!reference || !locationId) continue
        const assigned = relationLocationIdsByReference.get(reference) ?? []
        if (!assigned.includes(locationId)) assigned.push(locationId)
        relationLocationIdsByReference.set(reference, assigned)
      }
      const detectedRelationUsesMembershipId =
        assignmentRows.some((row) =>
          membershipIds.has(getText(row, [detectedRelationKey ?? '']))
        )

      const mappedEmployees = memberships
        .filter((member) => getText(member, ['user_id']))
        .map((member) => {
          const userId = getText(member, ['user_id'])
          const memberId = getText(member, ['id'])
          const profile = profileByUserId.get(userId)
          const relationRefId = [
            userId,
            ...(memberId ? [memberId] : []),
          ].find((reference) => relationLocationIdsByReference.has(reference)) ??
            (detectedRelationKey === 'company_member_id' ||
            detectedRelationKey === 'member_id' ||
            (detectedRelationKey === 'employee_id' &&
              membershipIds.has(memberId) &&
              detectedRelationUsesMembershipId)
              ? memberId || userId
              : userId)
          const relationLocationIds =
            relationLocationIdsByReference.get(relationRefId) ?? []
          const profileLocationId = getText(profile, ['location_id'])
          const legacyLocationId = detectedAssignmentColumn
            ? String(member[detectedAssignmentColumn] ?? '')
            : ''
          const locationIds =
            detectedRelationKey && relationLocationIds.length > 0
              ? relationLocationIds
              : profileLocationId
                ? [profileLocationId]
                : legacyLocationId
                  ? [legacyLocationId]
                  : []
          const name =
            getText(profile, ['full_name', 'name', 'display_name']) ||
            getText(member, ['full_name', 'name', 'display_name']) ||
            'Nama belum tersedia'
          const employeeProfileKeyColumn: Employee['profileKeyColumn'] = profile
            ? Object.hasOwn(profile, 'id')
              ? 'id'
              : Object.hasOwn(profile, 'user_id')
                ? 'user_id'
                : null
            : null

          return {
            userId,
            name,
            email: getText(profile, ['email']) || getText(member, ['email']),
            phone:
              getText(profile, ['phone', 'phone_number', 'whatsapp']) ||
              getText(member, ['phone', 'phone_number', 'whatsapp']),
            role: getText(member, ['role']) || 'Tidak tersedia',
            isActive: member.is_active === true,
            locationIds,
            relationRefId,
            profileKeyColumn: employeeProfileKeyColumn,
            profileLookupValue: profile
              ? getText(profile, ['id', 'user_id'])
              : userId,
            profileNameColumn: profile
              ? ['full_name', 'name', 'display_name'].find((key) =>
                  Object.hasOwn(profile, key)
                ) ?? null
              : null,
            profilePhoneColumn: profile
              ? ['phone', 'phone_number', 'whatsapp'].find((key) =>
                  Object.hasOwn(profile, key)
                ) ?? null
              : null,
            profileHasLocationColumn: profile ? Object.hasOwn(profile, 'location_id') : false,
            defaultShiftId: getText(profile, ['default_shift_id']) || null,
          }
        })

      setEmployees(mappedEmployees)

      if (!detectedRelationKey) {
        setNoticeMsg((current) =>
          [
            current,
            `Penugasan employee_locations belum dapat dimuat; periksa akses tabel dan kolom employee_id/user_id/company_member_id/member_id/location_id. ${relationError}`,
          ]
            .filter(Boolean)
            .join(' ')
        )
      }
      return true
    } catch (error: unknown) {
      if (!silent) {
        setEmployees([])
        setCompanyId(null)
        setCompanyName('')
        setCurrentRole('')
        setErrorMsg(
          error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat data karyawan.'
        )
      }
      return false
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    // Loading is asynchronous; avoid running its state updates during effect execution.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
    // Supabase client is memoized for the lifetime of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase])

  const openAddModal = useCallback(() => {
    setEditingUserId(null)
    setForm({ ...EMPTY_FORM, locationIds: locations[0] ? [locations[0].id] : [] })
    setInviteName('')
    setInviteContact('')
    setErrorMsg('')
    setSuccessMsg('')
    setNoticeMsg('')
    setInviteError('')
    setIsOpenModal(true)
  }, [locations])

  const openEditModal = (employee: Employee) => {
    setEditingUserId(employee.userId)
    setForm({
      role: employee.role,
      isActive: employee.isActive,
      locationIds: employee.locationIds,
      profileName: employee.name.startsWith('Karyawan ')
        ? ''
        : employee.name,
      profilePhone: employee.phone,
      defaultShiftId: employee.defaultShiftId ?? '',
    })
    setErrorMsg('')
    setSuccessMsg('')
    setNoticeMsg('')
    setIsOpenModal(true)
  }

  useEffect(() => {
    const openInviteFromLink = () => {
      if (window.location.hash !== '#invite' || loading || !canManage) return
      openAddModal()
      window.history.replaceState(
        window.history.state,
        '',
        `${window.location.pathname}${window.location.search}`
      )
    }

    openInviteFromLink()
    window.addEventListener('hashchange', openInviteFromLink)
    return () => window.removeEventListener('hashchange', openInviteFromLink)
  }, [canManage, loading, openAddModal])

  const refreshEmployeeList = useEffectEvent(() => {
    void loadData(true)
  })

  useEffect(() => {
    if (!canManage) return
    const refreshVisiblePage = () => {
      if (document.visibilityState === 'visible') refreshEmployeeList()
    }
    const intervalId = window.setInterval(refreshVisiblePage, 15000)
    window.addEventListener('focus', refreshVisiblePage)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refreshVisiblePage)
    }
  }, [canManage])

  const synchronizeEmployeeLocations = async (
    referenceId: string,
    currentLocationIds: string[],
    nextLocationIds: string[]
  ) => {
    if (!relationKeyColumn) return

    const removedLocationIds = currentLocationIds.filter(
      (locationId) => !nextLocationIds.includes(locationId)
    )
    const addedLocationIds = nextLocationIds.filter(
      (locationId) => !currentLocationIds.includes(locationId)
    )

    if (removedLocationIds.length > 0) {
      const { error } = await supabase
        .from('employee_locations')
        .delete()
        .eq(relationKeyColumn, referenceId)
        .in('location_id', removedLocationIds)
      if (error) {
        throw new Error(`Gagal menghapus penugasan lama pada employee_locations: ${error.message}`)
      }
    }

    if (addedLocationIds.length > 0) {
      const assignments = addedLocationIds.map((locationId) => ({
        [relationKeyColumn]: referenceId,
        location_id: locationId,
      }))
      const { error } = await supabase.from('employee_locations').insert(assignments)
      if (error) {
        throw new Error(
          `Perubahan anggota tersimpan, tetapi penugasan employee_locations gagal disimpan. Periksa kolom ${relationKeyColumn}/location_id dan kebijakan akses: ${error.message}`
        )
      }
    }
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')
    setNoticeMsg('')

    if (!companyId) {
      setErrorMsg('Perusahaan aktif belum ditemukan.')
      return
    }
    if (currentRole !== 'owner' && currentRole !== 'admin') {
      setErrorMsg('Hanya pemilik atau admin perusahaan yang dapat mengelola karyawan.')
      return
    }

    if (!editingUserId) {
      if (!inviteName.trim()) {
        setErrorMsg('Nama lengkap karyawan wajib diisi.')
        return
      }
    }
    if (editingUserId && currentRole !== 'owner' && form.role !== 'employee') {
      setErrorMsg('Admin hanya dapat menetapkan role karyawan. Hubungi pemilik untuk role lain.')
      return
    }

    setSaving(true)
    try {
      if (!editingUserId) {
        const contact = inviteContact.trim()
        const isEmail = contact.includes('@')
        const response = await fetch('/api/invites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            invited_name: inviteName.trim(),
            invited_email: isEmail ? contact : null,
            invited_phone: contact && !isEmail ? contact : null,
            default_location_id: form.locationIds[0] || null,
          }),
        })
        const result: unknown = await response.json()
        if (!response.ok || !isRecord(result) || !isRecord(result.invite)) {
          const message =
            isRecord(result) && typeof result.error === 'string'
              ? result.error
              : 'Gagal membuat undangan karyawan.'
          throw new Error(message)
        }
        setIsOpenModal(false)
        setInviteName('')
        setInviteContact('')
        setForm(EMPTY_FORM)
        setSuccessMsg(`Undangan untuk ${inviteName.trim()} berhasil dibuat. Link tersedia di daftar karyawan.`)
        await loadInviteLinks()
        return
      }

      const changes: RawRecord = {
        role: form.role,
        is_active: form.isActive,
      }
      if (!relationKeyColumn && assignmentColumn) {
        changes[assignmentColumn] = form.locationIds[0] || null
      }

      const { data, error } = await supabase
        .from('company_members')
        .update(changes)
        .eq('company_id', companyId)
        .eq('user_id', editingUserId)
        .select('user_id')
        .maybeSingle()

      if (error) {
        throw new Error(
          `Gagal memperbarui karyawan. Pastikan kolom role/is_active${assignmentColumn ? `/${assignmentColumn}` : ''} didukung dan kebijakan akses mengizinkan perubahan. ${error.message}`
        )
      }
      if (!data) throw new Error('Data karyawan tidak ditemukan atau perubahan tidak diizinkan.')

      const employee = employees.find((item) => item.userId === editingUserId)
      if (relationKeyColumn && employee) {
        await synchronizeEmployeeLocations(
          employee.relationRefId,
          employee.locationIds,
          form.locationIds
        )
      }
      const profileChanges: RawRecord = {}
      if (employee?.profileNameColumn) {
        profileChanges[employee.profileNameColumn] = form.profileName.trim() || null
      }
      if (employee?.profilePhoneColumn) {
        profileChanges[employee.profilePhoneColumn] = form.profilePhone.trim() || null
      }
      if (employee?.profileHasLocationColumn) {
        profileChanges.location_id = form.locationIds[0] || null
      }
      profileChanges.default_shift_id = form.defaultShiftId || null
      if (Object.keys(profileChanges).length > 0 && employee?.profileKeyColumn) {
        const { data: updatedProfile, error: profileError } = await supabase
          .from('profiles')
          .update(profileChanges)
          .eq(employee.profileKeyColumn, employee.profileLookupValue)
          .select(employee.profileKeyColumn)
          .maybeSingle()

        if (profileError) {
          throw new Error(
            `Keanggotaan tersimpan, tetapi profil gagal diperbarui: ${profileError.message}`
          )
        }
        if (!updatedProfile) {
          throw new Error('Keanggotaan tersimpan, tetapi baris profil tidak ditemukan atau tidak dapat diubah.')
        }
      }

      setIsOpenModal(false)
      setForm(EMPTY_FORM)
      await loadData()
    } catch (error: unknown) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Terjadi kesalahan saat menyimpan data karyawan.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleDeactivate = async (employee: Employee) => {
    if (!companyId) return
    if (currentRole !== 'owner' && currentRole !== 'admin') {
      setErrorMsg('Hanya pemilik atau admin perusahaan yang dapat menonaktifkan karyawan.')
      return
    }
    if (!window.confirm(`Nonaktifkan keanggotaan ${employee.name}?`)) return

    setErrorMsg('')
    setSuccessMsg('')
    setNoticeMsg('')
    setSaving(true)
    try {
      const { data, error } = await supabase
        .from('company_members')
        .update({ is_active: false })
        .eq('company_id', companyId)
        .eq('user_id', employee.userId)
        .select('user_id')
        .maybeSingle()

      if (error) {
        throw new Error(`Gagal menonaktifkan karyawan. Kolom is_active harus tersedia. ${error.message}`)
      }
      if (!data) throw new Error('Karyawan tidak ditemukan atau perubahan tidak diizinkan.')
      await loadData()
    } catch (error: unknown) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Terjadi kesalahan saat menonaktifkan karyawan.'
      )
    } finally {
      setSaving(false)
    }
  }

  const activeCount = employees.filter((employee) => employee.isActive).length
  const editingEmployee = employees.find((employee) => employee.userId === editingUserId)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">Manajemen Karyawan</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {companyName ? `Anggota ${companyName}` : 'Kelola anggota perusahaan aktif'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setSuccessMsg('')
              void loadData()
            }}
            disabled={loading || saving}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Muat Ulang
          </button>
          <button
            type="button"
            onClick={openAddModal}
            disabled={!canManage || loading || saving}
            className="min-h-12 flex items-center justify-center gap-2 rounded-xl bg-[#087443] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#065F37] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span aria-hidden="true">＋</span> Undang Karyawan
          </button>
        </div>
      </div>

      {successMsg && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {successMsg}
        </p>
      )}
      {inviteError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {inviteError}
        </p>
      )}
      {inviteNotice && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {inviteNotice}
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMsg}
        </p>
      )}
      {noticeMsg && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {noticeMsg}
        </p>
      )}
      {profileWarning && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {profileWarning}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Karyawan</span>
          <div className="text-2xl font-extrabold text-slate-900">{employees.length} Orang</div>
        </div>
        <div className="space-y-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Status Aktif</span>
          <div className="text-2xl font-extrabold text-emerald-600">{activeCount} Orang</div>
        </div>
        <div className="space-y-1 rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-700">Menunggu Gabung</span>
          <div className="text-2xl font-extrabold text-amber-900">{inviteLinks.length} Undangan</div>
        </div>
        <div className="space-y-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Lokasi Aktif</span>
          <div className="text-2xl font-extrabold text-[#087443]">{locations.length} Lokasi</div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Memuat data perusahaan dan karyawan...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th className="px-6 py-4">Nama Karyawan</th>
                  <th className="px-6 py-4">Email / Kontak</th>
                  <th className="px-6 py-4">Peran</th>
                  <th className="px-6 py-4">Penugasan Outlet</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {inviteLinks.map((invite) => {
                  const message = `Halo ${invite.invited_name}, Anda diundang bergabung ke ${companyName} di Tabsen. Selesaikan pendaftaran melalui link ini: ${invite.url}`
                  const phoneDigits = invite.invited_phone?.replace(/\D/g, '') ?? ''
                  const whatsappPhone = phoneDigits.startsWith('0')
                    ? `62${phoneDigits.slice(1)}`
                    : phoneDigits
                  const whatsappUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`
                  const locationName = invite.locationName || 'Belum ditetapkan'

                  return (
                    <tr key={`invite-${invite.id}`} className="bg-amber-50/60">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-xs font-bold text-amber-800">
                            {invite.invited_name.charAt(0).toUpperCase()}
                          </div>
                          <div className="font-bold text-slate-900">{invite.invited_name}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-slate-600">
                        <div>{invite.invited_email || 'Email belum diisi'}</div>
                        <div className="text-xs text-slate-400">
                          {invite.invited_phone || 'WhatsApp belum diisi'}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-600">Karyawan</td>
                      <td className="px-6 py-4 text-slate-600">{locationName}</td>
                      <td className="px-6 py-4">
                        <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                          Menunggu Gabung (Invited)
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copyInviteLink(invite)}
                            className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white"
                          >
                            {copiedInviteToken === invite.token ? 'Tersalin!' : 'Salin Link'}
                          </button>
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                          >
                            Kirim WA
                          </a>
                          <button
                            type="button"
                            onClick={() => void revokeInviteLink(invite)}
                            disabled={revokingToken !== null}
                            className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                          >
                            {revokingToken === invite.token ? 'Membatalkan...' : 'Batalkan'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {employees.map((employee) => {
                  const assignedLocations = employee.locationIds.map((locationId) => {
                    const location = locations.find((item) => item.id === locationId)
                    return location?.name ?? 'Lokasi tidak tersedia'
                  })
                  return (
                    <tr key={employee.userId} className="transition hover:bg-slate-50/60">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-xs font-bold text-[#087443]">
                            {employee.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">{employee.name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-slate-600">
                        <div>{employee.email || 'Email tidak tersedia'}</div>
                        <div className="text-xs text-slate-400">{employee.phone || 'Kontak tidak tersedia'}</div>
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-600">{formatRole(employee.role)}</td>
                      <td className="px-6 py-4 text-slate-600">
                        {assignedLocations.length > 0 ? assignedLocations.join(', ') : 'Belum ditetapkan'}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            employee.isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {employee.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="space-x-2 px-6 py-4 text-right">
                        <button
                          type="button"
                          disabled={!canManage || saving}
                          onClick={() => openEditModal(employee)}
                          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-blue-600 transition hover:bg-blue-50 disabled:opacity-50"
                        >
                          Edit
                        </button>
                        {employee.isActive && (
                          <button
                            type="button"
                            disabled={!canManage || saving}
                            onClick={() => void handleDeactivate(employee)}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                          >
                            Nonaktifkan
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {employees.length === 0 && inviteLinks.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                      {inviteLoading
                        ? 'Memuat undangan dan karyawan...'
                        : 'Belum ada undangan atau anggota pada perusahaan aktif.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isOpenModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="presentation"
        >
          <div
            className="max-h-[90vh] w-full max-w-md space-y-6 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="employee-form-title"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 id="employee-form-title" className="text-lg font-bold text-slate-900">
                  {editingUserId ? 'Edit Keanggotaan' : 'Undang Karyawan'}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {editingUserId
                    ? 'Perbarui role, status, dan penugasan karyawan.'
                    : 'Karyawan akan menerima link untuk membuat password dan bergabung sendiri.'}
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setIsOpenModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition hover:bg-slate-200"
                aria-label="Tutup"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              {!editingUserId && (
                <>
                  <div>
                    <label htmlFor="invite-full-name" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                      Nama Lengkap
                    </label>
                    <input
                      id="invite-full-name"
                      type="text"
                      required
                      autoComplete="name"
                      maxLength={120}
                      value={inviteName}
                      onChange={(event) => setInviteName(event.target.value)}
                      placeholder="Nama lengkap karyawan"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-base focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="invite-contact" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                      No. WhatsApp / Email (opsional)
                    </label>
                    <input
                      id="invite-contact"
                      type="text"
                      autoComplete="off"
                      value={inviteContact}
                      onChange={(event) => setInviteContact(event.target.value)}
                      placeholder="08xx atau nama@email.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-base focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>
                </>
              )}

              {editingUserId && (
                <>
                  {editingEmployee?.profileNameColumn && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                        Nama
                      </label>
                      <input
                        value={form.profileName}
                        onChange={(event) => setForm({ ...form, profileName: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  )}
                  {editingEmployee?.profilePhoneColumn && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                        Nomor Kontak
                      </label>
                      <input
                        value={form.profilePhone}
                        onChange={(event) => setForm({ ...form, profilePhone: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  )}
                  {!editingEmployee?.profileNameColumn && !editingEmployee?.profilePhoneColumn && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      Nama/kontak tidak dapat diedit: tabel profiles tidak menyediakan kolom profil yang dikenali untuk anggota ini.
                    </p>
                  )}
                  {editingEmployee?.profileKeyColumn && (
                    <div>
                      <label htmlFor="employee-default-shift" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                        Shift Default
                      </label>
                      <select
                        id="employee-default-shift"
                        value={form.defaultShiftId}
                        onChange={(event) => setForm({ ...form, defaultShiftId: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-base focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                      >
                        <option value="">Tidak ada shift default</option>
                        {shifts.map((shift) => (
                          <option key={shift.id} value={shift.id}>{shift.name}</option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        Berlaku otomatis jika karyawan tidak memiliki penugasan khusus per karyawan maupun per lokasi.
                      </p>
                    </div>
                  )}
                </>
              )}

              {editingUserId && (
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Peran
                  </label>
                  <select
                    value={form.role}
                    onChange={(event) => setForm({ ...form, role: event.target.value })}
                    disabled={currentRole !== 'owner'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-base focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100"
                  >
                    <option value="employee">Karyawan</option>
                    <option value="admin">Admin</option>
                    {currentRole === 'owner' && <option value="owner">Pemilik</option>}
                  </select>
                  {currentRole !== 'owner' && (
                    <p className="mt-1 text-xs text-slate-500">Perubahan role selain karyawan hanya dapat dilakukan pemilik.</p>
                  )}
                </div>
              )}

              {editingUserId && (
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Keanggotaan aktif
                </label>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Lokasi Kerja
                </label>
                {!editingUserId ? (
                  locations.length > 0 ? (
                    <select
                      value={form.locationIds[0] ?? ''}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          locationIds: event.target.value ? [event.target.value] : [],
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-base focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                    >
                      <option value="">Pilih lokasi kerja</option>
                      {locations.map((location) => (
                        <option key={location.id} value={location.id}>{location.name}</option>
                      ))}
                    </select>
                  ) : (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      Belum ada lokasi aktif. Undangan tetap dapat dibuat tanpa lokasi.
                    </p>
                  )
                ) : relationKeyColumn || assignmentColumn || profileLocationSupported || editingEmployee?.profileHasLocationColumn ? (
                  locations.length > 0 ? (
                    <fieldset className="max-h-40 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <legend className="sr-only">Pilih satu atau beberapa lokasi</legend>
                      {locations.map((location) => (
                        <label key={location.id} className="flex items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={form.locationIds.includes(location.id)}
                            onChange={(event) =>
                              setForm({
                                ...form,
                                locationIds: event.target.checked
                                  ? [...form.locationIds, location.id]
                                  : form.locationIds.filter((id) => id !== location.id),
                              })
                            }
                            className="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          {location.name}
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      Belum ada lokasi aktif. Tambahkan lokasi sebelum menetapkan outlet.
                    </p>
                  )
                ) : (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    Penugasan outlet belum didukung: employee_locations tidak dapat diakses, dan tidak ditemukan kolom penugasan di company_members/profiles.location_id.
                  </p>
                )}
              </div>

              {errorMsg && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {errorMsg}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setIsOpenModal(false)}
                  className="flex-1 rounded-xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-12 flex-1 rounded-xl bg-[#3DDC84] py-3 text-base font-bold text-[#063B24] shadow-md shadow-[#3DDC84]/20 transition hover:bg-[#6BE99F] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#3DDC84] disabled:cursor-wait disabled:opacity-50"
                >
                  {saving
                    ? 'Menyimpan...'
                    : editingUserId
                      ? 'Simpan Perubahan'
                      : 'Kirim Undangan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
