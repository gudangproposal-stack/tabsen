'use client'

import Link from 'next/link'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-gray-900 font-sans selection:bg-emerald-100 selection:text-emerald-800">
      {/* 1. HEADER / NAVBAR */}
      <header className="border-b border-gray-100 sticky top-0 bg-white/90 backdrop-blur-md z-50">
        <div className="max-w-6xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-md shadow-emerald-600/20">
              ✓
            </div>
            <span className="font-extrabold text-2xl tracking-tight text-gray-900">Tabsen</span>
          </div>
          
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-gray-600">
            <a href="#fitur" className="hover:text-emerald-600 transition">Fitur</a>
            <a href="#harga" className="hover:text-emerald-600 transition">Harga</a>
            <a href="#carakerja" className="hover:text-emerald-600 transition">Cara Kerja</a>
            <a href="#faq" className="hover:text-emerald-600 transition">FAQ</a>
            <a href="#blog" className="hover:text-emerald-600 transition">Blog</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="text-sm font-semibold text-gray-700 hover:text-emerald-600 px-4 py-2.5 transition"
            >
              Masuk
            </Link>
            <Link
              href="/dashboard"
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition shadow-sm shadow-emerald-200"
            >
              Coba Gratis
            </Link>
          </div>
        </div>
      </header>

      {/* 2. HERO SECTION */}
      <section className="max-w-6xl mx-auto px-6 pt-12 pb-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-gray-900 leading-[1.15]">
            Absensi Karyawan Pakai HP. <br />
            <span className="text-emerald-600">Tanpa Fingerprint. Tanpa Ribet.</span>
          </h1>
          <p className="text-lg text-gray-600 leading-relaxed">
            Cocok untuk toko, bengkel, kafe, dan UMKM. Pantau kehadiran karyawan langsung dari HP.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 pt-2">
            <Link
              href="/dashboard"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-center px-8 py-4 rounded-xl transition shadow-lg shadow-emerald-600/20 text-base"
            >
              Coba Gratis
            </Link>
            <Link
              href="/dashboard"
              className="bg-white hover:bg-gray-50 text-gray-800 font-semibold text-center px-8 py-4 rounded-xl transition border border-gray-200 flex items-center justify-center gap-2 text-base shadow-sm"
            >
              ▶ Lihat Demo
            </Link>
          </div>

          {/* Value Props Bawah Hero */}
          <div className="grid grid-cols-3 gap-4 pt-6 border-t border-gray-100 text-xs sm:text-sm text-gray-600 font-medium">
            <div className="space-y-1">
              <div className="font-bold text-gray-900 flex items-center gap-1.5">
                <span className="text-emerald-600">📍</span> Absensi GPS
              </div>
              <p className="text-gray-400 text-[11px]">Pastikan di lokasi kerja</p>
            </div>
            <div className="space-y-1">
              <div className="font-bold text-gray-900 flex items-center gap-1.5">
                <span className="text-emerald-600">🛡️</span> Aman & Akurat
              </div>
              <p className="text-gray-400 text-[11px]">Data tersimpan aman</p>
            </div>
            <div className="space-y-1">
              <div className="font-bold text-gray-900 flex items-center gap-1.5">
                <span className="text-emerald-600">📱</span> Mudah Digunakan
              </div>
              <p className="text-gray-400 text-[11px]">Untuk semua karyawan</p>
            </div>
          </div>
        </div>

        {/* Mockup Visual Kombinasi HP & Laptop */}
        <div className="lg:col-span-6 relative flex items-center justify-center">
          <div className="w-full bg-gradient-to-br from-emerald-50/60 to-gray-50 rounded-3xl p-6 md:p-8 border border-emerald-100/80 shadow-2xl shadow-emerald-900/5 relative overflow-hidden">
            {/* Mockup Laptop */}
            <div className="bg-gray-900 rounded-t-2xl p-3 pb-0 shadow-2xl border border-gray-700 w-full max-w-lg mx-auto">
              <div className="flex items-center gap-1.5 pb-2">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div>
              </div>
              <div className="bg-white rounded-t-xl p-4 space-y-3">
                <div className="flex justify-between items-center border-b border-gray-100 pb-2">
                  <span className="font-bold text-gray-900 text-xs">Dashboard</span>
                  <div className="flex gap-2 text-[10px] font-semibold">
                    <span className="bg-gray-100 px-2 py-0.5 rounded text-gray-600">Total: 10</span>
                    <span className="bg-emerald-100 px-2 py-0.5 rounded text-emerald-700">Hadir: 8</span>
                    <span className="bg-red-100 px-2 py-0.5 rounded text-red-600">Belum: 2</span>
                  </div>
                </div>
                <div className="space-y-2 text-[11px]">
                  <div className="flex justify-between items-center bg-gray-50 p-2 rounded">
                    <span className="font-medium text-gray-800">Budi Santoso</span>
                    <span className="text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded font-bold">Hadir 08:01</span>
                  </div>
                  <div className="flex justify-between items-center bg-gray-50 p-2 rounded">
                    <span className="font-medium text-gray-800">Siti Aisyah</span>
                    <span className="text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded font-bold">Hadir 08:05</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Mockup HP Melayang */}
            <div className="absolute -bottom-6 right-4 sm:right-8 w-44 bg-gray-900 rounded-3xl p-2.5 shadow-2xl border-4 border-white">
              <div className="bg-white rounded-2xl p-3 text-center space-y-3">
                <span className="text-[10px] text-gray-400 block">Halo, Budi</span>
                <div className="bg-emerald-50 text-emerald-800 p-2 rounded-xl text-[10px] font-bold">
                  Belum Check In
                </div>
                <div className="bg-emerald-600 text-white py-2 rounded-xl text-xs font-bold shadow-md">
                  CHECK IN
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. SECTION MASALAH ABSENSI */}
      <section className="py-20 bg-gray-50/50 border-t border-gray-100">
        <div className="max-w-5xl mx-auto px-6 text-center space-y-12">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Masalah Absensi yang Sering Dihadapi
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-xl bg-red-50 text-red-500 flex items-center justify-center font-bold text-xl">
                🔴
              </div>
              <h3 className="font-bold text-gray-900 text-lg">Fingerprint Rusak</h3>
              <p className="text-sm text-gray-600">Biaya alat, maintenance, dan sering bermasalah.</p>
            </div>
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center font-bold text-xl">
                👥
              </div>
              <h3 className="font-bold text-gray-900 text-lg">Titip Absen</h3>
              <p className="text-sm text-gray-600">Sulit memastikan karyawan benar-benar hadir.</p>
            </div>
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-500 flex items-center justify-center font-bold text-xl">
                📄
              </div>
              <h3 className="font-bold text-gray-900 text-lg">Rekap Manual</h3>
              <p className="text-sm text-gray-600">Data absensi tercecer dan sulit dicek.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. SECTION 3 LANGKAH MUDAH */}
      <section id="carakerja" className="py-20 bg-white">
        <div className="max-w-5xl mx-auto px-6 text-center space-y-12">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            3 Langkah Mudah
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-4">
              <div className="w-10 h-10 bg-emerald-600 text-white rounded-full flex items-center justify-center font-bold mx-auto shadow-md">
                1
              </div>
              <h3 className="font-bold text-gray-900 text-lg">Tambah Karyawan</h3>
              <p className="text-sm text-gray-600">Tambah data karyawan dalam beberapa detik.</p>
            </div>
            <div className="space-y-4">
              <div className="w-10 h-10 bg-emerald-600 text-white rounded-full flex items-center justify-center font-bold mx-auto shadow-md">
                2
              </div>
              <h3 className="font-bold text-gray-900 text-lg">Karyawan Absen</h3>
              <p className="text-sm text-gray-600">Karyawan check in/out langsung dari HP.</p>
            </div>
            <div className="space-y-4">
              <div className="w-10 h-10 bg-emerald-600 text-white rounded-full flex items-center justify-center font-bold mx-auto shadow-md">
                3
              </div>
              <h3 className="font-bold text-gray-900 text-lg">Lihat Kehadiran</h3>
              <p className="text-sm text-gray-600">Pantau kehadiran karyawan real-time dari dashboard.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. FITUR UTAMA */}
      <section id="fitur" className="py-20 bg-gray-50/50 border-t border-gray-100">
        <div className="max-w-5xl mx-auto px-6 text-center space-y-12">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Fitur Utama Tabsen
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-left">
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-3">
              <div className="text-emerald-600 text-2xl font-bold">📍</div>
              <h3 className="font-bold text-gray-900">Absensi GPS</h3>
              <p className="text-xs text-gray-600">Pastikan karyawan absen di lokasi kerja yang sudah ditentukan.</p>
            </div>
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-3">
              <div className="text-emerald-600 text-2xl font-bold">⏱️</div>
              <h3 className="font-bold text-gray-900">Check In & Check Out</h3>
              <p className="text-xs text-gray-600">Satu tombol untuk absen masuk dan pulang.</p>
            </div>
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-3">
              <div className="text-emerald-600 text-2xl font-bold">👥</div>
              <h3 className="font-bold text-gray-900">Kelola Karyawan</h3>
              <p className="text-xs text-gray-600">Tambah, edit, hapus data karyawan dengan mudah.</p>
            </div>
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-3">
              <div className="text-emerald-600 text-2xl font-bold">📊</div>
              <h3 className="font-bold text-gray-900">Laporan Kehadiran</h3>
              <p className="text-xs text-gray-600">Lihat rekap kehadiran harian, mingguan, dan bulanan.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. COCOK UNTUK BERBAGAI JENIS USAHA */}
      <section className="py-20 bg-white">
        <div className="max-w-5xl mx-auto px-6 text-center space-y-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Cocok untuk Berbagai Jenis Usaha
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {['Toko', 'Bengkel', 'Cafe', 'Gudang', 'Kantor Kecil', 'Usaha Keluarga'].map((item, idx) => (
              <div key={idx} className="bg-gray-50 border border-gray-200 p-6 rounded-2xl text-center space-y-2 hover:border-emerald-500 transition">
                <span className="text-2xl block">🏢</span>
                <span className="font-bold text-sm text-gray-800">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. HARGA SEDERHANA, TANPA RIBET */}
      <section id="harga" className="py-20 bg-gray-50 border-t border-gray-100">
        <div className="max-w-4xl mx-auto px-6 text-center space-y-4 mb-12">
          <h2 className="text-3xl font-bold tracking-tight text-gray-900">Harga Sederhana, Tanpa Ribet</h2>
          <p className="text-gray-600">Pilih paket yang paling pas untuk skala operasional bisnis Anda.</p>
        </div>

        <div className="max-w-4xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Paket Gratis */}
          <div className="bg-white rounded-3xl p-8 border border-gray-200 shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Gratis</h3>
                <p className="text-xs text-gray-500 mt-1">Cocok untuk usaha kecil</p>
              </div>
              <div className="text-3xl font-extrabold text-gray-900">
                Rp0 <span className="text-sm font-normal text-gray-500">sampai 5 karyawan</span>
              </div>
              <ul className="space-y-3 text-sm text-gray-600 pt-2">
                <li className="flex items-center gap-2">✓ Absensi GPS</li>
                <li className="flex items-center gap-2">✓ Kelola Karyawan</li>
                <li className="flex items-center gap-2">✓ Laporan Kehadiran</li>
              </ul>
            </div>
            <Link
              href="/dashboard"
              className="w-full py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-xl text-center transition"
            >
              Coba Gratis
            </Link>
          </div>

          {/* Paket Pro */}
          <div className="bg-white rounded-3xl p-8 border-2 border-emerald-600 shadow-xl relative flex flex-col justify-between space-y-6">
            <span className="absolute -top-3 right-8 bg-emerald-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
              Populer
            </span>
            <div className="space-y-4">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Pro</h3>
                <p className="text-xs text-gray-500 mt-1">Untuk usaha yang terus berkembang</p>
              </div>
              <div className="text-3xl font-extrabold text-emerald-600">
                Rp49.000 <span className="text-sm font-normal text-gray-500">/ bulan</span>
              </div>
              <ul className="space-y-3 text-sm text-gray-600 pt-2">
                <li className="flex items-center gap-2">✓ Semua fitur Gratis</li>
                <li className="flex items-center gap-2 font-medium text-gray-900">✓ Karyawan Tidak Terbatas</li>
                <li className="flex items-center gap-2 font-medium text-gray-900">✓ Laporan Lengkap</li>
              </ul>
            </div>
            <Link
              href="/dashboard"
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-center transition shadow-md shadow-emerald-200"
            >
              Mulai Sekarang
            </Link>
          </div>
        </div>
        <p className="text-center text-xs text-gray-400 mt-6">*Bisa batalkan kapan saja</p>
      </section>

      {/* 8. FAQ SECTION */}
      <section id="faq" className="py-20 bg-white">
        <div className="max-w-4xl mx-auto px-6 space-y-10">
          <div className="flex justify-between items-end">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
              Pertanyaan yang Sering Diajukan
            </h2>
            <a href="#allfaq" className="text-sm font-semibold text-emerald-600 hover:underline hidden sm:block">
              Lihat semua FAQ →
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-800 flex justify-between items-center">
              <span>Apakah harus pakai fingerprint?</span>
              <span>▼</span>
            </div>
            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-800 flex justify-between items-center">
              <span>Bagaimana jika karyawan di luar area?</span>
              <span>▼</span>
            </div>
            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-800 flex justify-between items-center">
              <span>Apakah bisa pakai HP pribadi?</span>
              <span>▼</span>
            </div>
            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-800 flex justify-between items-center">
              <span>Berapa lama trial?</span>
              <span>▼</span>
            </div>
          </div>
        </div>
      </section>

      {/* 9. BANNER CTA BAWAH */}
      <section className="bg-emerald-700 py-16 text-white text-center">
        <div className="max-w-3xl mx-auto px-6 space-y-6">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Mulai Absensi Hari Ini
          </h2>
          <p className="text-emerald-100 text-sm sm:text-base">
            Daftar gratis dan mulai dalam 5 menit.
          </p>
          <div>
            <Link
              href="/dashboard"
              className="inline-block bg-white text-emerald-800 hover:bg-emerald-50 font-bold px-8 py-4 rounded-xl transition shadow-lg text-base"
            >
              Coba Gratis Sekarang
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-100 py-8 bg-white text-center text-xs text-gray-400">
        <p>&copy; 2026 Tabsen. Sistem Kehadiran Karyawan Berbasis PWA.</p>
      </footer>
    </div>
  )
}