'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

interface NavbarProps {
  companyName?: string | null
  userRole?: 'owner' | 'admin' | 'employee' | string | null
}

export default function Navbar({ companyName, userRole }: NavbarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  const navItems = [
    { name: 'Absen Masuk', href: '/' },
    { name: 'Riwayat', href: '/history' },
    { name: 'Profil', href: '/profile' },
  ]

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await fetch('/auth/signout', {
        method: 'POST',
      })
    } catch (error) {
      console.error('Sign-out failed:', error)
    } finally {
      setSigningOut(false)
      router.refresh()
      window.location.assign('/')
    }
  }

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
        {/* Brand / Logo */}
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold">
            T
          </div>
          <span className="font-bold text-lg text-gray-900">Tabsen</span>
          {companyName && (
            <span className="hidden sm:inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
              {companyName}
              {userRole ? ` • ${userRole}` : ''}
            </span>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex gap-1 sm:gap-4">
          {navItems.map((item) => {
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
              >
                {item.name}
              </Link>
            )
          })}
        </nav>

        {/* Logout / User Info Action */}
        <div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="text-sm font-medium text-red-600 hover:bg-red-50 px-3 py-2 rounded-lg transition disabled:opacity-50"
          >
            {signingOut ? 'Keluar...' : 'Keluar'}
          </button>
        </div>
      </div>
    </header>
  )
}