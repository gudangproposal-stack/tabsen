'use client'

import { Suspense } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { markPwaInstallPromptReady } from '@/lib/pwa'

interface InviteDetails {
  companyName: string
  locationName: string | null
  invitedName: string
  invitedEmail: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export default function JoinPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center px-4 py-8"><p className="text-sm text-slate-600">Memeriksa link undangan...</p></main>}>
      <JoinContent />
    </Suspense>
  )
}

function JoinContent() {
  const { token } = useParams<{ token: string }>()
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [invite, setInvite] = useState<InviteDetails | null>(null)
  const [checkingInvite, setCheckingInvite] = useState(true)
  const [inviteError, setInviteError] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    let active = true

    void fetch(`/api/invites/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (response) => {
        const result: unknown = await response.json()
        if (
          !response.ok ||
          !isRecord(result) ||
          result.valid !== true ||
          typeof result.companyName !== 'string' ||
          typeof result.invited_name !== 'string'
        ) {
          throw new Error('Link undangan tidak valid atau sudah kedaluwarsa.')
        }
        if (active) {
          setInvite({
            companyName: result.companyName,
            locationName: typeof result.locationName === 'string' ? result.locationName : null,
            invitedName: result.invited_name,
            invitedEmail: typeof result.invited_email === 'string' ? result.invited_email : '',
          })
          setFullName(result.invited_name)
          setEmail(typeof result.invited_email === 'string' ? result.invited_email : '')
          setCheckingInvite(false)
        }
      })
      .catch(() => {
        if (!active) return
        setInviteError('Link ini tidak valid, sudah kedaluwarsa, atau tidak lagi aktif. Silakan hubungi admin perusahaan untuk meminta link baru.')
        setCheckingInvite(false)
      })

    return () => {
      active = false
    }
  }, [token])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!invite) return
    setSubmitting(true)
    setFormError('')

    try {
      const response = await fetch(`/api/invites/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message = isRecord(result) && typeof result.error === 'string'
          ? result.error
          : 'Pendaftaran tidak berhasil. Periksa data Anda dan coba kembali.'
        throw new Error(message)
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) {
        throw new Error('Akun berhasil dibuat, tetapi login otomatis gagal. Silakan masuk menggunakan email dan password yang baru dibuat.')
      }

      markPwaInstallPromptReady()
      router.replace('/dashboard/attendance')
      router.refresh()
    } catch (error: unknown) {
      setFormError(error instanceof Error ? error.message : 'Pendaftaran belum berhasil. Silakan coba kembali.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F4F8F5] px-4 py-8 text-slate-900">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-lg shadow-emerald-950/5 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3DDC84] text-xl font-extrabold text-[#063B24]">
            ✓
          </div>
          <div>
            <p className="text-lg font-extrabold text-[#064E3B]">Tabsen</p>
            <p className="text-xs text-slate-500">Daftar akun karyawan</p>
          </div>
        </div>

        {checkingInvite ? (
          <p role="status" className="py-8 text-center text-sm text-slate-600">
            Memeriksa link undangan...
          </p>
        ) : inviteError ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h1 className="text-lg font-bold text-amber-950">Undangan tidak tersedia</h1>
            <p className="mt-2 text-sm leading-6 text-amber-900">{inviteError}</p>
          </div>
        ) : invite ? (
          <>
            <div className="rounded-xl border border-emerald-200 bg-[#EAF7EF] p-4">
              <p className="text-xs font-bold uppercase text-emerald-800">Undangan resmi dari</p>
              <p className="mt-1 text-sm font-semibold text-emerald-950">
                Halo {invite.invitedName}, Anda diundang bergabung ke
              </p>
              <h1 className="mt-1 break-words text-xl font-extrabold text-[#064E3B]">
                {invite.companyName}
              </h1>
              {invite.locationName && (
                <p className="mt-1 text-sm text-emerald-950/75">Lokasi: {invite.locationName}</p>
              )}
            </div>

            <p className="mt-5 text-sm leading-6 text-slate-600">
              Pastikan email Anda benar, lalu buat password untuk mulai absen.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="full-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Nama Lengkap
                </label>
                <input
                  id="full-name"
                  type="text"
                  required
                  maxLength={120}
                  autoComplete="name"
                  readOnly
                  value={fullName}
                  className="min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base text-slate-600"
                />
              </div>
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@email.com"
                  className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>
              <div>
                <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Password Baru
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  maxLength={72}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              {formError && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-12 w-full rounded-xl bg-[#087443] px-4 py-3 text-base font-bold text-white transition hover:bg-[#065F37] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-wait disabled:opacity-60"
              >
                {submitting ? 'Menyiapkan akun...' : 'Gabung & Mulai Absen'}
              </button>
            </form>
          </>
        ) : null}
      </section>
    </main>
  )
}