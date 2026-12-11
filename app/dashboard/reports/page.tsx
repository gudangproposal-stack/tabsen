'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  ATTENDANCE_SELFIE_BUCKET,
  getLegacyAttendanceSelfiePath,
} from '@/lib/attendance-selfies'

type RawRecord = Record<string, unknown>

interface LocationRow {
  id: string
  name: string
  isActive: boolean
}

interface ReportRow {
  id: string
  userId: string
  employeeName: string
  date: string
  checkIn: string | null
  checkOut: string | null
  locationId: string
  locationName: string
  status: string
  lateMinutes: number
  overtimeMinutes: number | null
  checkInPhotoUrl: string | null
  checkOutPhotoUrl: string | null
  checkInPhotoPath: string
  checkOutPhotoPath: string | null
}

interface MemberInfo {
  userId: string
  name: string
}

const PAGE_SIZE = 1000
const OVERTIME_FIELDS = [
  'overtime_minutes',
  'over_time_minutes',
  'overtime_mins',
  'overtime_duration_minutes',
]

function getLocalDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getDefaultDateRange() {
  const end = new Date()
  const start = new Date(end)
  start.setDate(start.getDate() - 29)
  return {
    from: getLocalDateString(start),
    to: getLocalDateString(end),
  }
}

function getText(record: RawRecord | undefined, keys: string[]): string {
  for (const key of keys) {
    const value = record?.[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function getNumber(record: RawRecord, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
      return Number(value)
    }
  }
  return null
}

function formatDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  return new Date(year, month - 1, day).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatTime(value: string | null): string {
  if (!value) return '-'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  })
}

function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '—'
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return hours > 0 ? `${hours}j ${remainder}m` : `${remainder}m`
}

function getAttendanceStatus(row: ReportRow): string {
  const normalized = row.status.toLowerCase()
  if (normalized === 'alpha') return 'Alpha'
  if (normalized === 'permission' || normalized === 'leave') return 'Izin / Cuti'
  if (normalized === 'late' || row.lateMinutes > 0) return 'Terlambat'
  if (normalized === 'present' || normalized === 'on_time' || normalized === 'ontime') {
    return 'Tepat waktu'
  }
  return row.checkIn ? 'Hadir' : row.status || 'Tidak tersedia'
}

function csvCell(value: string | number): string {
  const text = String(value)
  return `"${text.replaceAll('"', '""')}"`
}

function downloadCsv(rows: ReportRow[], from: string, to: string) {
  const headers = [
    'Tanggal',
    'Nama Karyawan',
    'Lokasi',
    'Check-in',
    'Check-out',
    'Status',
    'Terlambat (menit)',
    'Lembur (menit)',
  ]
  const data = rows.map((row) => [
    row.date,
    row.employeeName,
    row.locationName,
    row.checkIn ? formatTime(row.checkIn) : '',
    row.checkOut ? formatTime(row.checkOut) : '',
    getAttendanceStatus(row),
    row.lateMinutes,
    row.overtimeMinutes ?? '',
  ])
  const csv = [headers, ...data].map((line) => line.map(csvCell).join(',')).join('\r\n')
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `laporan-absensi-${from}-${to}.csv`
  anchor.click()
  URL.revokeObjectURL(url)
}

