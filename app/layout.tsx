import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import InstallPwaPrompt from '@/components/InstallPwaPrompt'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Tabsen - Absensi Karyawan Pakai HP',
  description: 'Tanpa Fingerprint. Tanpa Ribet.',
}

export const viewport: Viewport = {
  themeColor: '#3DDC84',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id">
      <body className={`${inter.className} bg-white text-gray-900 antialiased min-h-screen`}>
        <InstallPwaPrompt />
        {children}
      </body>
    </html>
  )
}