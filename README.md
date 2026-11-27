# CompeteHub — Backend API

> **Discover. Compete. Grow.**
> Platform backend (REST API) untuk menemukan kompetisi, mencatat partisipasi, dan membangun *Achievement Passport* siswa SMK Telkom Malang dengan prestasi yang **terverifikasi**.

Stack: **NestJS 12 · TypeORM · PostgreSQL (Supabase) · JWT · Swagger** — Project Akhir Backend Development.

## 1. Latar belakang & tujuan

Informasi lomba tersebar di grup chat dan poster; deadline mudah terlewat; prestasi siswa dicatat manual sehingga sulit dicari dan dibuktikan. CompeteHub menyelesaikannya dengan:

- **Satu katalog kompetisi** yang dikurasi admin sekolah, dengan filter, rekomendasi, dan pengingat deadline.
- **Tracker partisipasi** (tertarik → terdaftar → persiapan → berlomba → selesai).
- **Verifikasi prestasi dua tahap** (screening berkas + pemeriksaan sertifikat asli) sebelum EXP diberikan, supaya Passport dan leaderboard dapat dipercaya.
- **Gamifikasi** (EXP, level, badge, leaderboard) dan **Passport publik** opsional tanpa data pribadi.

Pengguna: **Siswa** dan **Admin** (satu sisi admin; admin yang sama melakukan screening dan verifikasi fisik).

## 2. Fitur

| Area | Fitur |
|---|---|
| Akun | Aktivasi memakai **allowlist NIS Yayasan + email sekolah** + kode verifikasi; login JWT; refresh token rotation + deteksi replay; kunci akun setelah 5 gagal login |
| Katalog | CRUD kompetisi (admin), filter/cari/urut/pagination, bookmark, minat, rekomendasi (Weighted Matching Score), deadline H-7/H-3/H-1 |
| Tim | Kompetisi individu & tim, undangan via NIS, terima/tolak, anggota dikunci setelah ada pengajuan prestasi |
| Tracker | Status partisipasi dengan aturan transisi + riwayat |
| Prestasi | Draft → upload sertifikat (JPEG/PNG/PDF, divalidasi magic bytes, 5 MB, private storage) → submit → screening → verifikasi fisik → approve/reject/revisi |
| Gamifikasi | EXP dari tabel aturan (server-side), ledger transaksi, level, badge otomatis, leaderboard |
| Passport publik | Opt-in siswa, slug acak, hanya prestasi VERIFIED, tanpa NIS/email/file |
| Admin | Impor allowlist, kelola kategori & aturan EXP, antrean verifikasi (peringatan file duplikat via SHA-256), suspend siswa, audit log |
| Notifikasi | In-app (email/WhatsApp ditunda ke fase berikutnya) |

**Batasan yang disengaja:** CompeteHub tidak mendaftarkan siswa ke lomba. Pendaftaran resmi tetap di website penyelenggara; status "REGISTERED" adalah catatan mandiri siswa.

## 3. Aturan EXP

| Tingkat | Juara 1 | Juara 2 | Juara 3 |
|---|---|---|---|
| Sekolah | 10 | 8 | 6 |
| Kota/Kabupaten | 25 | 20 | 15 |
| Provinsi | 50 | 40 | 30 |
| Nasional | 100 | 80 | 60 |
| Internasional | 200 | 160 | 120 |

Peringkat lain (harapan, finalis) dicatat di Passport tanpa EXP. Prestasi tim: setiap anggota sah menerima EXP penuh. Level: 1 (0) · 2 (100) · 3 (250) · 4 (500) · 5 (1000). Nilai ini disimpan di tabel `point_rules` dan bisa diubah admin; angka awal wajib disetujui pihak sekolah.

## 4. Cara menjalankan

