import { Suspense } from 'react'
import CheckInForm from '@/components/CheckInForm'
import { getActiveCompanyContext } from '@/lib/company'
import { createClient } from '@/lib/supabase/server'
import type { AllowedLocation } from '@/lib/geofence'

export default function AttendancePage() {
  return (
    <Suspense fallback={<p className="p-6 text-center text-sm text-slate-500">Memuat halaman absensi...</p>}>
      <AttendanceContent />
    </Suspense>
  )
}

async function AttendanceContent() {
  const company = await getActiveCompanyContext()

  if (!company) {
    return <CheckInForm />
  }

  const supabase = await createClient()
  const { data } = await supabase
    .from('locations')
    .select('id, branch_name, latitude, longitude, radius_meters, is_active')
    .eq('company_id', company.companyId)
    .or('is_active.is.null,is_active.eq.true')
    .order('created_at', { ascending: true })

  const allowedLocations: AllowedLocation[] = (data ?? []).map((loc, index) => ({
    id: String(loc.id),
    name: String(loc.branch_name),
    latitude: Number(loc.latitude),
    longitude: Number(loc.longitude),
    radiusMeters: Number(loc.radius_meters) || 100,
    isMain: index === 0,
  }))

  return (
    <CheckInForm
      allowedLocations={allowedLocations.length > 0 ? allowedLocations : undefined}
    />
  )
}