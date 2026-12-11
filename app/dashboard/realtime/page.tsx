'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type RawRecord = Record<string, unknown>
type QuickStatus = 'all' | 'absent' | 'late' | 'present' | 'checked-out'

interface LocationOption {
  id: string
  name: string
}

interface EmployeeAttendance {
  userId: string
  name: string
  locationId: string
  locationName: string
  checkIn: string | null
  checkOut: string | null
  lateMinutes: number
  attendanceStatus: string
}

function getLocalDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getText(record: RawRecord | undefined, keys: string[]): string {
  for (const key of keys) {
    const value = record?.[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function getNumber(record: RawRecord, key: string): number {
  const value = record[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return 0
}

function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  })
}

function isLate(employee: EmployeeAttendance): boolean {
  return (
    employee.checkIn !== null &&
    (employee.lateMinutes > 0 || employee.attendanceStatus.toLowerCase() === 'late')
  )
}

function getStatus(employee: EmployeeAttendance): 'Belum Masuk' | 'Tepat Waktu' | 'Telat' | 'Sudah Pulang' {
  if (!employee.checkIn) return 'Belum Masuk'
  if (employee.checkOut) return 'Sudah Pulang'
  if (isLate(employee)) return 'Telat'
  return 'Tepat Waktu'
}

function statusStyle(status: ReturnType<typeof getStatus>): string {
  switch (status) {
    case 'Belum Masuk':
      return 'bg-slate-100 text-slate-700'
    case 'Tepat Waktu':
      return 'bg-[#DDF8E9] text-[#075C32]'
    case 'Telat':
      return 'bg-amber-100 text-amber-800'
    case 'Sudah Pulang':
      return 'bg-[#0A3D24] text-white'
  }
}

export default function RealtimePage() {
  const supabase = useMemo(() => createClient(), [])
  const [today, setToday] = useState('')
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [locations, setLocations] = useState<LocationOption[]>([])
  const [employees, setEmployees] = useState<EmployeeAttendance[]>([])
  const [locationFilter, setLocationFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<QuickStatus>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [contextLoading, setContextLoading] = useState(true)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [realtimeState, setRealtimeState] = useState('Menghubungkan...')
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)

  useEffect(() => {
    // Keep the current date out of the prerendered shell.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(getLocalDateString(new Date()))

    let isMounted = true

    async function loadCompanyContext() {
      setContextLoading(true)
      setErrorMsg('')
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser()
        if (userError) throw new Error(userError.message)
        if (!user) throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')

        const { data: membership, error: membershipError } = await supabase
          .from('company_members')
          .select('company_id')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle()

        if (membershipError) {
          throw new Error(`Gagal memuat keanggotaan perusahaan: ${membershipError.message}`)
        }
        if (!membership?.company_id) {
          throw new Error('Akun Anda belum terhubung ke perusahaan aktif.')
        }

        const activeCompanyId = String(membership.company_id)
        const { data: locationRows, error: locationsError } = await supabase
          .from('locations')
          .select('id, branch_name')
          .eq('company_id', activeCompanyId)
          .or('is_active.is.null,is_active.eq.true')
          .order('created_at', { ascending: true })

        if (locationsError) {
          throw new Error(`Gagal memuat lokasi perusahaan: ${locationsError.message}`)
        }

        if (isMounted) {
          setCompanyId(activeCompanyId)
          setLocations(
            (locationRows ?? []).map((location) => ({
              id: String(location.id),
              name: String(location.branch_name || 'Lokasi tanpa nama'),
            }))
          )
        }
      } catch (error: unknown) {
        if (isMounted) {
          setErrorMsg(
            error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat perusahaan.'
          )
        }
      } finally {
        if (isMounted) setContextLoading(false)
      }
    }

    void loadCompanyContext()
    return () => {
      isMounted = false
    }
  }, [supabase])

  const loadToday = useCallback(
    async (showLoading = true) => {
      if (!companyId || !today) return
      if (showLoading) setLoading(true)
      setErrorMsg('')

      try {
        const [memberResult, attendanceResult] = await Promise.all([
          supabase
            .from('company_members')
            .select('*')
            .eq('company_id', companyId)
            .eq('is_active', true)
            .order('created_at', { ascending: true }),
          supabase
            .from('attendances')
            .select('*')
            .eq('company_id', companyId)
            .eq('date', today)
            .order('check_in', { ascending: false }),
        ])

        if (memberResult.error) {
          throw new Error(`Gagal memuat daftar karyawan: ${memberResult.error.message}`)
        }
        if (attendanceResult.error) {
          throw new Error(`Gagal memuat absensi hari ini: ${attendanceResult.error.message}`)
        }

        const members = (memberResult.data ?? []) as RawRecord[]
        const attendanceRows = (attendanceResult.data ?? []) as RawRecord[]
        const userIds = [
          ...new Set(
            [
              ...members.map((member) => getText(member, ['user_id'])),
              ...attendanceRows.map((row) => getText(row, ['user_id'])),
            ].filter(Boolean)
          ),
        ]
        const profileByUserId = new Map<string, RawRecord>()

        if (userIds.length > 0) {
          const byId = await supabase.from('profiles').select('*').in('id', userIds)
          if (!byId.error) {
            for (const profile of (byId.data ?? []) as RawRecord[]) {
              const profileId = getText(profile, ['id'])
              const profileUserId = getText(profile, ['user_id'])
              if (profileId) profileByUserId.set(profileId, profile)
              if (profileUserId) profileByUserId.set(profileUserId, profile)
            }
          }

          if (byId.error || userIds.some((userId) => !profileByUserId.has(userId))) {
            const byUserId = await supabase.from('profiles').select('*').in('user_id', userIds)
            if (!byUserId.error) {
              for (const profile of (byUserId.data ?? []) as RawRecord[]) {
                const profileId = getText(profile, ['id'])
                const profileUserId = getText(profile, ['user_id'])
                if (profileId) profileByUserId.set(profileId, profile)
                if (profileUserId) profileByUserId.set(profileUserId, profile)
              }
            } else if (byId.error) {
              throw new Error(`Gagal memuat nama profil karyawan: ${byUserId.error.message}`)
            }
          }
        }

        const locationsById = new Map(locations.map((location) => [location.id, location.name]))
        const attendanceByUserId = new Map<string, RawRecord>()
        for (const attendance of attendanceRows) {
          const userId = getText(attendance, ['user_id'])
          if (userId && !attendanceByUserId.has(userId)) {
            attendanceByUserId.set(userId, attendance)
          }
        }

        const nextEmployees = members
          .map((member): EmployeeAttendance | null => {
            const userId = getText(member, ['user_id'])
            if (!userId) return null

            const profile = profileByUserId.get(userId)
            const attendance = attendanceByUserId.get(userId)
            const checkIn = getText(attendance, ['check_in']) || null
            const checkOut = getText(attendance, ['check_out']) || null
            const locationId =
              getText(attendance, ['location_id']) ||
              getText(profile, ['location_id']) ||
              getText(member, ['location_id', 'assigned_location_id'])

            return {
              userId,
              name:
                getText(profile, ['full_name', 'name', 'display_name']) ||
                getText(member, ['full_name', 'name', 'display_name']) ||
                'Nama karyawan belum tersedia',
              locationId,
              locationName: locationsById.get(locationId) ?? '',
              checkIn,
              checkOut,
              lateMinutes: Math.max(0, getNumber(attendance ?? {}, 'late_minutes')),
              attendanceStatus: getText(attendance, ['status']),
            }
          })
          .filter((employee): employee is EmployeeAttendance => employee !== null)

        setEmployees(nextEmployees)
        setLastUpdated(
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Asia/Jakarta',
          })
        )
      } catch (error: unknown) {
        setErrorMsg(
          error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat absensi.'
        )
      } finally {
        if (showLoading) setLoading(false)
      }
    },
    [companyId, locations, supabase, today]
  )

  useEffect(() => {
    if (!companyId || !today) return
    let isMounted = true

    const channel = supabase
      .channel(`realtime-attendances-${companyId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'attendances',
          filter: `company_id=eq.${companyId}`,
        },
        () => {
          if (isMounted) void loadToday(false)
        }
      )
      .subscribe((status) => {
        if (!isMounted) return
        if (status === 'SUBSCRIBED') setRealtimeState('Terhubung')
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeState('Koneksi bermasalah')
          setErrorMsg('Koneksi pembaruan otomatis bermasalah. Gunakan tombol Muat Ulang.')
        } else if (status === 'CLOSED') setRealtimeState('Terputus')
      })

    queueMicrotask(() => void loadToday())
    return () => {
      isMounted = false
      void supabase.removeChannel(channel)
    }
  }, [companyId, loadToday, supabase, today])

  const filteredEmployees = employees.filter((employee) => {
    if (
      searchTerm.trim() &&
      !employee.name.toLocaleLowerCase('id-ID').includes(searchTerm.trim().toLocaleLowerCase('id-ID'))
    ) return false
    if (locationFilter !== 'all' && employee.locationId !== locationFilter) return false
    if (statusFilter === 'absent' && employee.checkIn) return false
    if (statusFilter === 'late' && !isLate(employee)) return false
    if (statusFilter === 'present' && !employee.checkIn) return false
    if (statusFilter === 'checked-out' && !employee.checkOut) return false
    return true
  })

  const checkedInCount = employees.filter((employee) => employee.checkIn).length
  const absentCount = employees.filter((employee) => !employee.checkIn).length
  const lateCount = employees.filter(isLate).length
  const checkedOutCount = employees.filter((employee) => employee.checkOut).length
  const quickFilters: { value: QuickStatus; label: string; count: number }[] = [
    { value: 'all', label: 'Semua', count: employees.length },
    { value: 'present', label: 'Sudah masuk', count: checkedInCount },
    { value: 'absent', label: 'Belum masuk', count: absentCount },
    { value: 'late', label: 'Terlambat', count: lateCount },
    { value: 'checked-out', label: 'Sudah pulang', count: checkedOutCount },
  ]

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Kehadiran karyawan</h2>
          <p className="mt-0.5 text-sm text-slate-500">Pantau status masuk dan pulang tim Anda.</p>
        </div>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="flex min-h-10 items-center gap-2 text-xs font-medium text-slate-500">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                realtimeState === 'Terhubung' ? 'animate-pulse bg-[#3DDC84]' : 'bg-amber-500'
              }`}
            />
            {realtimeState}
          </span>
          <button
            type="button"
            onClick={() => void loadToday()}
            disabled={!companyId || loading || contextLoading}
            className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? 'Memuat...' : 'Muat ulang'}
          </button>
        </div>
      </header>

      {errorMsg && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
          {errorMsg}
        </p>
      )}

      <section aria-label="Ringkasan kehadiran" className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <SummaryCard
          label="Total karyawan"
          value={employees.length}
          detail="Tim aktif"
          loading={contextLoading || loading}
          selected={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
        />
        <SummaryCard
          label="Sudah masuk"
          value={checkedInCount}
          detail={`${getShare(checkedInCount, employees.length)} dari tim`}
          loading={contextLoading || loading}
          tone="green"
          selected={statusFilter === 'present'}
          onClick={() => setStatusFilter('present')}
        />
        <SummaryCard
          label="Belum masuk"
          value={absentCount}
          detail={`${getShare(absentCount, employees.length)} dari tim`}
          loading={contextLoading || loading}
          tone="amber"
          selected={statusFilter === 'absent'}
          onClick={() => setStatusFilter('absent')}
        />
        <SummaryCard
          label="Terlambat"
          value={lateCount}
          detail={`${getShare(lateCount, employees.length)} dari tim`}
          loading={contextLoading || loading}
          tone="red"
          selected={statusFilter === 'late'}
          onClick={() => setStatusFilter('late')}
        />
      </section>

      <section aria-label="Cari dan filter kehadiran" className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.55fr)]">
          <label className="relative block">
            <span className="sr-only">Cari nama karyawan</span>
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Cari nama karyawan"
              className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <select
            id="realtime-location"
            aria-label="Pilih lokasi"
            value={locationFilter}
            onChange={(event) => setLocationFilter(event.target.value)}
            disabled={contextLoading}
            className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            <option value="all">Semua lokasi</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </div>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <div className="flex min-w-max gap-2" role="group" aria-label="Filter status">
            {quickFilters.map((filter) => {
              const isSelected = statusFilter === filter.value
              return (
                <button
                  key={filter.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setStatusFilter(filter.value)}
                  className={`flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition ${
                    isSelected
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      : 'border-transparent bg-slate-50 text-slate-600 hover:border-slate-200 hover:bg-white'
                  }`}
                >
                  {filter.label}
                  <span className={`text-xs tabular-nums ${isSelected ? 'text-emerald-800' : 'text-slate-400'}`}>
                    {filter.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Daftar kehadiran</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {filteredEmployees.length} dari {employees.length} karyawan
            </p>
          </div>
          <span className="text-xs tabular-nums text-slate-500">
            {lastUpdated ? `Hari ini, ${lastUpdated}` : 'Menunggu pembaruan'}
          </span>
        </div>
        {contextLoading || loading ? (
          <p className="p-8 text-center text-sm text-slate-500">Memuat daftar karyawan…</p>
        ) : errorMsg && employees.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Daftar belum dapat ditampilkan.</p>
        ) : filteredEmployees.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            {employees.length === 0
              ? 'Belum ada karyawan aktif di perusahaan ini.'
              : 'Tidak ada karyawan yang cocok. Coba ubah pencarian atau filter.'}
          </p>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 md:hidden">
              {filteredEmployees.map((employee) => {
                const status = getStatus(employee)
                return (
                  <li key={employee.userId} className="space-y-2.5 px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{employee.name}</p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {employee.locationName || 'Lokasi belum ditentukan'}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle(status)}`}>
                        {status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <p className="text-slate-500">Masuk <span className="ml-1 font-medium text-slate-700">{formatTime(employee.checkIn)}</span></p>
                      <p className="text-slate-500">Pulang <span className="ml-1 font-medium text-slate-700">{formatTime(employee.checkOut)}</span></p>
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs font-semibold text-slate-500">
                    <th className="whitespace-nowrap px-5 py-3">Nama karyawan</th>
                    <th className="whitespace-nowrap px-5 py-3">Lokasi</th>
                    <th className="whitespace-nowrap px-5 py-3">Jam masuk</th>
                    <th className="whitespace-nowrap px-5 py-3">Jam pulang</th>
                    <th className="whitespace-nowrap px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.map((employee) => {
                    const status = getStatus(employee)
                    return (
                      <tr key={employee.userId} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-medium text-slate-900">{employee.name}</td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {employee.locationName || 'Belum ditentukan'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">
                          {formatTime(employee.checkIn)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">
                          {formatTime(employee.checkOut)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle(status)}`}>
                            {status}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function SummaryCard({
  label,
  value,
  detail,
  loading,
  tone = 'default',
  selected,
  onClick,
}: {
  label: string
  value: number
  detail: string
  loading: boolean
  tone?: 'default' | 'green' | 'amber' | 'red'
  selected: boolean
  onClick: () => void
}) {
  const color = {
    default: 'text-slate-900',
    green: 'text-[#087443]',
    amber: 'text-amber-600',
    red: 'text-rose-600',
  }[tone]

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      disabled={loading}
      className={`min-h-28 rounded-xl border bg-white p-3 text-left transition hover:border-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-default sm:p-4 ${
        selected ? 'border-emerald-200 ring-1 ring-emerald-100' : 'border-slate-200'
      }`}
    >
      <span className="block text-xs font-medium text-slate-500 sm:text-sm">{label}</span>
      <span className={`mt-1 block text-2xl font-semibold tabular-nums sm:text-3xl ${color}`}>
        {loading ? '—' : value}
      </span>
      <span className="mt-1 block text-xs text-slate-500">{detail}</span>
    </button>
  )
}

function getShare(value: number, total: number) {
  if (!total) return '0%'
  return `${Math.round((value / total) * 100)}%`
}
