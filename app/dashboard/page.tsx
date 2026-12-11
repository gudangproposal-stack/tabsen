'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

type RawRecord = Record<string, unknown>

interface TeamMember {
  userId: string
  name: string
  locationName: string
  checkIn: string | null
  checkOut: string | null
  lateMinutes: number
}

type AttendanceStatus = 'Belum Masuk' | 'Sudah Pulang' | 'Telat' | 'Sudah Masuk'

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

function getNumber(record: RawRecord | undefined, key: string): number {
  const value = record?.[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return 0
}

function formatTime(value: string | null): string {
  if (!value) return 'Belum tercatat'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  })
}

function getStatus(member: TeamMember): AttendanceStatus {
  if (!member.checkIn) return 'Belum Masuk'
  if (member.checkOut) return 'Sudah Pulang'
  if (member.lateMinutes > 0) return 'Telat'
  return 'Sudah Masuk'
}

function statusStyle(status: ReturnType<typeof getStatus>): string {
  switch (status) {
    case 'Belum Masuk':
      return 'bg-slate-100 text-slate-700'
    case 'Sudah Masuk':
      return 'bg-[#DDF8E9] text-[#075C32]'
    case 'Telat':
      return 'bg-amber-100 text-amber-800'
    case 'Sudah Pulang':
      return 'bg-blue-100 text-blue-800'
  }
}

