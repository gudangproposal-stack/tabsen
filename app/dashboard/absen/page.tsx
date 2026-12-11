import { Suspense } from 'react'
import CheckInForm from '@/components/CheckInForm'
import { getActiveCompanyContext } from '@/lib/company'
import { createClient } from '@/lib/supabase/server'
import type { AllowedLocation } from '@/lib/geofence'

export default function AbsenTestPage() {
  return (
    <Suspense fallback={<p className="p-6 text-center text-sm text-slate-500">Memuat halaman absensi...</p>}>
      <AbsenTestContent />
    </Suspense>
  )
}

async function AbsenTestContent() {
  const company = await getActiveCompanyContext()

  let allowedLocations: AllowedLocation[] | undefined

  if (company) {
    const supabase = await createClient()
    const { data } = await supabase
      .from('locations')
      .select('id, branch_name, latitude, longitude, radius_meters, is_active')
      .eq('company_id', company.companyId)
      .or('is_active.is.null,is_active.eq.true')
      .order('created_at', { ascending: true })

    if (data && data.length > 0) {
      allowedLocations = data.map((loc, index) => ({
        id: String(loc.id),
        name: String(loc.branch_name),
        latitude: Number(loc.latitude),
        longitude: Number(loc.longitude),
        radiusMeters: Number(loc.radius_meters) || 100,
        isMain: index === 0,
      }))
    }
  }

  return (
    <div className="w-full max-w-lg mx-auto space-y-5 px-1 py-4 sm:space-y-6 sm:py-6">
      <div>
        <h2 className="text-2xl font-extrabold text-slate-900">Uji Coba Absensi</h2>
        <p className="text-sm text-slate-500">
          Simulasi absensi karyawan menggunakan GPS dan kamera selfie.
        </p>
      </div>
      <CheckInForm allowedLocations={allowedLocations} />
    </div>
  )
}