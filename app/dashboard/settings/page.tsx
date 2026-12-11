'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

interface CompanySummary {
  companyId: string
  companyName: string
  role: string
}

export default function SettingsPage() {
  const supabase = useMemo(() => createClient(), [])
  const [company, setCompany] = useState<CompanySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadCompany() {
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser()

        if (userError) throw new Error(userError.message)
        if (!user) throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')

        const { data: membership, error: memberError } = await supabase
          .from('company_members')
          .select('company_id, role, companies(name)')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle()

        if (memberError) throw new Error(memberError.message)

        if (!membership?.company_id) {
          if (isMounted) setCompany(null)
          return
        }

        const companyRecord = Array.isArray(membership.companies)
          ? membership.companies[0]
          : membership.companies

        if (isMounted && companyRecord) {
          setCompany({
            companyId: membership.company_id,
            companyName: companyRecord.name,
            role: membership.role,
          })
        }
      } catch (err: unknown) {
        if (isMounted) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat informasi perusahaan aktif.'
          )
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    loadCompany()

    return () => {
      isMounted = false
    }
  }, [supabase])

  return (
    <div className="mx-auto max-w-4xl space-y-4 sm:space-y-5">
      <header>
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Pengaturan</h1>
        <p className="mt-1 text-sm text-slate-500">
          Ringkasan perusahaan dan aturan kehadiran yang berlaku saat ini.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-base font-semibold text-slate-900">Perusahaan aktif</h2>
        {errorMsg && (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {errorMsg}
          </p>
        )}
        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Memuat informasi perusahaan...</p>
        ) : company ? (
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3.5">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Nama perusahaan
              </dt>
              <dd className="mt-1 font-semibold text-slate-900">{company.companyName}</dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3.5">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Peran Anda
              </dt>
              <dd className="mt-1 font-semibold capitalize text-slate-900">{company.role}</dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3.5">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                ID perusahaan
              </dt>
              <dd className="mt-1 break-all font-mono text-xs text-slate-700">{company.companyId}</dd>
            </div>
          </dl>
        ) : !errorMsg ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800">
            Belum ada perusahaan aktif yang terhubung ke akun ini.{' '}
            <Link href="/dashboard/company/new" className="font-semibold underline">
              Buat perusahaan
            </Link>
            .
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">Aturan absensi & shift</h2>
          <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
            Informasi saja
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          Aturan ini mengikuti perilaku check-in aplikasi dan belum dapat diubah dari halaman ini.
        </p>
        <dl className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
          <div className="grid gap-1 py-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:gap-6">
            <dt className="text-sm font-semibold text-slate-800">Validasi lokasi</dt>
            <dd className="text-sm text-slate-600">
              Check-in hanya dapat dilakukan dalam radius lokasi aktif. Jika belum ada lokasi aktif
              tersimpan, aplikasi memakai lokasi bawaan Kantor dengan radius 100 meter.
            </dd>
          </div>
          <div className="grid gap-1 py-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:gap-6">
            <dt className="text-sm font-semibold text-slate-800">Verifikasi selfie</dt>
            <dd className="text-sm text-slate-600">
              Foto selfie dari kamera perangkat diperlukan sebelum check-in.
            </dd>
          </div>
          <div className="grid gap-1 py-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:gap-6">
            <dt className="text-sm font-semibold text-slate-800">Jadwal shift & keterlambatan</dt>
            <dd className="text-sm text-slate-600">
              Jam shift belum divalidasi. Setiap check-in saat ini mencatat keterlambatan 0 menit.
            </dd>
          </div>
        </dl>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Pengaturan lokasi</h2>
          <p className="mt-1 text-sm text-slate-600">
            Kelola koordinat GPS dan radius geofencing untuk perusahaan aktif.
          </p>
        </div>
        <Link
          href="/dashboard/locations"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-[#3DDC84] px-4 py-2.5 text-sm font-semibold text-[#063B24] transition hover:bg-[#6BE99F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          Kelola lokasi
        </Link>
      </section>
    </div>
  )
}