export default function AdminDashboardPage() {
  const supabase = useMemo(() => createClient(), [])
  const [companyName, setCompanyName] = useState('')
  const [team, setTeam] = useState<TeamMember[]>([])
  const [displayDate, setDisplayDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadDashboard() {
      const currentDate = new Date()
      const today = getLocalDateString(currentDate)
      setLoading(true)
      setErrorMsg('')
      setDisplayDate(
        currentDate.toLocaleDateString('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Asia/Jakarta',
        })
      )
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser()
        if (userError) throw new Error(userError.message)
        if (!user) throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')

        const { data: activeMembership, error: membershipError } = await supabase
          .from('company_members')
          .select('company_id, companies(name)')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle()

        if (membershipError) {
          throw new Error(`Gagal memuat perusahaan aktif: ${membershipError.message}`)
        }
        if (!activeMembership?.company_id) {
          throw new Error('Akun Anda belum terhubung ke perusahaan aktif.')
        }

        const company = Array.isArray(activeMembership.companies)
          ? activeMembership.companies[0]
          : activeMembership.companies
        const companyId = String(activeMembership.company_id)
        const [membersResult, attendanceResult, locationsResult] = await Promise.all([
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
          supabase
            .from('locations')
            .select('id, branch_name')
            .eq('company_id', companyId)
            .or('is_active.is.null,is_active.eq.true')
            .order('created_at', { ascending: true }),
        ])

        if (membersResult.error) {
          throw new Error(`Gagal memuat daftar karyawan: ${membersResult.error.message}`)
        }
        if (attendanceResult.error) {
          throw new Error(`Gagal memuat absensi hari ini: ${attendanceResult.error.message}`)
        }
        if (locationsResult.error) {
          throw new Error(`Gagal memuat daftar lokasi: ${locationsResult.error.message}`)
        }

        const members = (membersResult.data ?? []) as RawRecord[]
        const attendances = (attendanceResult.data ?? []) as RawRecord[]
        const memberIds = [
          ...new Set(
            [
              ...members.map((member) => getText(member, ['user_id'])),
              ...attendances.map((attendance) => getText(attendance, ['user_id'])),
            ].filter(Boolean)
          ),
        ]
        const profilesByUserId = new Map<string, RawRecord>()

        if (memberIds.length > 0) {
          const byId = await supabase.from('profiles').select('*').in('id', memberIds)
          if (!byId.error) {
            for (const profile of (byId.data ?? []) as RawRecord[]) {
              const profileId = getText(profile, ['id'])
              const profileUserId = getText(profile, ['user_id'])
              if (profileId) profilesByUserId.set(profileId, profile)
              if (profileUserId) profilesByUserId.set(profileUserId, profile)
            }
          }

          if (byId.error || memberIds.some((memberId) => !profilesByUserId.has(memberId))) {
            const byUserId = await supabase.from('profiles').select('*').in('user_id', memberIds)
            if (!byUserId.error) {
              for (const profile of (byUserId.data ?? []) as RawRecord[]) {
                const profileId = getText(profile, ['id'])
                const profileUserId = getText(profile, ['user_id'])
                if (profileId) profilesByUserId.set(profileId, profile)
                if (profileUserId) profilesByUserId.set(profileUserId, profile)
              }
            } else if (byId.error) {
              throw new Error(`Gagal memuat profil karyawan: ${byUserId.error.message}`)
            }
          }
        }

        const locationOptions = (locationsResult.data ?? []).map((location) => ({
          id: String(location.id),
          name: String(location.branch_name || 'Lokasi tanpa nama'),
        }))
        const locationNames = new Map(locationOptions.map((location) => [location.id, location.name]))
        const attendanceByUser = new Map<string, RawRecord>()
        for (const attendance of attendances) {
          const userId = getText(attendance, ['user_id'])
          if (userId && !attendanceByUser.has(userId)) attendanceByUser.set(userId, attendance)
        }

        const teamRows = members.flatMap((member): TeamMember[] => {
          const userId = getText(member, ['user_id'])
          if (!userId) return []
          const profile = profilesByUserId.get(userId)
          const attendance = attendanceByUser.get(userId)
          const locationId =
            getText(attendance, ['location_id']) ||
            getText(profile, ['location_id']) ||
            getText(member, ['location_id', 'assigned_location_id'])

          return [
            {
              userId,
              name:
                getText(profile, ['full_name', 'name', 'display_name']) ||
                getText(member, ['full_name', 'name', 'display_name']) ||
                'Nama karyawan belum tersedia',
              locationName: locationNames.get(locationId) ?? 'Lokasi belum ditentukan',
              checkIn: getText(attendance, ['check_in']) || null,
              checkOut: getText(attendance, ['check_out']) || null,
              lateMinutes: Math.max(0, getNumber(attendance, 'late_minutes')),
            },
          ]
        })

        if (isMounted) {
          setCompanyName(company?.name ?? '')
          setTeam(teamRows)
        }
      } catch (error: unknown) {
        if (isMounted) {
          setErrorMsg(
            error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat ringkasan.'
          )
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    void loadDashboard()
    return () => {
      isMounted = false
    }
  }, [supabase])

  const checkedInCount = team.filter((member) => getStatus(member) === 'Sudah Masuk').length
  const lateCount = team.filter((member) => getStatus(member) === 'Telat').length
  const absentCount = team.filter((member) => getStatus(member) === 'Belum Masuk').length
  const checkedOutCount = team.filter((member) => getStatus(member) === 'Sudah Pulang').length
  const presentCount = checkedInCount + lateCount + checkedOutCount
  const attendancePercent =
    team.length > 0 ? Math.round((presentCount / team.length) * 100) : 0

  return (
    <div className="space-y-6">
      {errorMsg && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {errorMsg}
        </p>
      )}

      <section className="relative overflow-hidden rounded-3xl border border-[#B8EBCB] bg-[#EAF9EF] p-6 shadow-sm sm:p-8">
        <div className="relative grid gap-8 lg:grid-cols-[1.3fr_0.7fr] lg:items-center">
          <div>
            <p className="text-sm font-semibold text-[#087443]">{displayDate || 'Ringkasan hari ini'}</p>
            <h2 className="mt-3 text-2xl font-extrabold text-[#063B24] sm:text-3xl">
              Selamat datang{companyName ? ` di ${companyName}` : ''}!
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#315D43] sm:text-base">
              {loading
                ? 'Kami sedang memuat kabar kehadiran tim Anda.'
                : `${presentCount} dari ${team.length} karyawan sudah hadir hari ini. ${absentCount} orang belum masuk.`}
            </p>
            <Link
              href="/dashboard/realtime"
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#3DDC84] px-5 py-3 text-sm font-bold text-[#063B24] transition hover:bg-[#2BC979]"
            >
              Pantauan Hari Ini
            </Link>
          </div>
          <div className="rounded-2xl border border-[#CBEBD5] bg-white p-5 sm:p-6">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#315D43]">Kehadiran tim</p>
                <p className="mt-2 text-4xl font-extrabold text-[#063B24]">{loading ? '—' : `${attendancePercent}%`}</p>
              </div>
              <p className="pb-1 text-right text-xs text-[#526B5B]">
                {loading ? 'Memuat data...' : `${presentCount} dari ${team.length} karyawan`}
              </p>
            </div>
            <div
              className="mt-5 h-3 overflow-hidden rounded-full bg-[#D9E7DD]"
              role="progressbar"
              aria-label="Persentase kehadiran tim"
              aria-valuenow={loading ? 0 : attendancePercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-[#3DDC84] transition-all duration-500"
                style={{ width: `${loading ? 0 : attendancePercent}%` }}
              />
            </div>
            <p className="mt-3 text-xs text-[#526B5B]">
              {loading ? 'Menghitung kehadiran...' : `${absentCount} karyawan belum masuk`}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Sudah Masuk" value={checkedInCount} total={team.length} loading={loading} detail="Tepat waktu" />
        <SummaryCard label="Telat" value={lateCount} total={team.length} loading={loading} detail="Check-in terlambat" tone="amber" />
        <SummaryCard label="Belum Masuk" value={absentCount} total={team.length} loading={loading} detail="Belum check-in" tone="red" />
        <SummaryCard label="Sudah Pulang" value={checkedOutCount} total={team.length} loading={loading} detail="Check-out tercatat" tone="dark" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-1 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h3 className="text-lg font-bold text-[#0A3D24]">Kehadiran Karyawan</h3>
              <p className="mt-1 text-sm text-slate-500">Status seluruh anggota aktif hari ini</p>
            </div>
            <Link
              href="/dashboard/realtime"
              className="text-sm font-bold text-[#087443] hover:text-[#064E3B]"
            >
              Pantau semua
            </Link>
          </div>
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">Memuat data kehadiran...</p>
          ) : errorMsg ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Data belum dapat ditampilkan. Silakan coba lagi.
            </p>
          ) : team.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Belum ada karyawan aktif untuk ditampilkan.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {team.map((member) => {
                const status = getStatus(member)
                return (
                  <div
                    key={member.userId}
                    className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E4F9ED] font-bold text-[#075C32]">
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{member.name}</p>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {member.locationName} · Masuk {formatTime(member.checkIn)}
                        </p>
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${statusStyle(status)}`}>
                      {status}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="text-lg font-bold text-[#0A3D24]">Pintasan</h3>
          <nav aria-label="Pintasan ringkasan" className="mt-4 grid gap-2">
            <QuickLink href="/dashboard/realtime" label="Pantauan Hari Ini" />
            <QuickLink href="/dashboard/history" label="Riwayat Absen" />
            <QuickLink href="/dashboard/employees" label="Kelola Karyawan" />
          </nav>
        </aside>
      </section>
    </div>
  )
}

function SummaryCard({
  label,
  value,
  total,
  loading,
  detail,
  tone = 'default',
}: {
  label: string
  value: number
  total: number
  loading: boolean
  detail: string
  tone?: 'default' | 'amber' | 'red' | 'dark'
}) {
  const accents = {
    default: 'bg-[#0A3D24]',
    dark: 'bg-[#0A3D24]',
    amber: 'bg-amber-400',
    red: 'bg-rose-500',
  }
  const colors = {
    default: 'text-[#0A3D24]',
    dark: 'text-[#0A3D24]',
    amber: 'text-amber-700',
    red: 'text-rose-700',
  }
  const percentage = total > 0 ? Math.round((value / total) * 100) : 0

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <span className={`absolute inset-y-0 left-0 w-1.5 ${accents[tone]}`} />
      <div className="pl-2">
        <p className="text-sm font-semibold text-slate-600">{label}</p>
        <p className={`mt-3 text-3xl font-extrabold ${colors[tone]}`}>
          {loading ? '—' : value}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <div
            className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-label={`Persentase ${label.toLowerCase()}`}
            aria-valuenow={loading ? 0 : percentage}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className={`h-full rounded-full ${accents[tone]}`} style={{ width: `${loading ? 0 : percentage}%` }} />
          </div>
          <span className="min-w-9 text-right text-xs font-bold text-slate-600">
            {loading ? '—' : `${percentage}%`}
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-500">{detail}</p>
      </div>
    </div>
  )
}

function QuickLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-12 items-center justify-between rounded-xl bg-[#F2FAF4] px-4 py-3 text-sm font-bold text-[#075C32] transition hover:bg-[#DDF8E9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087443]"
    >
      {label}
      <span aria-hidden="true">→</span>
    </Link>
  )
}
