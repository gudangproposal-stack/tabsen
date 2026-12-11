'use client'

import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { findMatchingLocation, type AllowedLocation } from '@/lib/geofence'
import { markPwaInstallPromptReady } from '@/lib/pwa'
import { ATTENDANCE_SELFIE_BUCKET, getAttendanceSelfiePath } from '@/lib/attendance-selfies'

interface CheckInFormProps {
  allowedLocations?: AllowedLocation[]
}

interface AttendanceRecord {
  id: string
  date: string
  check_in: string | null
  check_out: string | null
  check_in_photo_url: string | null
  check_out_photo_url: string | null
  late_minutes: number | null
  scheduled_start_time?: string | null
  scheduled_end_time?: string | null
  shift_timezone?: string | null
  notes: string | null
}

interface AttendanceContext {
  userId: string
  companyId: string
}

const DEFAULT_LOCATIONS: AllowedLocation[] = [
  {
    id: 'default-office',
    name: 'Kantor',
    latitude: -7.9666,
    longitude: 112.6326,
    radiusMeters: 100,
    isMain: true,
  },
]

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function getLocalDateString(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: 'year' | 'month' | 'day') =>
    parts.find((value) => value.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function formatAttendanceTime(value: string | null): string {
  if (!value) return '—'
  const timestamp = Date.parse(value)
  if (Number.isNaN(timestamp)) return value
  return `${new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(timestamp)} WIB`
}

function displayShiftTime(value: string | null): string {
  return value ? value.slice(0, 5) : '—'
}

export default function CheckInForm({ allowedLocations }: CheckInFormProps) {
  const supabase = useMemo(() => createClient(), [])
  const videoRef = useRef<HTMLVideoElement>(null)
  const [streamObj, setStreamObj] = useState<MediaStream | null>(null)
  const [isCameraActive, setIsCameraActive] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [locationStatus, setLocationStatus] = useState('Mengambil titik koordinat GPS...')
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null)
  const [matchedLocationId, setMatchedLocationId] = useState<string | null>(null)
  const [isWithinRadius, setIsWithinRadius] = useState(false)
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null)
  const [notes, setNotes] = useState('')
  const [attendanceStatusReady, setAttendanceStatusReady] = useState(false)
  const [attendanceLoading, setAttendanceLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [loading, setLoading] = useState(false)

  const locations = useMemo(
    () => (allowedLocations && allowedLocations.length > 0 ? allowedLocations : DEFAULT_LOCATIONS),
    [allowedLocations]
  )

  const getAttendanceContext = useCallback(async (): Promise<AttendanceContext> => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')
    }

    const { data: membership, error: memberError } = await supabase
      .from('company_members')
      .select('company_id')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (memberError) {
      throw new Error('Tidak dapat memeriksa perusahaan. Periksa koneksi internet, lalu coba lagi.')
    }
    if (!membership?.company_id) {
      throw new Error('Akun Anda belum terhubung ke perusahaan aktif.')
    }

    return { userId: user.id, companyId: membership.company_id }
  }, [supabase])

  const getTodayAttendance = useCallback(
    async (context: AttendanceContext): Promise<AttendanceRecord | null> => {
      const { data, error } = await supabase
        .from('attendances')
        .select('id, date, check_in, check_out, check_in_photo_url, check_out_photo_url, late_minutes, notes')
        .eq('user_id', context.userId)
        .eq('company_id', context.companyId)
        .eq('date', getLocalDateString(new Date()))
        .order('check_in', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error) {
        throw new Error('Tidak dapat memeriksa status absensi. Periksa koneksi internet, lalu coba lagi.')
      }
      return data
    },
    [supabase]
  )

  const getOpenAttendance = useCallback(
    async (context: AttendanceContext): Promise<AttendanceRecord | null> => {
      const { data, error } = await supabase
        .from('attendances')
        .select('id, date, check_in, check_out, check_in_photo_url, check_out_photo_url, late_minutes, notes')
        .eq('user_id', context.userId)
        .eq('company_id', context.companyId)
        .is('check_out', null)
        .order('date', { ascending: false })
        .order('check_in', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error) {
        throw new Error('Tidak dapat memeriksa status absensi. Periksa koneksi internet, lalu coba lagi.')
      }
      return data
    },
    [supabase]
  )

  const refreshAttendanceStatus = useCallback(
    async (knownAttendance?: AttendanceRecord | null) => {
      setAttendanceLoading(true)
      setErrorMsg('')

      try {
        const context = await getAttendanceContext()
        const openAttendance = await getOpenAttendance(context)
        const visibleAttendance = openAttendance ?? await getTodayAttendance(context)
        const attendanceForDisplay = !visibleAttendance
          ? knownAttendance ?? null
          : knownAttendance?.id === visibleAttendance.id
            ? {
                ...visibleAttendance,
                scheduled_start_time: knownAttendance.scheduled_start_time,
                scheduled_end_time: knownAttendance.scheduled_end_time,
                shift_timezone: knownAttendance.shift_timezone,
              }
            : visibleAttendance
        setAttendance(attendanceForDisplay)
        setAttendanceStatusReady(true)
      } catch (err: unknown) {
        if (knownAttendance !== undefined) {
          setAttendance(knownAttendance)
          setAttendanceStatusReady(true)
        } else {
          setAttendanceStatusReady(false)
        }
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memeriksa status absensi hari ini.'
        )
      } finally {
        setAttendanceLoading(false)
      }
    },
    [getAttendanceContext, getOpenAttendance, getTodayAttendance]
  )

  useEffect(() => {
    // Pemuatan ini memperbarui status dari data Supabase setelah komponen dipasang.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshAttendanceStatus()
  }, [refreshAttendanceStatus])

  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const latitude = position.coords.latitude
          const longitude = position.coords.longitude
          setCoordinates({ latitude, longitude })

          const result = findMatchingLocation({ latitude, longitude }, locations)
          if (result.withinRadius && result.matchedLocation) {
            setLocationStatus(
              `GPS Valid (${latitude.toFixed(4)}, ${longitude.toFixed(4)}) • ${result.matchedLocation.name} (${result.nearestDistanceMeters ?? 0}m)`
            )
            setMatchedLocationId(
              UUID_REGEX.test(result.matchedLocation.id) ? result.matchedLocation.id : null
            )
            setIsWithinRadius(true)
          } else {
            const distText =
              result.nearestDistanceMeters !== null
                ? `${result.nearestDistanceMeters}m dari lokasi terdekat`
                : 'di luar radius'
            setLocationStatus(`Diluar Radius (${distText}).`)
            setMatchedLocationId(null)
            setIsWithinRadius(false)
          }
        },
        () => {
          setLocationStatus('Gagal membaca GPS. Harap izinkan akses lokasi pada browser.')
          setMatchedLocationId(null)
          setIsWithinRadius(false)
        },
        { enableHighAccuracy: true, timeout: 10000 }
      )
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocationStatus('Perangkat tidak mendukung Geolocation GPS.')
    }
  }, [locations])

  useEffect(() => {
    return () => {
      if (streamObj) {
        streamObj.getTracks().forEach((track) => track.stop())
      }
    }
  }, [streamObj])

  // Fungsi Aktifkan Kamera dengan Binding DOM yang Tepat
  const startCamera = async () => {
    try {
      setErrorMsg('')
      setPhoto(null)
      if (streamObj) {
        streamObj.getTracks().forEach((track) => track.stop())
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      })

      setStreamObj(stream)
      setIsCameraActive(true)

      // Pastikan elemen video sudah dirender oleh React sebelum dihubungkan
      setTimeout(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          try {
            await videoRef.current.play()
          } catch (playErr) {
            console.error('Gagal memutar video stream:', playErr)
          }
        }
      }, 100)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Izin ditolak.'
      alert(`Gagal mengakses kamera fisik: ${message}`)
      setIsCameraActive(false)
    }
  }

  const capturePhoto = () => {
    if (videoRef.current) {
      const video = videoRef.current
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth || 640
      canvas.height = video.videoHeight || 480
      const ctx = canvas.getContext('2d')

      if (ctx) {
        ctx.translate(canvas.width, 0)
        ctx.scale(-1, 1)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

        const dataUrl = canvas.toDataURL('image/jpeg', 0.9)
        setPhoto(dataUrl)

        if (streamObj) {
          streamObj.getTracks().forEach((track) => track.stop())
          setStreamObj(null)
        }
        setIsCameraActive(false)
      }
    }
  }

  const handleCheckIn = async () => {
    setErrorMsg('')
    setSuccessMsg('')

    if (!isWithinRadius || !coordinates) {
      alert('Anda berada di luar radius zona kantor yang ditentukan!')
      return
    }
    if (!photo) {
      alert('Verifikasi foto selfie wajib dilakukan dengan kamera riil!')
      return
    }

    setLoading(true)
    try {
      const context = await getAttendanceContext()
      const existingAttendance = await getTodayAttendance(context)
      if (existingAttendance) {
        setAttendance(existingAttendance)
        setAttendanceStatusReady(true)
        setErrorMsg('Absensi masuk hari ini sudah tercatat. Tidak ada baris baru yang dibuat.')
        return
      }
      const now = new Date()
      const localDate = getLocalDateString(now)
      const selfiePath = getAttendanceSelfiePath(
        context.companyId,
        context.userId,
        localDate,
        'in',
        now.getTime()
      )
      try {
        const selfieResponse = await fetch(photo)
        if (!selfieResponse.ok) throw new Error()
        const selfieBlob = await selfieResponse.blob()
        const { error: uploadError } = await supabase.storage
          .from(ATTENDANCE_SELFIE_BUCKET)
          .upload(selfiePath, selfieBlob, {
            cacheControl: '3600',
            contentType: 'image/jpeg',
            upsert: false,
          })

        if (uploadError) throw new Error()
      } catch {
        throw new Error('Foto selfie gagal diunggah. Periksa koneksi internet, lalu coba lagi.')
      }

      const { data: checkInResult, error: insertError } = await supabase.rpc('process_check_in', {
        p_company_id: context.companyId,
        p_location_id: matchedLocationId,
        p_check_in_lat: coordinates.latitude,
        p_check_in_lng: coordinates.longitude,
        p_check_in_photo_url: selfiePath,
        p_notes: notes.trim() || null,
      })

      if (insertError) {
        await supabase.storage.from(ATTENDANCE_SELFIE_BUCKET).remove([selfiePath])
        throw new Error('Absensi masuk belum tersimpan. Periksa koneksi internet, lalu coba lagi.')
      }
      const insertedAttendance = (Array.isArray(checkInResult) ? checkInResult[0] : checkInResult) as
        | AttendanceRecord
        | null
      if (!insertedAttendance?.id) {
        await supabase.storage.from(ATTENDANCE_SELFIE_BUCKET).remove([selfiePath])
        throw new Error('Absensi masuk belum tersimpan. Periksa koneksi internet, lalu coba lagi.')
      }

      setAttendance(insertedAttendance)
      setAttendanceStatusReady(true)
      setPhoto(null)
      setNotes('')
      setSuccessMsg('Absen masuk berhasil dicatat.')
      markPwaInstallPromptReady()
      await refreshAttendanceStatus(insertedAttendance)
    } catch (err: unknown) {
      const safeMessages = [
        'Sesi login tidak ditemukan. Silakan login ulang.',
        'Akun Anda belum terhubung ke perusahaan aktif.',
        'Tidak dapat memeriksa perusahaan. Periksa koneksi internet, lalu coba lagi.',
        'Tidak dapat memeriksa status absensi. Periksa koneksi internet, lalu coba lagi.',
        'Foto selfie gagal diunggah. Periksa koneksi internet, lalu coba lagi.',
        'Absensi masuk belum tersimpan. Periksa koneksi internet, lalu coba lagi.',
      ]
      const message =
        err instanceof Error && safeMessages.includes(err.message)
          ? err.message
          : 'Absensi masuk belum tersimpan. Periksa koneksi internet, lalu coba lagi.'
      setErrorMsg(message)
    } finally {
      setLoading(false)
    }
  }

  const handleCheckOut = async () => {
    setErrorMsg('')
    setSuccessMsg('')
    setLoading(true)

    try {
      const context = await getAttendanceContext()
      const openAttendance = await getOpenAttendance(context)
      if (!openAttendance) {
        setAttendance(null)
        setAttendanceStatusReady(true)
        throw new Error('Sesi absensi aktif tidak ditemukan. Silakan muat ulang halaman.')
      }
      if (!photo) throw new Error('Ambil foto selfie sebelum mencatat absen pulang.')

      const checkedOutDate = new Date()
      const checkedOutAt = checkedOutDate.toISOString()
      const checkoutPhotoPath = getAttendanceSelfiePath(
        context.companyId,
        context.userId,
        openAttendance.date || getLocalDateString(checkedOutDate),
        'out',
        checkedOutDate.getTime()
      )
      try {
        const selfieResponse = await fetch(photo)
        if (!selfieResponse.ok) throw new Error()
        const selfieBlob = await selfieResponse.blob()
        const { error: uploadError } = await supabase.storage
          .from(ATTENDANCE_SELFIE_BUCKET)
          .upload(checkoutPhotoPath, selfieBlob, {
            cacheControl: '3600',
            contentType: 'image/jpeg',
            upsert: false,
          })
        if (uploadError) throw new Error()
      } catch {
        throw new Error('Foto selfie gagal diunggah. Periksa koneksi internet, lalu coba lagi.')
      }

      const checkoutNotes = [openAttendance.notes, notes.trim()].filter(Boolean).join('\n') || null
      const { data: updatedAttendance, error: updateError } = await supabase
        .from('attendances')
        .update({
          check_out: checkedOutAt,
          check_out_lat: coordinates?.latitude ?? null,
          check_out_lng: coordinates?.longitude ?? null,
          check_out_photo_url: checkoutPhotoPath,
          notes: checkoutNotes,
        })
        .eq('id', openAttendance.id)
        .eq('user_id', context.userId)
        .eq('company_id', context.companyId)
        .is('check_out', null)
        .select('id, date, check_in, check_out, check_in_photo_url, check_out_photo_url, late_minutes, notes')
        .maybeSingle()

      if (updateError) {
        await supabase.storage.from(ATTENDANCE_SELFIE_BUCKET).remove([checkoutPhotoPath])
        throw new Error(`Gagal mencatat absen pulang: ${updateError.message}`)
      }
      if (!updatedAttendance) {
        await supabase.storage.from(ATTENDANCE_SELFIE_BUCKET).remove([checkoutPhotoPath])
        throw new Error('Catatan absensi tidak ditemukan atau sudah diperbarui. Silakan periksa status absensi.')
      }

      const currentAttendance = attendance?.id === updatedAttendance.id ? attendance : null
      const attendanceAfterCheckout: AttendanceRecord = {
        ...updatedAttendance,
        scheduled_start_time: currentAttendance?.scheduled_start_time ?? null,
        scheduled_end_time: currentAttendance?.scheduled_end_time ?? null,
        shift_timezone: currentAttendance?.shift_timezone ?? null,
      }
      setAttendance(attendanceAfterCheckout)
      setAttendanceStatusReady(true)
      setPhoto(null)
      setNotes('')
      setSuccessMsg('Absen pulang berhasil dicatat.')
      await refreshAttendanceStatus(attendanceAfterCheckout)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mencatat absen pulang.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-4 space-y-5 shadow-sm font-sans sm:p-6 sm:space-y-6">
      <div className="text-center space-y-1">
        <h3 className="font-extrabold text-xl text-slate-900">Absensi Karyawan</h3>
        <p className="text-xs text-slate-500">Verifikasi Geofencing GPS & Kamera Fisik Riil</p>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium rounded-xl">
          {successMsg}
        </div>
      )}

      {attendanceStatusReady && (
        <div
          className={`border p-3.5 rounded-xl flex items-center gap-3 text-xs ${
            isWithinRadius
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="text-lg">📍</span>
          <div>
            <span className="font-bold block">Status Geofencing GPS</span>
            <span>{locationStatus}</span>
          </div>
        </div>
      )}

      {attendanceLoading && !attendanceStatusReady ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-600">
          Memeriksa status absensi hari ini...
        </div>
      ) : !attendanceStatusReady ? (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p>Status absensi belum dapat dipastikan. Periksa kembali sebelum melanjutkan.</p>
          <button
            type="button"
            onClick={() => void refreshAttendanceStatus()}
            disabled={attendanceLoading}
            className="min-h-11 rounded-xl bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
          >
            Coba Periksa Lagi
          </button>
        </div>
      ) : attendance ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <div>
            <h4 className="text-lg font-bold text-slate-900">
              {attendance.date === getLocalDateString(new Date()) ? 'Absensi hari ini' : 'Sesi absensi aktif'}
            </h4>
            <p className="mt-2 text-sm text-slate-700">
              Waktu masuk: <strong>{formatAttendanceTime(attendance.check_in)}</strong>
            </p>
            {attendance.scheduled_start_time && attendance.scheduled_end_time && (
              <p className="mt-1 text-sm text-slate-600">
                Jadwal: {displayShiftTime(attendance.scheduled_start_time)} - {displayShiftTime(attendance.scheduled_end_time)}{' '}
                ({attendance.shift_timezone || 'Asia/Jakarta'})
              </p>
            )}
            {attendance.late_minutes !== null && attendance.late_minutes !== undefined && (
              <p className="mt-1 text-sm font-medium text-slate-700">
                {attendance.late_minutes > 0
                  ? `Terlambat ${attendance.late_minutes} menit`
                  : 'Tepat waktu'}
              </p>
            )}
          </div>

          {attendance.check_out ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <p className="font-bold">Absen pulang sudah tercatat.</p>
              <p className="mt-1">
                Waktu pulang: <strong>{formatAttendanceTime(attendance.check_out)}</strong>
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                Anda sudah absen masuk. Ambil selfie untuk mencatat waktu pulang.
              </p>
              <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                {isCameraActive ? (
                  <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover -scale-x-100" />
                ) : photo ? (
                  <Image src={photo} alt="Selfie untuk absen pulang" width={640} height={480} unoptimized className="h-full w-full object-cover" />
                ) : (
                  <button type="button" onClick={startCamera} className="min-h-11 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900">
                    Aktifkan Kamera untuk Selfie Pulang
                  </button>
                )}
                {isCameraActive && (
                  <button type="button" onClick={capturePhoto} className="absolute bottom-4 min-h-11 rounded-full bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow-lg">
                    Ambil Selfie Pulang
                  </button>
                )}
              </div>
              {photo && !isCameraActive && (
                <button type="button" onClick={startCamera} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
                  Ambil Ulang Selfie
                </button>
              )}
              <label className="block text-sm font-medium text-slate-700">
                Catatan (opsional)
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} maxLength={1000} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <button
                type="button"
                onClick={handleCheckOut}
                disabled={loading || attendanceLoading || !photo}
                className="min-h-14 w-full rounded-xl bg-[#3DDC84] px-5 py-4 text-lg font-extrabold text-[#063B24] shadow-md transition hover:bg-[#6BE99F] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#3DDC84] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Mencatat Absen Pulang...' : 'Absen Pulang'}
              </button>
            </>
          )}
        </section>
      ) : (
        <>
          <div className="relative bg-slate-900 rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center border border-slate-800">
            {isCameraActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover -scale-x-100"
              />
            ) : photo ? (
              <Image
                src={photo}
                alt="Selfie Hasil Tangkapan"
                width={640}
                height={480}
                unoptimized
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center p-6 space-y-3">
                <span className="text-4xl">📷</span>
                <p className="text-xs text-slate-400">
                  Kamera belum diaktifkan. Klik tombol di bawah untuk membuka kamera perangkat.
                </p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="min-h-11 rounded-xl bg-[#3DDC84] px-4 py-2 text-sm font-bold text-[#063B24] shadow-sm transition hover:bg-[#6BE99F] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#3DDC84]"
                >
                  Aktifkan Kamera Fisik
                </button>
              </div>
            )}

            {isCameraActive && (
              <button
                type="button"
                onClick={capturePhoto}
                className="absolute bottom-4 min-h-12 bg-white text-slate-900 px-6 py-3 rounded-full text-xs font-bold shadow-lg hover:bg-slate-100 transition"
              >
                Ambil Foto Selfie
              </button>
            )}
          </div>

          {photo && !isCameraActive && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={startCamera}
                className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#087443] hover:bg-emerald-50 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3DDC84]"
              >
                Ambil Ulang Foto
              </button>
            </div>
          )}

          <label className="block text-sm font-medium text-slate-700">
            Catatan (opsional)
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} maxLength={1000} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleCheckIn}
              disabled={
                loading || attendanceLoading || !attendanceStatusReady || !isWithinRadius || !photo
              }
              className={`w-full min-h-14 py-4 rounded-xl font-bold text-base transition shadow-md ${
                !isWithinRadius || !photo
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-[#3DDC84] hover:bg-[#6BE99F] text-[#063B24] shadow-[#3DDC84]/20'
              }`}
            >
              {loading ? 'Menyimpan...' : 'CHECK IN SEKARANG'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}