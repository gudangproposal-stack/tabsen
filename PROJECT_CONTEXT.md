# Tabsen - Project Context

Ringkasan ini menggambarkan implementasi yang terlihat di repository. Kolom database disimpulkan dari query aplikasi, bukan dari migration/schema dump; verifikasi di Supabase sebelum mengandalkannya sebagai definisi lengkap.

## 1. Ringkasan Produk & Target User

Tabsen adalah aplikasi absensi karyawan berbasis web/mobile browser untuk usaha kecil seperti toko, bengkel, kafe, gudang, kantor kecil, dan usaha keluarga. Target utama: UMKM dengan kurang dari 30 karyawan.

Nilai jual: check-in/out dari HP tanpa mesin fingerprint, verifikasi lokasi GPS berbasis radius (geofence), selfie saat check-in, serta dashboard untuk rekap, riwayat, laporan CSV, dan pantauan kehadiran.

## 2. Tech Stack & Environment

- Next.js `16.4.2` (App Router), React/React DOM `19.3.0`, TypeScript `^5`.
- Tailwind CSS `^4` dengan `@tailwindcss/turbopack`; ESLint `^9` dan `eslint-config-next`.
- Supabase JS `^2.118.0` dan `@supabase/ssr ^0.12.7` untuk Auth, database, dan Realtime.
- Tidak terlihat library UI, ikon, validasi schema, atau PWA pihak ketiga tambahan di `package.json`.

Variabel environment yang dirujuk kode (nama saja, tanpa value):

| Variabel | Penggunaan |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase pada client dan server. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Kunci publishable/anon pada client dan server; akses data browser bergantung pada RLS. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only, dipakai API undangan untuk mengelola invite dan membuat Auth user melalui Supabase Admin API. Jangan expose ke browser. |

