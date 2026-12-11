'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { markPwaInstallPromptReady } from '@/lib/pwa'

interface LocationRow {
  id: string
  branchName: string
  latitude: number
  longitude: number
  radiusMeters: number
}

interface LocationFormData {
  branchName: string
  latitude: string
  longitude: string
  radius: string
}

const EMPTY_FORM: LocationFormData = {
  branchName: '',
  latitude: '',
  longitude: '',
  radius: '50',
}

export default function LocationsPage() {
  const supabase = useMemo(() => createClient(), [])
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [companyName, setCompanyName] = useState<string | null>(null)
  const [locations, setLocations] = useState<LocationRow[]>([])
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const [formData, setFormData] = useState<LocationFormData>(EMPTY_FORM)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [fetchingGps, setFetchingGps] = useState(false)
  const [companyMissing, setCompanyMissing] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadCompanyLocations() {
      setLoading(true)
      setErrorMsg('')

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

        if (memberError) throw new Error(memberError.message)

        if (!membership?.company_id) {
          if (isMounted) {
            setCompanyMissing(true)
            setErrorMsg('Akun Anda belum terhubung ke perusahaan aktif.')
          }
          return
        }

        const companyRecord = Array.isArray(membership.companies)
          ? membership.companies[0]
          : membership.companies
        const { data, error: locationsError } = await supabase
          .from('locations')
          .select('id, branch_name, latitude, longitude, radius_meters')
          .eq('company_id', membership.company_id)
          .or('is_active.is.null,is_active.eq.true')
          .order('created_at', { ascending: true })

        if (locationsError) throw new Error(locationsError.message)

        if (isMounted) {
          setCompanyId(membership.company_id)
          setCompanyName(companyRecord?.name ?? null)
          setLocations(
            (data ?? []).map((location) => ({
              id: String(location.id),
              branchName: String(location.branch_name),
              latitude: Number(location.latitude),
              longitude: Number(location.longitude),
              radiusMeters: Number(location.radius_meters),
            }))
          )
        }
      } catch (err: unknown) {
        if (isMounted) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat data lokasi perusahaan.'
          )
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    loadCompanyLocations()

    return () => {
      isMounted = false
    }
  }, [supabase])

  const selectLocation = (location: LocationRow) => {
    setSelectedLocationId(location.id)
    setFormData({
      branchName: location.branchName,
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      radius: String(location.radiusMeters),
    })
    setErrorMsg('')
    setSuccessMsg('')
  }

  const startNewLocation = () => {
    setSelectedLocationId(null)
    setFormData(EMPTY_FORM)
    setErrorMsg('')
    setSuccessMsg('')
  }

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation tidak didukung oleh browser Anda.')
      return
    }

    setFetchingGps(true)
    setErrorMsg('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setFormData((previous) => ({
          ...previous,
          latitude: String(position.coords.latitude),
          longitude: String(position.coords.longitude),
        }))
        setFetchingGps(false)
      },
      (error) => {
        setErrorMsg(`Gagal mendeteksi GPS: ${error.message}. Anda dapat mengisi koordinat manual.`)
        setFetchingGps(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')

    if (!companyId) {
      setErrorMsg('Perusahaan aktif belum ditemukan.')
      return
    }

    const branchName = formData.branchName.trim()
    const latitude = Number(formData.latitude)
    const longitude = Number(formData.longitude)
    const radiusMeters = Number(formData.radius)

    if (!branchName) {
      setErrorMsg('Nama lokasi wajib diisi.')
      return
    }
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      setErrorMsg('Latitude harus berupa angka antara -90 dan 90.')
      return
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      setErrorMsg('Longitude harus berupa angka antara -180 dan 180.')
      return
    }
    if (!Number.isInteger(radiusMeters) || radiusMeters < 10 || radiusMeters > 500) {
      setErrorMsg('Radius harus berupa bilangan bulat antara 10 dan 500 meter.')
      return
    }

    setSaving(true)

    try {
      const locationValues = {
        branch_name: branchName,
        latitude,
        longitude,
        radius_meters: radiusMeters,
      }
      const result = selectedLocationId
        ? await supabase
            .from('locations')
            .update(locationValues)
            .eq('id', selectedLocationId)
            .eq('company_id', companyId)
            .select('id')
            .maybeSingle()
        : await supabase
            .from('locations')
            .insert([{ ...locationValues, company_id: companyId, is_active: true }])
            .select('id')
            .single()

      if (result.error) throw new Error(result.error.message)
      if (!result.data?.id) {
        throw new Error('Lokasi tidak ditemukan atau tidak dapat disimpan.')
      }

      const savedLocation: LocationRow = {
        id: String(result.data.id),
        branchName,
        latitude,
        longitude,
        radiusMeters,
      }

      setLocations((currentLocations) => {
        const alreadyExists = currentLocations.some((location) => location.id === savedLocation.id)
        return alreadyExists
          ? currentLocations.map((location) =>
              location.id === savedLocation.id ? savedLocation : location
            )
          : [...currentLocations, savedLocation]
      })
      setSelectedLocationId(savedLocation.id)
      setFormData({
        branchName,
        latitude: String(latitude),
        longitude: String(longitude),
        radius: String(radiusMeters),
      })
      setSuccessMsg(
        selectedLocationId ? 'Lokasi berhasil diperbarui.' : 'Lokasi baru berhasil ditambahkan.'
      )
      markPwaInstallPromptReady()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi lokasi.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Locations & Geofencing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola titik koordinat dan radius absensi untuk setiap lokasi.
          </p>
          {companyName && (
            <p className="mt-2 text-xs font-medium text-blue-700">
              Perusahaan aktif: {companyName}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={startNewLocation}
          disabled={!companyId || loading}
          className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
        >
          + Tambah Lokasi
        </button>
      </header>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{errorMsg}</p>
          {companyMissing && (
            <Link
              href="/dashboard/company/new"
              className="mt-2 inline-flex font-semibold underline"
            >
              Buat perusahaan baru
            </Link>
          )}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {successMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Lokasi aktif</h2>
          <p className="mt-1 text-sm text-slate-500">Pilih lokasi untuk mengubah koordinat atau radius.</p>

          {loading ? (
            <p className="mt-5 text-sm text-slate-500">Memuat daftar lokasi...</p>
          ) : locations.length === 0 ? (
            <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              Belum ada lokasi aktif. Tambahkan lokasi untuk mulai mengatur geofencing.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {locations.map((location) => (
                <li key={location.id}>
                  <button
                    type="button"
                    aria-pressed={selectedLocationId === location.id}
                    onClick={() => selectLocation(location)}
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      selectedLocationId === location.id
                        ? 'border-blue-300 bg-blue-50'
                        : 'border-slate-200 hover:border-blue-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block font-semibold text-slate-900">{location.branchName}</span>
                    <span className="mt-1 block text-xs text-slate-600">
                      {location.latitude}, {location.longitude}
                    </span>
                    <span className="mt-1 block text-xs font-medium text-slate-500">
                      Radius {location.radiusMeters} meter
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            {selectedLocationId ? 'Edit lokasi' : 'Tambah lokasi'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {selectedLocationId
              ? 'Nilai lokasi terpilih sudah dimuat ke formulir.'
              : 'Isi detail lokasi dan titik geofencing yang baru.'}
          </p>

          <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="branch-name" className="mb-1 block text-xs font-semibold text-slate-700">
                Nama lokasi / toko
              </label>
              <input
                id="branch-name"
                required
                value={formData.branchName}
                onChange={(event) =>
                  setFormData({ ...formData, branchName: event.target.value })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Titik koordinat GPS
              </span>
              <button
                type="button"
                onClick={handleGetCurrentLocation}
                disabled={fetchingGps}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700 disabled:opacity-50"
              >
                {fetchingGps ? 'Mendeteksi...' : 'Ambil GPS perangkat'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="latitude" className="mb-1 block text-xs text-slate-500">
                  Latitude
                </label>
                <input
                  id="latitude"
                  type="number"
                  step="any"
                  required
                  min="-90"
                  max="90"
                  value={formData.latitude}
                  onChange={(event) => setFormData({ ...formData, latitude: event.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              <div>
                <label htmlFor="longitude" className="mb-1 block text-xs text-slate-500">
                  Longitude
                </label>
                <input
                  id="longitude"
                  type="number"
                  step="any"
                  required
                  min="-180"
                  max="180"
                  value={formData.longitude}
                  onChange={(event) =>
                    setFormData({ ...formData, longitude: event.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="radius" className="mb-1 block text-xs font-semibold text-slate-700">
                Radius geofencing (meter)
              </label>
              <input
                id="radius"
                type="number"
                required
                min="10"
                max="500"
                step="1"
                value={formData.radius}
                onChange={(event) => setFormData({ ...formData, radius: event.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <p className="mt-1 text-xs text-slate-400">Masukkan radius antara 10 dan 500 meter.</p>
            </div>

            <button
              type="submit"
              disabled={saving || loading || !companyId}
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : selectedLocationId ? 'Simpan Perubahan' : 'Simpan Lokasi'}
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
