import { redirect } from 'next/navigation'

export default function LocationSetupRedirect() {
  redirect('/dashboard/locations')
}