export default function ReportsPage() {
  const supabase = useMemo(() => createClient(), [])
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [companyName, setCompanyName] = useState('')
  const [locations, setLocations] = useState<LocationRow[]>([])
  const [members, setMembers] = useState<MemberInfo[]>([])
  const [rows, setRows] = useState<ReportRow[]>([])
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [locationFilter, setLocationFilter] = useState('all')
  const [contextLoading, setContextLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [contextError, setContextError] = useState('')
  const [profileWarning, setProfileWarning] = useState('')
  const [overtimeAvailable, setOvertimeAvailable] = useState(false)

  useEffect(() => {
    const defaultRange = getDefaultDateRange()
    // Keep the current date out of the prerendered shell.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDateFrom(defaultRange.from)
    setDateTo(defaultRange.to)
  }, [])

  useEffect(() => {
    let isMounted = true

    async function loadCompanyContext() {
      setContextLoading(true)
      setContextError('')
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser()
        if (userError) throw new Error(userError.message)
        if (!user) throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')

        const { data: membership, error: memberError } = await supabase
          .from('company_members')
          .select('company_id, companies(name)')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle()
        if (memberError) throw new Error(`Gagal memuat perusahaan aktif: ${memberError.message}`)
        if (!membership?.company_id) {
          throw new Error('Akun Anda belum terhubung ke perusahaan aktif.')
        }

        const company = Array.isArray(membership.companies)
          ? membership.companies[0]
          : membership.companies
        const activeCompanyId = String(membership.company_id)

        const [locationResult, membersResult] = await Promise.all([
          supabase
            .from('locations')
            .select('id, branch_name, is_active')
            .eq('company_id', activeCompanyId)
            .order('created_at', { ascending: true }),
          supabase
            .from('company_members')
            .select('user_id')
            .eq('company_id', activeCompanyId),
        ])

        if (locationResult.error) {
          throw new Error(`Gagal memuat daftar lokasi: ${locationResult.error.message}`)
        }
        if (membersResult.error) {
          throw new Error(`Gagal memuat daftar anggota: ${membersResult.error.message}`)
        }

        if (isMounted) {
          setCompanyId(activeCompanyId)
          setCompanyName(company?.name ?? '')
          setLocations(
            (locationResult.data ?? []).map((location) => ({
              id: String(location.id),
              name: String(location.branch_name || 'Lokasi tanpa nama'),
              isActive: location.is_active !== false,
            }))
          )
          setMembers(
            (membersResult.data ?? [])
              .map((member) => ({ userId: String(member.user_id ?? ''), name: '' }))
              .filter((member) => member.userId)
          )
        }
      } catch (error: unknown) {
        if (isMounted) {
          setLoading(false)
          setContextError(
            error instanceof Error ? error.message : 'Gagal memuat perusahaan aktif.'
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

  useEffect(() => {
    if (!companyId) return
    let isMounted = true

    async function loadReport() {
      setLoading(true)
      setErrorMsg('')
      setProfileWarning('')
      setRows([])
      setOvertimeAvailable(false)

      try {
        if (!dateFrom || !dateTo || dateFrom > dateTo) {
          throw new Error('Rentang tanggal tidak valid. Tanggal awal harus sebelum tanggal akhir.')
        }

        const allAttendanceRows: RawRecord[] = []
        for (let offset = 0; ; offset += PAGE_SIZE) {
          let query = supabase
            .from('attendances')
            .select('*')
            .eq('company_id', companyId)
            .gte('date', dateFrom)
            .lte('date', dateTo)
            .order('date', { ascending: false })
            .order('check_in', { ascending: false })
            .range(offset, offset + PAGE_SIZE - 1)

          if (locationFilter !== 'all') {
            query = query.eq('location_id', locationFilter)
          }

          const { data, error } = await query
          if (error) throw new Error(`Gagal memuat data absensi: ${error.message}`)
          const page = (data ?? []) as RawRecord[]
          allAttendanceRows.push(...page)
          if (page.length < PAGE_SIZE) break
        }

        const attendanceUserIds = allAttendanceRows
          .map((row) => getText(row, ['user_id']))
          .filter(Boolean)
        const userIds = [
          ...new Set([...attendanceUserIds, ...members.map((member) => member.userId)]),
        ]
        const hasOvertimeColumn = allAttendanceRows.some((row) =>
          OVERTIME_FIELDS.some((field) => Object.hasOwn(row, field))
        )
        const profilesByUserId = new Map<string, RawRecord>()
        let profileLoadWarning = ''

        if (userIds.length > 0) {
          const byId = await supabase.from('profiles').select('*').in('id', userIds)
          if (!byId.error) {
            for (const profile of (byId.data ?? []) as RawRecord[]) {
              const profileId = getText(profile, ['id'])
              const profileUserId = getText(profile, ['user_id'])
              if (profileId) profilesByUserId.set(profileId, profile)
              if (profileUserId) profilesByUserId.set(profileUserId, profile)
            }
          }

          if (byId.error || userIds.some((id) => !profilesByUserId.has(id))) {
            const byUserId = await supabase.from('profiles').select('*').in('user_id', userIds)
            if (!byUserId.error) {
              for (const profile of (byUserId.data ?? []) as RawRecord[]) {
                const profileId = getText(profile, ['id'])
                const profileUserId = getText(profile, ['user_id'])
                if (profileId) profilesByUserId.set(profileId, profile)
                if (profileUserId) profilesByUserId.set(profileUserId, profile)
              }
            } else {
              profileLoadWarning = `Nama profil tidak dapat dimuat; beberapa baris akan menampilkan user ID. ${byUserId.error.message}`
            }
          }
        }

        const profileNameById = new Map<string, string>()
        for (const [userId, profile] of profilesByUserId) {
          const name = getText(profile, ['full_name', 'name', 'display_name'])
          if (name) profileNameById.set(userId, name)
        }
        const memberNamesById = new Map(
          members.map((member) => [member.userId, profileNameById.get(member.userId) ?? ''])
        )
        const locationsById = new Map(locations.map((location) => [location.id, location.name]))
        const mappedRows: ReportRow[] = allAttendanceRows.map((attendance) => {
          const userId = getText(attendance, ['user_id'])
          const profile = profilesByUserId.get(userId)
          const locationId = getText(attendance, ['location_id'])
          const overtime = getNumber(attendance, OVERTIME_FIELDS)
          const attendanceId = getText(attendance, ['id'])
          const attendanceDate = getText(attendance, ['date'])
          const attendanceCompanyId = getText(attendance, ['company_id'])
          const checkInPhotoPath = getText(attendance, ['check_in_photo_url']) || getLegacyAttendanceSelfiePath(
            attendanceCompanyId,
            userId,
            attendanceDate
          )

          return {
            id: attendanceId || `${userId}-${attendanceDate}-${getText(attendance, ['check_in'])}`,
            userId,
            employeeName:
              getText(profile, ['full_name', 'name', 'display_name']) ||
              memberNamesById.get(userId) ||
              getText(attendance, ['full_name', 'employee_name', 'name']) ||
              (userId ? `Karyawan ${userId.slice(0, 8)}` : 'Anggota tidak tersedia'),
            date: attendanceDate,
            checkIn: getText(attendance, ['check_in']) || null,
            checkOut: getText(attendance, ['check_out']) || null,
            locationId,
            locationName:
              locationsById.get(locationId) ||
              (locationId ? `Lokasi ${locationId}` : 'Lokasi tidak tersedia'),
            status: getText(attendance, ['status']),
            lateMinutes: Math.max(0, getNumber(attendance, ['late_minutes']) ?? 0),
            overtimeMinutes: overtime === null ? null : Math.max(0, overtime),
            checkInPhotoUrl: null,
            checkOutPhotoUrl: null,
            checkInPhotoPath,
            checkOutPhotoPath: getText(attendance, ['check_out_photo_url']) || null,
          }
        })

        const photoReferences = mappedRows.flatMap((row) => [
          { rowId: row.id, type: 'checkIn' as const, path: row.checkInPhotoPath },
          ...(row.checkOutPhotoPath
            ? [{ rowId: row.id, type: 'checkOut' as const, path: row.checkOutPhotoPath }]
            : []),
        ])
        if (photoReferences.length > 0) {
          const { data: signedUrls, error: signedUrlError } = await supabase.storage
            .from(ATTENDANCE_SELFIE_BUCKET)
            .createSignedUrls(photoReferences.map((photo) => photo.path), 3600)
          if (!signedUrlError) {
            photoReferences.forEach((photo, index) => {
              const signedUrl = signedUrls?.[index]?.signedUrl
              const row = mappedRows.find((candidate) => candidate.id === photo.rowId)
              if (!row || !signedUrl) return
              if (photo.type === 'checkIn') row.checkInPhotoUrl = signedUrl
              else row.checkOutPhotoUrl = signedUrl
            })
          }
        }

        if (isMounted) {
          setRows(mappedRows)
          setOvertimeAvailable(hasOvertimeColumn)
          setProfileWarning(profileLoadWarning)
        }
      } catch (error: unknown) {
        if (isMounted) {
          setErrorMsg(
            error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat laporan.'
          )
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    void loadReport()
    return () => {
      isMounted = false
    }
  }, [companyId, dateFrom, dateTo, locationFilter, locations, members, supabase])

  const totalLateMinutes = rows.reduce((total, row) => total + row.lateMinutes, 0)
  const rowsWithOvertime = rows.filter((row) => row.overtimeMinutes !== null)
  const totalOvertimeMinutes = rowsWithOvertime.reduce(
    (total, row) => total + (row.overtimeMinutes ?? 0),
    0
  )
  const presentOnTimeCount = rows.filter((row) => {
    const status = row.status.toLowerCase()
    return (
      !['alpha', 'permission', 'leave'].includes(status) &&
      status !== 'late' &&
      row.lateMinutes === 0
    )
  }).length
  const activeLocations = locations.filter((location) => location.isActive)

  const handleExport = () => {
    downloadCsv(rows, dateFrom, dateTo)
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Laporan Absensi</h1>
          <p className="mt-1 text-sm text-slate-500">
            {companyName ? `Rekap kehadiran ${companyName}` : 'Rekap kehadiran perusahaan aktif'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={loading || rows.length === 0}
          className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Unduh CSV ({rows.length})
        </button>
      </header>

      {(contextError || errorMsg) && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {contextError || errorMsg}
        </p>
      )}
      {profileWarning && !contextError && !errorMsg && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {profileWarning}
        </p>
      )}

      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3">
        <div>
          <label htmlFor="report-from" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Dari tanggal
          </label>
          <input
            id="report-from"
            type="date"
            value={dateFrom}
            max={dateTo}
            onChange={(event) => setDateFrom(event.target.value)}
            disabled={contextLoading}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
          />
        </div>
        <div>
          <label htmlFor="report-to" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Sampai tanggal
          </label>
          <input
            id="report-to"
            type="date"
            value={dateTo}
            min={dateFrom}
            onChange={(event) => setDateTo(event.target.value)}
            disabled={contextLoading}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
          />
        </div>
        <div>
          <label htmlFor="report-location" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Lokasi
          </label>
          <select
            id="report-location"
            value={locationFilter}
            onChange={(event) => setLocationFilter(event.target.value)}
            disabled={contextLoading}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">Semua lokasi</option>
            {activeLocations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
            {locations
              .filter((location) => !location.isActive)
              .map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name} (nonaktif)
                </option>
              ))}
          </select>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Total Log Absensi" value={`${rows.length}`} loading={loading || contextLoading} />
        <SummaryCard label="Tepat Waktu / Hadir" value={`${presentOnTimeCount}`} loading={loading || contextLoading} tone="green" />
        <SummaryCard label="Total Keterlambatan" value={formatMinutes(totalLateMinutes)} loading={loading || contextLoading} tone="amber" />
        <SummaryCard
          label="Total Lembur"
          value={overtimeAvailable ? formatMinutes(totalOvertimeMinutes) : 'Tidak tersedia'}
          loading={loading || contextLoading}
          tone="blue"
        />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-bold text-slate-900">Rekap Detail</h2>
          <span className="text-xs text-slate-500">
            {dateFrom && dateTo ? `${formatDate(dateFrom)} – ${formatDate(dateTo)}` : ''}
          </span>
        </div>
        {loading || contextLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">Memuat laporan absensi...</p>
        ) : contextError || errorMsg ? (
          <p className="p-8 text-center text-sm text-slate-500">Laporan belum dapat ditampilkan.</p>
        ) : rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            Tidak ada data absensi untuk filter tanggal dan lokasi yang dipilih.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <th className="whitespace-nowrap px-4 py-3">Tanggal</th>
                  <th className="whitespace-nowrap px-4 py-3">Karyawan</th>
                  <th className="whitespace-nowrap px-4 py-3">Lokasi</th>
                  <th className="whitespace-nowrap px-4 py-3">Check-in</th>
                  <th className="whitespace-nowrap px-4 py-3">Check-out</th>
                  <th className="whitespace-nowrap px-4 py-3">Selfie</th>
                  <th className="whitespace-nowrap px-4 py-3">Status</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Terlambat</th>
                  {overtimeAvailable && (
                    <th className="whitespace-nowrap px-4 py-3 text-right">Lembur</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(row.date)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{row.employeeName}</td>
                    <td className="px-4 py-3 text-slate-600">{row.locationName}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTime(row.checkIn)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTime(row.checkOut)}</td>
                    <td className="px-4 py-3">
                      <div className="flex min-w-24 flex-col items-start gap-1">
                        {row.checkInPhotoUrl && <a href={row.checkInPhotoUrl} target="_blank" rel="noreferrer" className="whitespace-nowrap font-medium text-emerald-700 hover:underline">Selfie masuk</a>}
                        {row.checkOutPhotoUrl && <a href={row.checkOutPhotoUrl} target="_blank" rel="noreferrer" className="whitespace-nowrap font-medium text-emerald-700 hover:underline">Selfie pulang</a>}
                        {!row.checkInPhotoUrl && !row.checkOutPhotoUrl && <span className="text-slate-400">—</span>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {getAttendanceStatus(row)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {row.lateMinutes} mnt
                    </td>
                    {overtimeAvailable && (
                      <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                        {row.overtimeMinutes === null ? '—' : `${row.overtimeMinutes} mnt`}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function SummaryCard({
  label,
  value,
  loading,
  tone = 'default',
}: {
  label: string
  value: string
  loading: boolean
  tone?: 'default' | 'green' | 'amber' | 'blue'
}) {
  const valueColor = {
    default: 'text-slate-900',
    green: 'text-emerald-600',
    amber: 'text-amber-600',
    blue: 'text-blue-600',
  }[tone]

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-400">{label}</span>
      <div className={`text-2xl font-extrabold ${valueColor}`}>
        {loading ? 'Memuat...' : value}
      </div>
    </div>
  )
}
