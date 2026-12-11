'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Tab = 'shifts' | 'assignments'
type AssignmentFilter = 'all' | 'employee' | 'location'
type AssignmentTarget = 'employee' | 'location'

interface ShiftRecord {
  id: string
  name: string
  start_time: string
  end_time: string
  grace_minutes: number
  timezone: string
  is_active: boolean
}

interface AssignmentRecord {
  id: string
  shift_id: string
  company_member_id: string | null
  location_id: string | null
  day_of_week: number | null
  effective_from: string
  effective_until: string | null
  is_active: boolean
}

interface MemberOption {
  id: string
  name: string
}

interface LocationOption {
  id: string
  name: string
}

interface ShiftForm {
  name: string
  startTime: string
  endTime: string
  graceMinutes: string
  timezone: string
  isActive: boolean
}

interface AssignmentForm {
  target: AssignmentTarget
  companyMemberId: string
  locationId: string
  shiftId: string
  dayOfWeek: string
  effectiveFrom: string
  effectiveUntil: string
}

const EMPTY_SHIFT_FORM: ShiftForm = {
  name: '',
  startTime: '09:00',
  endTime: '17:00',
  graceMinutes: '5',
  timezone: 'Asia/Jakarta',
  isActive: true,
}

const WEEKDAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

function localDateString() {
  const date = new Date()
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

function displayTime(time: string) {
  return time.slice(0, 5)
}

export default function ShiftsPage() {
  const supabase = useMemo(() => createClient(), [])
  const [today, setToday] = useState('')
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [currentRole, setCurrentRole] = useState('')
  const [tab, setTab] = useState<Tab>('shifts')
  const [shifts, setShifts] = useState<ShiftRecord[]>([])
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([])
  const [members, setMembers] = useState<MemberOption[]>([])
  const [locations, setLocations] = useState<LocationOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [noticeMessage, setNoticeMessage] = useState('')
  const [filter, setFilter] = useState<AssignmentFilter>('all')
  const [shiftDialog, setShiftDialog] = useState(false)
  const [assignmentDialog, setAssignmentDialog] = useState(false)
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null)
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null)
  const [shiftForm, setShiftForm] = useState<ShiftForm>(EMPTY_SHIFT_FORM)
  const [assignmentForm, setAssignmentForm] = useState<AssignmentForm>({
    target: 'employee',
    companyMemberId: '',
    locationId: '',
    shiftId: '',
    dayOfWeek: '',
    effectiveFrom: '',
    effectiveUntil: '',
  })
  const canManage = currentRole === 'owner' || currentRole === 'admin'

  async function loadData() {
    setLoading(true)
    setErrorMessage('')
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw new Error(userError.message)
      if (!user) throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')

      const { data: membership, error: membershipError } = await supabase
        .from('company_members')
        .select('company_id, role')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (membershipError) throw new Error(membershipError.message)
      if (!membership?.company_id) throw new Error('Akun Anda belum terhubung ke perusahaan aktif.')

      const activeCompanyId = String(membership.company_id)
      setCompanyId(activeCompanyId)
      setCurrentRole(String(membership.role ?? ''))

      const [shiftResult, assignmentResult, memberResult, locationResult] = await Promise.all([
        supabase.from('shifts').select('*').eq('company_id', activeCompanyId).order('start_time'),
        supabase.from('shift_assignments').select('*').eq('company_id', activeCompanyId).order('effective_from', { ascending: false }),
        supabase.from('company_members').select('id, user_id').eq('company_id', activeCompanyId).eq('is_active', true),
        supabase.from('locations').select('id, branch_name').eq('company_id', activeCompanyId).or('is_active.is.null,is_active.eq.true').order('branch_name'),
      ])

      if (shiftResult.error) throw new Error(`Gagal memuat daftar shift: ${shiftResult.error.message}`)
      if (assignmentResult.error) throw new Error(`Gagal memuat penugasan shift: ${assignmentResult.error.message}`)
      if (memberResult.error) throw new Error(`Gagal memuat karyawan aktif: ${memberResult.error.message}`)
      if (locationResult.error) throw new Error(`Gagal memuat lokasi: ${locationResult.error.message}`)

      const memberRows = memberResult.data ?? []
      const userIds = memberRows.map((member) => String(member.user_id)).filter(Boolean)
      let profileRows: { id?: string; user_id?: string; full_name?: string | null }[] = []
      if (userIds.length > 0) {
        const byId = await supabase.from('profiles').select('id, full_name').in('id', userIds)
        if (!byId.error) profileRows = byId.data ?? []
        if (profileRows.length < userIds.length) {
          const byUserId = await supabase.from('profiles').select('user_id, full_name').in('user_id', userIds)
          if (!byUserId.error) {
            const knownIds = new Set(profileRows.map((profile) => String(profile.id ?? profile.user_id)))
            profileRows = [...profileRows, ...(byUserId.data ?? []).filter((profile) => !knownIds.has(String(profile.user_id)))]
          }
        }
      }
      const profileNameByUserId = new Map<string, string>()
      for (const profile of profileRows) {
        const name = String(profile.full_name ?? '').trim()
        if (name && profile.id) profileNameByUserId.set(String(profile.id), name)
        if (name && profile.user_id) profileNameByUserId.set(String(profile.user_id), name)
      }

      setShifts((shiftResult.data ?? []) as ShiftRecord[])
      setAssignments((assignmentResult.data ?? []) as AssignmentRecord[])
      setMembers(memberRows.map((member) => ({
        id: String(member.id),
        name: profileNameByUserId.get(String(member.user_id)) || 'Nama belum tersedia',
      })))
      setLocations((locationResult.data ?? []).map((location) => ({
        id: String(location.id),
        name: String(location.branch_name || 'Lokasi tanpa nama'),
      })))
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal memuat data shift.')
      setShifts([])
      setAssignments([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const currentDate = localDateString()
    // Keep the current date out of the prerendered shell.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(currentDate)
    setAssignmentForm((current) => ({
      ...current,
      effectiveFrom: current.effectiveFrom || currentDate,
    }))
    // Load company-scoped data once the browser Supabase client is ready.
    void loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase])

  function openNewShift() {
    setEditingShiftId(null)
    setShiftForm(EMPTY_SHIFT_FORM)
    setErrorMessage('')
    setShiftDialog(true)
  }

  function openEditShift(shift: ShiftRecord) {
    setEditingShiftId(shift.id)
    setShiftForm({
      name: shift.name,
      startTime: displayTime(shift.start_time),
      endTime: displayTime(shift.end_time),
      graceMinutes: String(shift.grace_minutes),
      timezone: shift.timezone || 'Asia/Jakarta',
      isActive: shift.is_active,
    })
    setErrorMessage('')
    setShiftDialog(true)
  }

  function openNewAssignment() {
    setEditingAssignmentId(null)
    setAssignmentForm({
      target: 'employee',
      companyMemberId: members[0]?.id ?? '',
      locationId: locations[0]?.id ?? '',
      shiftId: shifts.find((shift) => shift.is_active)?.id ?? '',
      dayOfWeek: '',
      effectiveFrom: localDateString(),
      effectiveUntil: '',
    })
    setErrorMessage('')
    setAssignmentDialog(true)
  }

  function openEditAssignment(assignment: AssignmentRecord) {
    setEditingAssignmentId(assignment.id)
    setAssignmentForm({
      target: assignment.company_member_id ? 'employee' : 'location',
      companyMemberId: assignment.company_member_id ?? '',
      locationId: assignment.location_id ?? '',
      shiftId: assignment.shift_id,
      dayOfWeek: assignment.day_of_week === null ? '' : String(assignment.day_of_week),
      effectiveFrom: assignment.effective_from,
      effectiveUntil: assignment.effective_until ?? '',
    })
    setErrorMessage('')
    setAssignmentDialog(true)
  }

  async function saveShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyId || !canManage) {
      setErrorMessage('Hanya pemilik atau admin perusahaan yang dapat mengelola shift.')
      return
    }
    setSaving(true)
    setErrorMessage('')
    const values = {
      company_id: companyId,
      name: shiftForm.name.trim(),
      start_time: shiftForm.startTime,
      end_time: shiftForm.endTime,
      grace_minutes: Number(shiftForm.graceMinutes),
      timezone: shiftForm.timezone.trim() || 'Asia/Jakarta',
      is_active: shiftForm.isActive,
    }
    try {
      const result = editingShiftId
        ? await supabase.from('shifts').update({
            name: values.name,
            start_time: values.start_time,
            end_time: values.end_time,
            grace_minutes: values.grace_minutes,
            timezone: values.timezone,
            is_active: values.is_active,
          }).eq('company_id', companyId).eq('id', editingShiftId).select('id').maybeSingle()
        : await supabase.from('shifts').insert(values).select('id').maybeSingle()
      if (result.error) throw new Error(result.error.message)
      if (!result.data) throw new Error('Perubahan tidak tersimpan atau tidak diizinkan.')
      setShiftDialog(false)
      setNoticeMessage(editingShiftId ? 'Shift berhasil diperbarui.' : 'Shift berhasil ditambahkan.')
      await loadData()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal menyimpan shift.')
    } finally {
      setSaving(false)
    }
  }

  async function saveAssignment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyId || !canManage) {
      setErrorMessage('Hanya pemilik atau admin perusahaan yang dapat mengelola penugasan.')
      return
    }
    const targetId = assignmentForm.target === 'employee'
      ? assignmentForm.companyMemberId
      : assignmentForm.locationId
    if (!targetId) {
      setErrorMessage(assignmentForm.target === 'employee' ? 'Pilih karyawan.' : 'Pilih lokasi.')
      return
    }
    setSaving(true)
    setErrorMessage('')
    const values = {
      company_id: companyId,
      shift_id: assignmentForm.shiftId,
      company_member_id: assignmentForm.target === 'employee' ? assignmentForm.companyMemberId : null,
      location_id: assignmentForm.target === 'location' ? assignmentForm.locationId : null,
      day_of_week: assignmentForm.dayOfWeek === '' ? null : Number(assignmentForm.dayOfWeek),
      effective_from: assignmentForm.effectiveFrom,
      effective_until: assignmentForm.effectiveUntil || null,
      is_active: true,
    }
    try {
      const result = editingAssignmentId
        ? await supabase.from('shift_assignments').update({
            shift_id: values.shift_id,
            company_member_id: values.company_member_id,
            location_id: values.location_id,
            day_of_week: values.day_of_week,
            effective_from: values.effective_from,
            effective_until: values.effective_until,
            is_active: values.is_active,
          }).eq('company_id', companyId).eq('id', editingAssignmentId).select('id').maybeSingle()
        : await supabase.from('shift_assignments').insert(values).select('id').maybeSingle()
      if (result.error) throw new Error(result.error.message)
      if (!result.data) throw new Error('Perubahan tidak tersimpan atau tidak diizinkan.')
      setAssignmentDialog(false)
      setNoticeMessage(editingAssignmentId ? 'Penugasan berhasil diperbarui.' : 'Penugasan berhasil ditambahkan.')
      await loadData()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal menyimpan penugasan.')
    } finally {
      setSaving(false)
    }
  }

  async function deactivateShift(shift: ShiftRecord) {
    if (!companyId || !canManage || !window.confirm(`Nonaktifkan shift ${shift.name}?`)) return
    setSaving(true)
    setErrorMessage('')
    try {
      const { data, error } = await supabase.from('shifts').update({ is_active: false }).eq('company_id', companyId).eq('id', shift.id).select('id').maybeSingle()
      if (error) throw new Error(error.message)
      if (!data) throw new Error('Shift tidak ditemukan atau perubahan tidak diizinkan.')
      setNoticeMessage('Shift dinonaktifkan. Riwayat dan penugasan lama tetap tersimpan.')
      await loadData()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal menonaktifkan shift.')
    } finally {
      setSaving(false)
    }
  }

  async function deactivateAssignment(assignment: AssignmentRecord) {
    if (!companyId || !canManage || !window.confirm('Nonaktifkan penugasan jadwal ini?')) return
    setSaving(true)
    setErrorMessage('')
    try {
      const { data, error } = await supabase.from('shift_assignments').update({ is_active: false }).eq('company_id', companyId).eq('id', assignment.id).select('id').maybeSingle()
      if (error) throw new Error(error.message)
      if (!data) throw new Error('Penugasan tidak ditemukan atau perubahan tidak diizinkan.')
      setNoticeMessage('Penugasan berhasil dinonaktifkan.')
      await loadData()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal menonaktifkan penugasan.')
    } finally {
      setSaving(false)
    }
  }

  const activeShifts = shifts.filter((shift) => shift.is_active)
  const visibleAssignments = assignments.filter((assignment) => {
    if (!assignment.is_active || (assignment.effective_until && assignment.effective_until < today)) return false
    if (filter === 'employee') return Boolean(assignment.company_member_id)
    if (filter === 'location') return Boolean(assignment.location_id)
    return true
  })

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">Jadwal Shift</h2>
          <p className="mt-1 text-sm text-slate-500">Atur jam kerja dan penugasan untuk tim serta lokasi Anda.</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={tab === 'shifts' ? openNewShift : openNewAssignment}
            disabled={loading || saving}
            className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {tab === 'shifts' ? '+ Tambah Shift' : '+ Tambah Penugasan'}
          </button>
        )}
      </header>

      <div role="tablist" aria-label="Pengelolaan jadwal" className="flex gap-1 border-b border-slate-200">
        <button type="button" role="tab" aria-selected={tab === 'shifts'} onClick={() => setTab('shifts')} className={`min-h-11 border-b-2 px-4 text-sm font-semibold ${tab === 'shifts' ? 'border-emerald-700 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
          Daftar Shift
        </button>
        <button type="button" role="tab" aria-selected={tab === 'assignments'} onClick={() => setTab('assignments')} className={`min-h-11 border-b-2 px-4 text-sm font-semibold ${tab === 'assignments' ? 'border-emerald-700 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
          Penugasan Jadwal
        </button>
      </div>

      {!canManage && !loading && (
        <p className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">Anda dapat melihat jadwal. Hanya pemilik atau admin yang dapat mengubahnya.</p>
      )}
      {errorMessage && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{errorMessage}</p>}
      {noticeMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{noticeMessage}</p>}

      {tab === 'shifts' ? (
        <section role="tabpanel" aria-label="Daftar Shift" className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          {loading ? <p className="p-5 text-sm text-slate-500">Memuat daftar shift...</p> : shifts.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">Belum ada shift. Tambahkan jam kerja pertama untuk perusahaan Anda.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {shifts.map((shift) => {
                const overnight = shift.end_time <= shift.start_time
                return (
                  <li key={shift.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-slate-900">{shift.name}</h3>
                        {overnight && <span className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-800">Lintas Hari</span>}
                        <span className={`rounded-md px-2 py-1 text-xs font-medium ${shift.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{shift.is_active ? 'Aktif' : 'Nonaktif'}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{displayTime(shift.start_time)} - {displayTime(shift.end_time)} <span className="px-1 text-slate-300">·</span> Toleransi {shift.grace_minutes} menit</p>
                      <p className="mt-0.5 text-xs text-slate-400">Zona waktu: {shift.timezone}</p>
                    </div>
                    {canManage && <div className="flex shrink-0 gap-2">
                      <button type="button" onClick={() => openEditShift(shift)} disabled={saving} className="min-h-9 rounded-md border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Edit</button>
                      {shift.is_active && <button type="button" onClick={() => void deactivateShift(shift)} disabled={saving} className="min-h-9 rounded-md px-3 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50">Nonaktifkan</button>}
                    </div>}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : (
        <section role="tabpanel" aria-label="Penugasan Jadwal" className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-medium text-slate-600">Tampilkan</span>
            {([
              ['all', 'Semua'],
              ['employee', 'Per Karyawan'],
              ['location', 'Per Lokasi'],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`min-h-9 rounded-md border px-3 text-sm font-medium ${filter === value ? 'border-emerald-700 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{label}</button>
            ))}
          </div>
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            {loading ? <p className="p-5 text-sm text-slate-500">Memuat penugasan jadwal...</p> : visibleAssignments.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">Belum ada penugasan aktif atau terjadwal untuk filter ini.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {visibleAssignments.map((assignment) => {
                  const employeeTarget = Boolean(assignment.company_member_id)
                  const targetName = employeeTarget
                    ? members.find((member) => member.id === assignment.company_member_id)?.name ?? 'Karyawan tidak tersedia'
                    : locations.find((location) => location.id === assignment.location_id)?.name ?? 'Lokasi tidak tersedia'
                  const assignedShift = shifts.find((shift) => shift.id === assignment.shift_id)
                  const dayName = assignment.day_of_week === null ? 'Semua hari' : WEEKDAYS[assignment.day_of_week] ?? 'Hari tidak valid'
                  return (
                    <li key={assignment.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-md px-2 py-1 text-xs font-semibold ${employeeTarget ? 'bg-amber-50 text-amber-900' : 'bg-sky-50 text-sky-900'}`}>{employeeTarget ? 'Prioritas 1 · Karyawan' : 'Prioritas 2 · Lokasi'}</span>
                          <h3 className="font-semibold text-slate-900">{targetName}</h3>
                        </div>
                        <p className="mt-1 text-sm text-slate-700">{assignedShift?.name ?? 'Shift tidak tersedia'} <span className="px-1 text-slate-300">·</span> {dayName}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{assignment.effective_from}{assignment.effective_until ? ` sampai ${assignment.effective_until}` : ' dan seterusnya'}</p>
                      </div>
                      {canManage && <div className="flex shrink-0 gap-2">
                        <button type="button" onClick={() => openEditAssignment(assignment)} disabled={saving} className="min-h-9 rounded-md border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Edit</button>
                        <button type="button" onClick={() => void deactivateAssignment(assignment)} disabled={saving} className="min-h-9 rounded-md px-3 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50">Nonaktifkan</button>
                      </div>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <p className="text-xs text-slate-500">Penugasan khusus karyawan memiliki prioritas di atas penugasan lokasi.</p>
        </section>
      )}

      {shiftDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-5" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="shift-dialog-title" className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><h3 id="shift-dialog-title" className="text-lg font-semibold text-slate-900">{editingShiftId ? 'Edit Shift' : 'Tambah Shift'}</h3><p className="mt-1 text-sm text-slate-500">Tentukan jam kerja dan toleransi keterlambatan.</p></div>
              <button type="button" aria-label="Tutup" onClick={() => setShiftDialog(false)} className="min-h-9 min-w-9 rounded-md text-lg text-slate-500 hover:bg-slate-100">×</button>
            </div>
            <form onSubmit={(event) => void saveShift(event)} className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">Nama shift<input required maxLength={100} value={shiftForm.name} onChange={(event) => setShiftForm({ ...shiftForm, name: event.target.value })} placeholder="Contoh: Shift Pagi" className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium text-slate-700">Mulai<input required type="time" value={shiftForm.startTime} onChange={(event) => setShiftForm({ ...shiftForm, startTime: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" /></label>
                <label className="block text-sm font-medium text-slate-700">Selesai<input required type="time" value={shiftForm.endTime} onChange={(event) => setShiftForm({ ...shiftForm, endTime: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" /></label>
              </div>
              {shiftForm.endTime <= shiftForm.startTime && <p className="rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-900">Shift ini selesai keesokan harinya.</p>}
              <label className="block text-sm font-medium text-slate-700">Toleransi terlambat (menit)<input required type="number" min="0" max="1440" value={shiftForm.graceMinutes} onChange={(event) => setShiftForm({ ...shiftForm, graceMinutes: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" /></label>
              <label className="block text-sm font-medium text-slate-700">Zona waktu<input required value={shiftForm.timezone} onChange={(event) => setShiftForm({ ...shiftForm, timezone: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" /></label>
              <label className="flex min-h-10 items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={shiftForm.isActive} onChange={(event) => setShiftForm({ ...shiftForm, isActive: event.target.checked })} className="h-4 w-4 accent-emerald-700" />Shift aktif</label>
              {errorMessage && <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{errorMessage}</p>}
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setShiftDialog(false)} disabled={saving} className="min-h-10 rounded-md border border-slate-200 px-4 text-sm font-medium text-slate-700">Batal</button><button type="submit" disabled={saving} className="min-h-10 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan Shift'}</button></div>
            </form>
          </div>
        </div>
      )}

      {assignmentDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-5" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="assignment-dialog-title" className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><h3 id="assignment-dialog-title" className="text-lg font-semibold text-slate-900">{editingAssignmentId ? 'Edit Penugasan' : 'Tambah Penugasan'}</h3><p className="mt-1 text-sm text-slate-500">Pilih satu target, lalu tentukan shift dan masa berlakunya.</p></div>
              <button type="button" aria-label="Tutup" onClick={() => setAssignmentDialog(false)} className="min-h-9 min-w-9 rounded-md text-lg text-slate-500 hover:bg-slate-100">×</button>
            </div>
            <form onSubmit={(event) => void saveAssignment(event)} className="space-y-4">
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-slate-700">Target penugasan</legend>
                <div className="grid grid-cols-2 gap-2">
                  {([['employee', 'Per Karyawan'], ['location', 'Per Lokasi']] as const).map(([value, label]) => <label key={value} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium ${assignmentForm.target === value ? 'border-emerald-700 bg-emerald-50 text-emerald-900' : 'border-slate-200 text-slate-700'}`}><input type="radio" name="assignment-target" value={value} checked={assignmentForm.target === value} onChange={() => setAssignmentForm({ ...assignmentForm, target: value })} className="accent-emerald-700" />{label}</label>)}
                </div>
              </fieldset>
              {assignmentForm.target === 'employee' ? (
                <label className="block text-sm font-medium text-slate-700">Karyawan<select required value={assignmentForm.companyMemberId} onChange={(event) => setAssignmentForm({ ...assignmentForm, companyMemberId: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base"><option value="">Pilih karyawan</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
              ) : (
                <label className="block text-sm font-medium text-slate-700">Lokasi<select required value={assignmentForm.locationId} onChange={(event) => setAssignmentForm({ ...assignmentForm, locationId: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base"><option value="">Pilih lokasi</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label>
              )}
              <label className="block text-sm font-medium text-slate-700">Shift<select required value={assignmentForm.shiftId} onChange={(event) => setAssignmentForm({ ...assignmentForm, shiftId: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base"><option value="">Pilih shift aktif</option>{activeShifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.name} ({displayTime(shift.start_time)} - {displayTime(shift.end_time)})</option>)}</select></label>
              <label className="block text-sm font-medium text-slate-700">Berlaku pada hari<select value={assignmentForm.dayOfWeek} onChange={(event) => setAssignmentForm({ ...assignmentForm, dayOfWeek: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base"><option value="">Semua Hari</option>{WEEKDAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium text-slate-700">Mulai berlaku<input required type="date" value={assignmentForm.effectiveFrom} onChange={(event) => setAssignmentForm({ ...assignmentForm, effectiveFrom: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-2 text-base" /></label>
                <label className="block text-sm font-medium text-slate-700">Berakhir (opsional)<input type="date" min={assignmentForm.effectiveFrom} value={assignmentForm.effectiveUntil} onChange={(event) => setAssignmentForm({ ...assignmentForm, effectiveUntil: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-2 text-base" /></label>
              </div>
              {errorMessage && <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{errorMessage}</p>}
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setAssignmentDialog(false)} disabled={saving} className="min-h-10 rounded-md border border-slate-200 px-4 text-sm font-medium text-slate-700">Batal</button><button type="submit" disabled={saving || activeShifts.length === 0} className="min-h-10 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan Penugasan'}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}