Prasyarat: Node.js ≥ 20, akun [Supabase](https://supabase.com).

```bash
git clone <url-repo-kamu> && cd competehub-backend
npm install
cp .env.example .env     # lalu isi nilainya (lihat di bawah)
npm run seed             # kategori, aturan EXP, badge, admin pertama, data contoh (dev)
npm run start:dev        # http://localhost:3000  ·  Swagger: http://localhost:3000/docs
```

**Konfigurasi Supabase**
1. Buat project → *Project Settings → Database → Connection string* → salin ke `DATABASE_URL`.
2. Untuk upload sertifikat: *Storage → New bucket* bernama `certificates` dengan **Public bucket dimatikan (private)**; isi `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY`. Tanpa ini, file disimpan lokal di `.private-uploads/` (hanya untuk uji coba).
3. `DB_SYNCHRONIZE=true` hanya untuk development. Untuk production gunakan migration (aplikasi menolak start jika `synchronize` aktif di production).

**Mode uji tanpa SMTP:** bila `SMTP_HOST` kosong, kode aktivasi dicetak di log server (hanya saat `NODE_ENV` bukan `production`).

**Menambah admin** (total rencana 3 akun): `npm run create-admin -- admin2@sekolah.sch.id "PasswordKuat123!"`

**Mencoba alur lengkap lewat Swagger** (`/docs`):
1. `POST /auth/activate/request` dengan NIS `900000001` + `demo_satu_34rpl@student.smktelkom-mlg.sch.id` → ambil kode dari log server → `POST /auth/activate/confirm`.
2. `POST /auth/login` → klik **Authorize** → tempel `accessToken`.
3. Siswa: `POST /achievements` → `POST /achievements/{id}/files` → `POST /achievements/{id}/submit`.
4. Login admin (`SEED_ADMIN_EMAIL`) → `PATCH /admin/achievements/{id}/screening` → `POST .../physical-verification` → `POST .../approve`.
5. Siswa: `GET /students/me/points`.

## 5. Dokumentasi

| Berkas | Isi |
|---|---|
| [`docs/ERD.md`](docs/ERD.md) | ERD (Mermaid), penjelasan tabel, constraint, alur status |
| [`docs/ENDPOINTS.md`](docs/ENDPOINTS.md) | Daftar 69 endpoint + format respons + kode status |
| [`docs/openapi.json`](docs/openapi.json) | Spesifikasi OpenAPI (juga di `/docs-json`) |
| [`docs/evidence/`](docs/evidence) | Bukti: `swagger-overview.png`, `erd.png`, `e2e-test-result.txt` |

## 6. Keamanan & kualitas

- **Validasi**: `class-validator` global (`whitelist` + `forbidNonWhitelisted`) → field tak dikenal (mis. `role`, `totalExp`, `expAmount`) ditolak 400.
- **Error handling**: satu filter global dengan format konsisten; error database dipetakan (duplikat → 409); detail internal tidak bocor.
- **Otorisasi**: guard global JWT + role; role dibaca ulang dari database (akun di-suspend langsung kehilangan akses). Akses ke data milik orang lain dijawab 404 (anti-IDOR).
- **EXP anti-curang**: dihitung server dari `point_rules`; hanya `approve` yang memberi EXP, dalam satu transaksi + row lock + partial unique index → tidak bisa ganda walau 6 request paralel (teruji).
- **Upload**: tipe dari magic bytes, nama file acak, bucket privat, unduhan lewat signed URL berumur pendek, semua akses dicatat.
- **Lainnya**: password argon2id, refresh token disimpan sebagai hash, rate limiting, helmet, CORS whitelist, audit log append-only.

## 7. Pengujian

`scripts/api-e2e.mjs` menjalankan **113 skenario** terhadap server nyata + PostgreSQL (aktivasi, lockout, rotasi token, RBAC, mass assignment, IDOR, upload berbahaya, alur verifikasi, EXP tim, race condition, passport publik, suspend). Hasil terakhir: **113 passed, 0 failed** ([bukti](docs/evidence/e2e-test-result.txt)).

```bash
THROTTLE_DISABLED=true NODE_ENV=development npm run start:dev > server.log &
node scripts/api-e2e.mjs server.log     # set API_BASE bila port bukan 3000
```

## 8. Keterbatasan & rencana lanjutan

- Belum ada migration; skema dibuat lewat `synchronize` (dev). Tambahkan migration sebelum production.
- MFA admin, email/WhatsApp, SSO Google Workspace sekolah, dan upload ke penyimpanan terintegrasi masuk fase berikutnya.
- Belum ada unit test per-service; pengujian saat ini berupa uji end-to-end API.
- Rekomendasi bersifat aturan sederhana, bukan jaminan kecocokan.

## 9. Struktur

```
src/
  auth/ users/ students/ categories/ competitions/ teams/ registrations/
  achievements/ verification/ gamification/ notifications/ audit-logs/ public/
  storage/ mail/ common/ (guards, filters, interceptors, enums) database/ (entities, seed)
```
