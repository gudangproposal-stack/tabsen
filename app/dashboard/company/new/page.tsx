'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { markPwaInstallPromptReady } from '@/lib/pwa'
import { useRouter } from 'next/navigation'

export default function NewCompanyPage() {
  const supabase = createClient()
  const router = useRouter()

  const [companyName, setCompanyName] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      const trimmedName = companyName.trim()
      if (!trimmedName) {
        throw new Error('Nama perusahaan wajib diisi.')
      }

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError || !user) {
        throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')
      }

      const { data, error: rpcError } = await supabase.rpc('create_company_for_current_user', {
        p_name: trimmedName,
      })

      if (rpcError) {
        throw new Error(rpcError.message || 'Gagal membuat data perusahaan.')
      }

      const hasValidData =
        data !== null &&
        data !== undefined &&
        data !== false &&
        data !== 0 &&
        !(typeof data === 'string' && !data.trim()) &&
        !(Array.isArray(data) && data.length === 0) &&
        !(typeof data === 'object' && !Array.isArray(data) && Object.keys(data).length === 0)

      if (!hasValidData) {
        throw new Error('RPC pembuatan perusahaan tidak mengembalikan data yang valid.')
      }

      setSuccessMsg(`Perusahaan "${trimmedName}" berhasil dibuat!`)
      markPwaInstallPromptReady()
      router.refresh()
      setTimeout(() => {
        router.push('/dashboard/locations')
      }, 1000)
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat perusahaan.'
      setErrorMsg(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[70vh] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-2">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Buat Perusahaan Baru
        </h2>
        <p className="text-sm text-slate-500">
          Daftarkan perusahaan Anda sebagai <span className="font-semibold text-slate-700">Owner</span>{' '}
          untuk mulai mengatur lokasi geofencing dan absensi.
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-7 px-6 shadow-xl shadow-slate-200/50 rounded-2xl border border-slate-100 sm:px-8">
          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-xl">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Nama Perusahaan / Usaha
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: PT Maju Jaya Sentosa"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !companyName.trim()}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm transition shadow-lg shadow-blue-600/20 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Menyimpan Perusahaan...' : 'Buat Perusahaan & Lanjut'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}