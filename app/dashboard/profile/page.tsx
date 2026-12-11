'use client'

import { useState } from 'react'

export default function ProfilePage() {
  const [profile] = useState({
    fullName: 'Hario Pamungkas',
    email: 'gudangproposal@gmail.com',
    role: 'Multi-disciplinary Entrepreneur & Contractor',
    officeLocation: 'Kantor Pusat Malang',
    shift: '08:00 - 17:00 WIB',
    status: 'Aktif',
  })

  return (
    <div className="max-w-2xl mx-auto px-4 py-2 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Profil Pengguna</h1>
        <p className="text-sm text-gray-500">Kelola informasi akun dan pengaturan shift kerja Anda</p>
      </div>

      {/* Kartu Profil */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-6">
        <div className="flex items-center gap-4 border-b border-gray-100 pb-6">
          <div className="w-16 h-16 bg-emerald-600 rounded-full flex items-center justify-center text-white text-2xl font-bold shadow-inner">
            {profile.fullName.charAt(0)}
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900">{profile.fullName}</h2>
            <p className="text-sm text-gray-500">{profile.email}</p>
            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
              {profile.status}
            </span>
          </div>
        </div>

        {/* Detail Informasi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
            <span className="block text-gray-400 text-xs uppercase tracking-wider">Jabatan / Role</span>
            <span className="font-semibold text-gray-800 mt-1 block">{profile.role}</span>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
            <span className="block text-gray-400 text-xs uppercase tracking-wider">Lokasi Penugasan</span>
            <span className="font-semibold text-gray-800 mt-1 block">{profile.officeLocation}</span>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
            <span className="block text-gray-400 text-xs uppercase tracking-wider">Jam Shift Kerja</span>
            <span className="font-semibold text-gray-800 mt-1 block">{profile.shift}</span>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
            <span className="block text-gray-400 text-xs uppercase tracking-wider">Metode Autentikasi</span>
            <span className="font-semibold text-gray-800 mt-1 block">Mock Dev Mode / Supabase</span>
          </div>
        </div>
      </div>
    </div>
  )
}