'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const menuItems = [
  { name: 'Ringkasan', href: '/dashboard' },
  { name: 'Pantauan Hari Ini', href: '/dashboard/realtime' },
  { name: 'Riwayat Absen', href: '/dashboard/history' },
  { name: 'Karyawan', href: '/dashboard/employees' },
  { name: 'Jadwal Shift', href: '/dashboard/shifts' },
  { name: 'Lokasi', href: '/dashboard/locations' },
  { name: 'Laporan', href: '/dashboard/reports' },
  { name: 'Pengaturan', href: '/dashboard/settings' },
]

function isActiveRoute(pathname: string, href: string) {
  return pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`))
}

function getPageTitle(pathname: string) {
  const activeItem = menuItems.find((item) => isActiveRoute(pathname, item.href))
  if (activeItem) return activeItem.name
  if (pathname.startsWith('/dashboard/attendance') || pathname.startsWith('/dashboard/absen')) {
    return 'Absen Masuk'
  }
  return 'Dashboard'
}

function NavigationLinks({ pathname, mobile = false }: { pathname: string; mobile?: boolean }) {
  return (
    <nav
      aria-label="Navigasi utama"
      className={mobile ? 'flex min-w-max gap-1 px-4 pb-3 md:hidden' : 'hidden space-y-1 px-3 md:block'}
    >
      {menuItems.map((item) => {
        const isActive = isActiveRoute(pathname, item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition ${
              mobile ? 'whitespace-nowrap' : 'w-full'
            } ${
              isActive
                ? 'bg-emerald-50 text-emerald-900 ring-1 ring-inset ring-emerald-100'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {item.name}
          </Link>
        )
      })}
    </nav>
  )
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [companyName, setCompanyName] = useState('')
  const [todayLabel, setTodayLabel] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')

  useEffect(() => {
    // The date must be read after mount so Next.js can prerender this client layout.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTodayLabel(new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Jakarta',
    }).format(new Date()))

    let isMounted = true

    async function loadWorkspace() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data } = await supabase
        .from('company_members')
        .select('companies(name)')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()

      if (!isMounted || !data?.companies) return
      const company = Array.isArray(data.companies) ? data.companies[0] : data.companies
      if (company?.name) setCompanyName(String(company.name))
    }

    void loadWorkspace()
    return () => {
      isMounted = false
    }
  }, [supabase])

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    setSignOutError('')

    try {
      const response = await fetch('/auth/signout', { method: 'POST' })
      if (!response.ok) throw new Error('Sign out failed')
      router.replace('/login')
      router.refresh()
    } catch {
      setSignOutError('Belum bisa keluar. Periksa koneksi, lalu coba lagi.')
    } finally {
      setSigningOut(false)
    }
  }

  const pageTitle = getPageTitle(pathname)

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 md:flex">
      <aside className="border-b border-slate-200 bg-white md:fixed md:inset-y-0 md:z-30 md:flex md:h-dvh md:w-64 md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-3 md:px-5 md:pt-6">
          <Link href="/dashboard" className="flex min-h-11 items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3DDC84] text-lg font-bold text-[#063B24]">
              ✓
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">Tabsen</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 md:hidden"
          >
            {signingOut ? 'Keluar...' : 'Keluar'}
          </button>
        </div>

        <div className="hidden px-5 pb-4 md:block">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Ruang kerja</p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-800">
            {companyName || 'Memuat perusahaan...'}
          </p>
        </div>

        <div className="overflow-x-auto md:flex-1 md:overflow-y-auto md:overflow-x-hidden md:py-3">
          <NavigationLinks pathname={pathname} mobile />
          <NavigationLinks pathname={pathname} />
        </div>

        <div className="hidden space-y-3 border-t border-slate-100 p-4 md:block">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="flex min-h-11 w-full items-center rounded-lg px-3 text-sm font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
          >
            {signingOut ? 'Keluar...' : 'Keluar dari Tabsen'}
          </button>
          {signOutError && <p role="alert" className="px-3 text-xs text-rose-700">{signOutError}</p>}
        </div>
      </aside>

      <div className="min-w-0 flex-1 md:pl-64">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">{pageTitle}</h1>
            <p className="truncate text-xs text-slate-500 sm:text-sm">
              {companyName || 'Ruang kerja'} <span className="px-1 text-slate-300">·</span> {todayLabel}
            </p>
          </div>
          <span className="hidden shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 sm:inline-flex">
            Ruang kerja aktif
          </span>
        </header>
        {signOutError && (
          <p role="alert" className="mx-4 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 md:hidden">
            {signOutError}
          </p>
        )}
        <main className="min-w-0 p-3 sm:p-5 lg:p-7">{children}</main>
      </div>
    </div>
  )
}