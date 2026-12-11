'use client'

import { useState, useEffect, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  ATTENDANCE_SELFIE_BUCKET,
  getLegacyAttendanceSelfiePath,
} from '@/lib/attendance-selfies'

interface AttendanceRow {
  id: string
  company_id: string
  user_id: string
  date: string
  check_in: string | null
  check_out: string | null
  check_in_lat: number | null
  check_in_lng: number | null
  status: string | null
  late_minutes: number | null
  check_in_photo_url: string | null
  check_out_photo_url: string | null
}

interface SelfieLink {
  checkIn: string | null
  checkOut: string | null
}

function formatDateId(dateStr: string) {
  const parts = dateStr.split('-')
  if (parts.length === 3) {
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
    return dt.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  }
  return dateStr
}

function formatTimeWib(isoStr: string | null) {
  if (!isoStr) return '-'
  const dt = new Date(isoStr)
  if (Number.isNaN(dt.getTime())) return '-'
  return `${dt.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  })} WIB`
}

function getStatusBadge(status: string | null, lateMinutes: number | null) {
  const normalized = (status || '').toLowerCase()
  if (normalized === 'late' || (lateMinutes ?? 0) > 0) {
    return {
      label: lateMinutes ? `Hadir (Terlambat ${lateMinutes}m)` : 'Hadir (Terlambat)',
      className: 'bg-amber-100 text-amber-800',
    }
  }
  if (normalized === 'permission' || normalized === 'leave') {
    return {
      label: 'Izin / Cuti',
      className: 'bg-blue-100 text-blue-800',
    }
  }
  if (normalized === 'alpha') {
    return {
      label: 'Alpha',
      className: 'bg-rose-100 text-rose-800',
    }
  }
  return {
    label: 'Hadir',
    className: 'bg-emerald-100 text-emerald-700',
  }
}

export default function HistoryPage() {
  const supabase = useMemo(() => createClient(), [])
  const [rows, setRows] = useState<AttendanceRow[]>([])
  const [selfieUrls, setSelfieUrls] = useState<Record<string, SelfieLink>>({})
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadHistory() {
      setLoading(true)
      setErrorMsg('')

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser()

        if (userError || !user) {
          if (isMounted) setErrorMsg('Sesi login tidak ditemukan. Silakan login ulang.')
          return
        }

        const { data, error } = await supabase
          .from('attendances')
          .select('id, company_id, user_id, date, check_in, check_out, check_in_lat, check_in_lng, status, late_minutes, check_in_photo_url, check_out_photo_url')
          .eq('user_id', user.id)
          .order('date', { ascending: false })
          .order('check_in', { ascending: false })
          .limit(60)

        if (error) {
          if (isMounted) setErrorMsg(error.message)
          return
        }

        if (isMounted) {
          const attendanceRows = data ?? []
          setRows(attendanceRows)

          if (attendanceRows.length > 0) {
            const photoReferences = attendanceRows.flatMap((row) => {
              const checkInPath = row.check_in_photo_url || getLegacyAttendanceSelfiePath(
                row.company_id,
                row.user_id,
                row.date
              )
              return [
                { attendanceId: row.id, type: 'checkIn' as const, path: checkInPath },
                ...(row.check_out_photo_url
                  ? [{ attendanceId: row.id, type: 'checkOut' as const, path: row.check_out_photo_url }]
                  : []),
              ]
            })
            const { data: signedUrls, error: signedUrlError } = await supabase.storage
              .from(ATTENDANCE_SELFIE_BUCKET)
              .createSignedUrls(photoReferences.map((photo) => photo.path), 3600)

            if (!signedUrlError && isMounted) {
              const nextSelfieUrls: Record<string, SelfieLink> = {}
              photoReferences.forEach((photo, index) => {
                const signedUrl = signedUrls?.[index]?.signedUrl
                if (!signedUrl) return
                nextSelfieUrls[photo.attendanceId] ??= { checkIn: null, checkOut: null }
                nextSelfieUrls[photo.attendanceId][photo.type] = signedUrl
              })
              setSelfieUrls(nextSelfieUrls)
            }
          }
        }
      } catch (err: unknown) {
        if (isMounted) {
          const message = err instanceof Error ? err.message : 'Gagal memuat riwayat kehadiran.'
          setErrorMsg(message)
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    loadHistory()

    return () => {
      isMounted = false
    }
  }, [supabase])

  return (
    <div className="max-w-3xl mx-auto px-4 py-2 space-y-6">
      <div className="flex justify-between items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Riwayat Kehadiran</h1>
          <p className="text-sm text-gray-500">Dokumentasi catatan absensi Anda dari database</p>
        </div>
        <div className="text-sm bg-emerald-50 text-emerald-700 font-semibold px-3 py-1.5 rounded-lg border border-emerald-100 shrink-0">
          Total: {loading ? '...' : `${rows.length} Catatan`}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl">
          {errorMsg}
        </div>
      )}

      {/* Tabel Riwayat */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                <th className="py-3 px-4">Tanggal & Waktu</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Koordinat Check-In</th>
                <th className="py-3 px-4">Bukti Selfie</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-8 px-4 text-center text-gray-500">
                    Memuat riwayat kehadiran...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 px-4 text-center text-gray-500">
                    Belum ada catatan kehadiran tersimpan.
                  </td>
                </tr>
              ) : (
                rows.map((item) => {
                  const badge = getStatusBadge(item.status, item.late_minutes)
                  const hasCoords =
                    typeof item.check_in_lat === 'number' && typeof item.check_in_lng === 'number'

                  return (
                    <tr key={item.id} className="hover:bg-gray-50/50 transition">
                      <td className="py-4 px-4">
                        <div className="font-semibold text-gray-900">{formatDateId(item.date)}</div>
                        <div className="text-xs text-gray-500">
                          Masuk: {formatTimeWib(item.check_in)}
                          {item.check_out ? ` • Pulang: ${formatTimeWib(item.check_out)}` : ''}
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-xs font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-gray-600">
                        {hasCoords ? (
                          <div className="font-medium text-gray-800">
                            {item.check_in_lat!.toFixed(4)}, {item.check_in_lng!.toFixed(4)}
                          </div>
                        ) : (
                          <div className="text-gray-400">Koordinat tidak tercatat</div>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex flex-col items-start gap-1">
                          {selfieUrls[item.id]?.checkIn && (
                            <a href={selfieUrls[item.id].checkIn!} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:text-emerald-900 hover:underline">
                              Selfie masuk
                            </a>
                          )}
                          {selfieUrls[item.id]?.checkOut && (
                            <a href={selfieUrls[item.id].checkOut!} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:text-emerald-900 hover:underline">
                              Selfie pulang
                            </a>
                          )}
                          {!selfieUrls[item.id]?.checkIn && !selfieUrls[item.id]?.checkOut && <span className="text-gray-400">—</span>}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}