Script: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`.

## 3. Arsitektur & Struktur Folder

- `app/`: App Router, UI, API dan auth routes.
  - `page.tsx`: landing/marketing page. CTA Masuk, Coba Gratis, dan Demo saat ini mengarah ke `/dashboard`.
  - `login/page.tsx`: login email/password dan registrasi Supabase Auth.
  - `layout.tsx`, `globals.css`: metadata/layout bahasa Indonesia, font, import Tailwind, serta prompt dan registrasi PWA.
  - `manifest.ts`, `icon.tsx`, `apple-icon.tsx`: manifest PWA dan ikon aplikasi PNG dinamis.
  - `dashboard/layout.tsx`: sidebar/navigasi dashboard dan shortcut undang karyawan.
  - `dashboard/page.tsx`: ringkasan kehadiran harian.
  - `dashboard/realtime/page.tsx`: pantauan harian via Supabase Realtime.
  - `dashboard/history/page.tsx`: maksimal 60 catatan absensi pengguna.
  - `dashboard/employees/page.tsx`: daftar karyawan aktif/nonaktif dan undangan pending; satu modal membuat undangan per karyawan, dengan salin/WhatsApp/batalkan. Karyawan aktif tetap dapat diedit/nonaktifkan.
  - `dashboard/locations/page.tsx`: CRUD lokasi/cabang dan geofence.
  - `dashboard/attendance/page.tsx`: form absensi utama; memuat lokasi perusahaan.
  - `dashboard/absen/page.tsx`: halaman uji coba absensi.
  - `dashboard/reports/page.tsx`: laporan dengan rentang tanggal/filter lokasi dan ekspor CSV.
  - `dashboard/settings/page.tsx`: ringkasan perusahaan serta deskripsi aturan yang berlaku.
  - `dashboard/settings/location/page.tsx`: redirect ke `/dashboard/locations`.
  - `dashboard/company/new/page.tsx`: buat perusahaan melalui RPC database.
  - `dashboard/profile/page.tsx`: tampilan profil statis/mock, bukan data profil aktual.
  - `api/invites/route.ts`: GET daftar undangan pending dan POST membuat undangan single-use 7 hari untuk owner/admin.
  - `api/invites/[token]/route.ts`: GET validasi publik beserta nama/email undangan dan nama perusahaan/lokasi; PATCH membatalkan undangan.
  - `api/invites/[token]/accept/route.ts`: POST publik mengklaim undangan, membuat akun karyawan, dan mengubah status menjadi accepted.
  - `join/[token]/page.tsx`: penerimaan personal, prefill identitas, pembuatan password sendiri, login otomatis, lalu redirect ke absensi.
  - `auth/callback/route.ts`: tukar auth code menjadi session.
  - `auth/signout/route.ts`: logout dan redirect ke login.
- `components/`: `CheckInForm.tsx` menangani GPS, kamera selfie, check-in/out; `InstallPwaPrompt.tsx` menangani pemasangan dan panduan browser; `Navbar.tsx` adalah navigasi sederhana dengan logout.
- `lib/`: `geofence.ts` menghitung jarak Haversine dan kecocokan radius; `company.ts` mengambil konteks membership aktif; `pwa.ts` menandai kesiapan prompt; `supabase/client.ts` dan `server.ts` membuat client Supabase.
- Root: `proxy.ts` memperbarui session, melindungi `/dashboard` serta `/login`, dan mengarahkan user terautentikasi dari `/` ke `/dashboard/attendance`; `_middleware.ts` juga berisi refresh session generik (periksa relevansi/konvensi Next saat refactor). `next.config.ts` memuat konfigurasi Turbopack dan opsi Next eksperimental. `public/sw.js` meng-cache shell dasar dan aset statis tanpa menyimpan request API/Supabase.
- `README.md` masih README starter Next.js, belum menjelaskan setup dan domain Tabsen.

## 4. Database Schema (Supabase)

Selain migration undangan baru, tidak ditemukan schema dump atau definisi policy untuk tabel aplikasi lainnya. Berikut tabel dan field yang terdeteksi dipakai kode; field opsional/variasi menunjukkan dukungan kompatibilitas pada beberapa bentuk schema.

| Tabel | Kolom yang terlihat dipakai | Fungsi/relasi teramati |
| --- | --- | --- |
| `companies` | `id`, `name` | Perusahaan; direlasikan dari `company_members.company_id` melalui relasi PostgREST. |
| `company_members` | `id` (dipakai sebagai kandidat referensi), `company_id`, `user_id`, `role`, `is_active`, `created_at`; kemungkinan `location_id` atau `assigned_location_id` | Keanggotaan user pada perusahaan; role `owner`, `admin`, `employee`. Membership aktif tertua dipilih sebagai konteks aktif. |
| `company_invites` | `id`, `company_id`, `token`, `invited_name`, `invited_email`, `invited_phone`, `default_location_id`, `max_uses`, `used_count`, `expires_at`, `is_active`, `status`, `accepted_by`, `accepted_at`, `created_by`, `created_at` | Undangan per karyawan dengan lifecycle `pending` → `accepted` atau `revoked`. Invite baru single-use (`max_uses = 1`) dan berlaku 7 hari; RPC mengklaim pemakaian secara atomik. |
| `profiles` | `id` dan/atau `user_id`, `full_name` (fallback `name`/`display_name`), `email`, `company_id`, `role`, `location_id`; telepon dapat berupa `phone`/`phone_number`/`whatsapp` | Profil user. Beberapa kolom opsional dideteksi runtime; `location_id` bisa tidak tersedia. |
| `locations` | `id`, `company_id`, `branch_name`, `latitude`, `longitude`, `radius_meters`, `is_active`, `created_at` | Titik kerja/cabang; nilai `is_active` null dianggap aktif pada beberapa query. |
| `employee_locations` | `location_id`, `company_id`, `user_id`, `is_main`; relasi user dapat memakai `employee_id`, `user_id`, `company_member_id`, atau `member_id`; opsional `is_active` | Penugasan banyak lokasi untuk karyawan; route create menyimpan company/user dan menandai assignment pertama sebagai utama. Implementasi klien mencoba menemukan nama kolom relasi. |
| `attendances` | `id`, `company_id`, `user_id`, `location_id`, `date`, `check_in`, `check_out`, `check_in_lat`, `check_in_lng`, `late_minutes`, `status`; kolom lembur hanya dideteksi sebagai variasi | Satu record harian yang dibuat saat masuk dan diperbarui saat pulang. Query mencegah duplikasi check-in di UI. |

Supabase Auth juga menyimpan identitas login. Registrasi menyertakan metadata `business_name`, `full_name`, dan `role: admin`; pendaftaran invite membuat user dengan metadata `full_name`/`role: employee` dan mengonfirmasi email agar penerima dapat login otomatis. RPC `create_company_for_current_user(p_name)` digunakan untuk membuat perusahaan serta kemungkinan membership owner (implementasi fungsi tidak ada di repo).

Migration `supabase/migrations/20261207_company_invites.sql` menambahkan tabel `company_invites`, indeks, RLS, serta RPC claim/release. Migration `supabase/migrations/20261207_invite_lifecycle.sql` menambahkan identitas penerima dan status, membatasi claim ke status `pending`, dan menyediakan RPC `accept_company_invite` untuk mencatat `accepted_by`/`accepted_at`. RLS hanya memberi owner/admin aktif di perusahaan yang sama akses SELECT/INSERT dan UPDATE untuk kolom `is_active`; anon tidak mendapat akses langsung. Validasi, claim, dan penerimaan berjalan melalui API server dengan service-role key. Policy tabel aplikasi lainnya tetap perlu diverifikasi di Supabase. Tidak ditemukan upload/storage bucket: selfie diambil lewat `getUserMedia`, dijadikan data URL hanya dalam state browser dan tidak dikirim/disimpan. Koordinat check-in disimpan langsung ke `attendances`.

## 5. User Flow & Halaman Utama

1. Landing `/` memasarkan absensi GPS, selfie, dan dashboard. CTA sekarang menuju `/dashboard`; jika belum login, `proxy.ts` mengarahkan ke `/login`.
2. `/login` menyediakan login email/password atau registrasi. Registrasi membuat Auth user beserta metadata, lalu menuju setup lokasi bila session langsung tersedia; jika verifikasi email diperlukan, user diminta memeriksa inbox.
3. Perusahaan dibuat terpisah di `/dashboard/company/new` melalui RPC `create_company_for_current_user`. Halaman lokasi memberi tautan membuat perusahaan jika membership aktif belum ada.
4. Admin mengatur cabang di `/dashboard/locations`: ambil GPS browser atau masukkan koordinat, tentukan radius 10-500 meter, lalu simpan ke `locations`. Tidak ada pengaturan shift operasional yang berjalan.
5. Onboarding karyawan hanya melalui `/dashboard/employees` → **Undang Karyawan**. Owner/admin memasukkan nama, kontak email atau WhatsApp (opsional), serta lokasi kerja. Sistem membuat satu invite berstatus `pending`, single-use, berlaku 7 hari. Baris pending tampil di atas daftar karyawan dengan salin link, WhatsApp, dan Batalkan; endpoint pembuatan akun/password manual admin sudah dihapus.
6. Karyawan membuka `/join/[token]`, mendapat sapaan personal dari perusahaan, memastikan email, lalu membuat password sendiri. API memvalidasi dan mengklaim invite secara atomik, membuat Auth user, profil, `company_members` role `employee`, dan `employee_locations` bila ada lokasi default. Setelah seluruh proses sukses, status invite menjadi `accepted`, membership tampil sebagai karyawan aktif, browser login otomatis, menandai prompt PWA siap, lalu menuju `/dashboard/attendance`.
7. `/dashboard/attendance` (atau `/dashboard/absen`) meminta lokasi browser dan kamera. Untuk check-in, GPS harus masuk radius dan selfie wajib; record menyimpan user/perusahaan/lokasi/tanggal/waktu/koordinat. Check-out hanya mengisi `check_out` pada record hari itu.
8. Admin melihat ringkasan, realtime, riwayat, dan laporan. Laporan dapat difilter tanggal/lokasi dan diunduh CSV.
9. **PWA/Home Screen:** manifest menetapkan `/dashboard/attendance` sebagai start URL; ikon aplikasi dan Apple Touch Icon dibuat dinamis. Service worker menyimpan shell dasar/aset statis, melewatkan API dan request lintas-origin, sementara prompt instalasi muncul setelah setup perusahaan/lokasi, check-in pertama, atau pendaftaran via undangan.

## 6. Status Fitur & Catatan Teknis

**Tersedia di kode:** autentikasi Supabase; konteks membership perusahaan; pembuatan perusahaan via RPC; CRUD lokasi; undangan karyawan dengan status `pending`/`accepted`/`revoked`, pendaftaran mandiri dan assignment lokasi; edit/nonaktifkan karyawan aktif; check-in/out; dashboard, riwayat, laporan CSV; pembaruan realtime pada halaman pantauan. Halaman karyawan memperbarui status invite/anggota berkala dan saat kembali fokus.

**WIP / belum terimplementasi atau perlu konfirmasi:**

- Setup shift/jadwal dan kalkulasi keterlambatan: belum ada konfigurasi; check-in mengirim `late_minutes: 0`. `/dashboard/settings` hanya menjelaskan kondisi.
- Profil: halaman saat ini berisi data contoh statis dan shift contoh, bukan data Supabase.
- Undangan membuka WhatsApp dengan nomor tujuan bila tersedia; server tidak mengirim pesan dan invite tidak memiliki pengiriman email otomatis. Pendaftaran melalui link mengonfirmasi email lewat Supabase Admin agar login otomatis dapat dibuat setelah akun berhasil dibuat.
- PWA, install ke Home Screen, dan cache shell dasar: tersedia; data API/Supabase tidak dimasukkan ke cache.
- RLS/schema aktual: perlu dicocokkan dengan Supabase karena tidak ada migration atau policy definitions di repo.
- Landing menyertakan anchor harga/FAQ/blog/fitur; validasi bahwa semua konten targetnya tersedia perlu dilakukan pada UI aktual.

**Keputusan/perilaku teknis penting:**

- Geofence dihitung di browser memakai jarak Haversine; lokasi aktif perusahaan dipakai bila ada. Jika tidak ada lokasi yang diberikan, `CheckInForm` memakai fallback Kantor di Malang dengan radius 100 m. Validasi geofence tidak diulang di server, jadi bukan bukti lokasi anti-manipulasi.
- Geolocation meminta `enableHighAccuracy`, timeout 10 detik. Kamera memakai `getUserMedia` (kamera depan, ideal 640x480); selfie di-mirror saat capture, kualitas JPEG 0.9, stream dihentikan setelah capture/unmount.
- Attendance memakai tanggal lokal perangkat (`YYYY-MM-DD`), waktu disimpan ISO, dan tampilan waktu menggunakan `Asia/Jakarta`. Check-in duplikat dicegah oleh pemeriksaan aplikasi; constraint unik database tidak dapat dipastikan dari kode.
- Route create employee memeriksa user login, membership aktif dan role owner/admin, memvalidasi lokasi dalam perusahaan, lalu memakai service role untuk Auth dan tabel. Ia mencoba cleanup bila operasi database gagal.
- Realtime berlangganan perubahan `public.attendances` berdasarkan `company_id`; pastikan publikasi Realtime dan policy akses cocok di Supabase.
- Alur multi-company memilih membership aktif paling awal, bukan pemilih perusahaan eksplisit.