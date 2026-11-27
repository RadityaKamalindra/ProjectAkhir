# Daftar Endpoint CompeteHub API

Base URL: `http://localhost:3000/api/v1` · Swagger UI: `/docs` · OpenAPI JSON: [`openapi.json`](./openapi.json)

Total **69 endpoint**.

🔒 = butuh header `Authorization: Bearer <accessToken>` · 🌐 = publik

## Format respons

```json
// sukses
{ "success": true, "message": "OK", "data": {}, "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
// error
{ "success": false, "message": "...", "statusCode": 400, "error": "Bad Request" }
```

Kode status: 200/201 sukses · 400 validasi · 401 belum login/token salah · 403 role tidak cukup · 404 tidak ditemukan (juga untuk data milik orang lain) · 409 konflik status/duplikat · 413 file terlalu besar · 422 aturan bisnis dilanggar · 429 rate limit/akun terkunci.

## Admin - Audit

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/admin/audit-logs` | Melihat audit log (read-only) | 🔒 |

## Notifications

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/notifications` | Daftar notifikasi saya | 🔒 |
| `PATCH` | `/api/v1/api/v1/notifications/read-all` | Tandai semua notifikasi dibaca | 🔒 |
| `PATCH` | `/api/v1/api/v1/notifications/{id}/read` | Tandai satu notifikasi dibaca | 🔒 |

## Student

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/students/me` | Profil saya | 🔒 |
| `PATCH` | `/api/v1/api/v1/students/me` | Perbarui profil (nickname, bio, avatar) | 🔒 |
| `GET` | `/api/v1/api/v1/students/me/interests` | Minat saya | 🔒 |
| `PUT` | `/api/v1/api/v1/students/me/interests` | Ganti seluruh daftar minat | 🔒 |
| `PATCH` | `/api/v1/api/v1/students/me/visibility` | Aktif/nonaktifkan Passport publik (default privat) | 🔒 |
| `GET` | `/api/v1/api/v1/students/me/achievements` | Prestasi saya (alias dari /achievements/my) | 🔒 |

## Admin - Students

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `POST` | `/api/v1/api/v1/admin/allowlist/import` | Impor daftar siswa resmi (NIS + email sekolah). Data yang sudah ada dilewati. | 🔒 |
| `GET` | `/api/v1/api/v1/admin/allowlist` | Lihat allowlist | 🔒 |
| `GET` | `/api/v1/api/v1/admin/students` | Daftar akun siswa aktif | 🔒 |
| `PATCH` | `/api/v1/api/v1/admin/students/{id}/status` | Aktifkan / suspend akun siswa | 🔒 |

## Auth

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `POST` | `/api/v1/api/v1/auth/activate/request` | Minta kode aktivasi (NIS + email sekolah, dicocokkan dengan allowlist) | 🌐 |
| `POST` | `/api/v1/api/v1/auth/activate/confirm` | Konfirmasi kode dan buat password CompeteHub | 🌐 |
| `POST` | `/api/v1/api/v1/auth/login` | Login | 🌐 |
| `POST` | `/api/v1/api/v1/auth/refresh` | Tukar refresh token (rotasi: token lama langsung tidak berlaku) | 🌐 |
| `POST` | `/api/v1/api/v1/auth/logout` | Logout: mencabut sesi refresh token | 🌐 |
| `GET` | `/api/v1/api/v1/auth/me` | Informasi akun aktif | 🔒 |

## Categories

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/categories` | Daftar kategori | 🔒 |
| `POST` | `/api/v1/api/v1/categories` | Buat kategori (Admin) | 🔒 |
| `PATCH` | `/api/v1/api/v1/categories/{id}` | Ubah kategori (Admin) | 🔒 |
| `DELETE` | `/api/v1/api/v1/categories/{id}` | Hapus kategori (ditolak jika masih dipakai kompetisi) | 🔒 |

## Competitions

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/competitions` | Daftar kompetisi (pagination + filter). Siswa hanya melihat PUBLISHED. | 🔒 |
| `POST` | `/api/v1/api/v1/competitions` | Buat kompetisi (Admin) | 🔒 |
| `GET` | `/api/v1/api/v1/competitions/recommended` | Rekomendasi kompetisi (Weighted Matching Score) | 🔒 |
| `GET` | `/api/v1/api/v1/competitions/deadlines/mine` | Deadline mendatang dari kompetisi yang saya simpan/lacak (penanda H-7/H-3/H-1) | 🔒 |
| `GET` | `/api/v1/api/v1/competitions/{id}` | Detail kompetisi | 🔒 |
| `PATCH` | `/api/v1/api/v1/competitions/{id}` | Perbarui kompetisi (Admin) | 🔒 |
| `DELETE` | `/api/v1/api/v1/competitions/{id}` | Arsipkan kompetisi (soft delete, data tidak dihapus) | 🔒 |

## Saved Competitions

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `POST` | `/api/v1/api/v1/saved-competitions` | Simpan kompetisi | 🔒 |
| `GET` | `/api/v1/api/v1/saved-competitions` | Daftar bookmark saya | 🔒 |
| `DELETE` | `/api/v1/api/v1/saved-competitions/{id}` | Hapus bookmark | 🔒 |

## Teams

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `POST` | `/api/v1/api/v1/teams` | Buat tim untuk kompetisi bertipe TEAM (pembuat = ketua) | 🔒 |
| `GET` | `/api/v1/api/v1/teams/my` | Tim dan undangan saya | 🔒 |
| `GET` | `/api/v1/api/v1/teams/{id}` | Detail tim (hanya anggota/undangan) | 🔒 |
| `DELETE` | `/api/v1/api/v1/teams/{id}` | Hapus tim (ketua) | 🔒 |
| `POST` | `/api/v1/api/v1/teams/{id}/invite` | Undang anggota via NIS (ketua) | 🔒 |
| `POST` | `/api/v1/api/v1/teams/{id}/respond` | Terima / tolak undangan | 🔒 |
| `DELETE` | `/api/v1/api/v1/teams/{id}/members/{studentId}` | Keluarkan anggota (ketua) atau keluar sendiri | 🔒 |

## Registration Tracker

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `POST` | `/api/v1/api/v1/registrations` | Mulai melacak kompetisi (status awal INTERESTED). Pendaftaran resmi tetap di website penyelenggara. | 🔒 |
| `GET` | `/api/v1/api/v1/registrations/my` | Tracker saya | 🔒 |
| `GET` | `/api/v1/api/v1/registrations/{id}` | Detail tracker + riwayat status (pemilik) | 🔒 |
| `PATCH` | `/api/v1/api/v1/registrations/{id}/status` | Ubah status partisipasi (pencatatan mandiri siswa) | 🔒 |

## Admin - Registrations

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/admin/registrations` | Pantau partisipasi siswa | 🔒 |

## Achievements

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `POST` | `/api/v1/api/v1/achievements` | Buat draft prestasi (untuk tim: ketua yang mengajukan, anggota diambil dari tim sah) | 🔒 |
| `GET` | `/api/v1/api/v1/achievements/my` | Pengajuan prestasi saya | 🔒 |
| `GET` | `/api/v1/api/v1/achievements/{id}` | Detail pengajuan (anggota prestasi atau Admin) | 🔒 |
| `PATCH` | `/api/v1/api/v1/achievements/{id}` | Ubah draft / pengajuan yang diminta direvisi | 🔒 |
| `POST` | `/api/v1/api/v1/achievements/{id}/files` | Unggah bukti sertifikat (private storage) | 🔒 |
| `DELETE` | `/api/v1/api/v1/achievements/{id}/files/{fileId}` | Hapus file bukti (hanya saat draft / revisi) | 🔒 |
| `GET` | `/api/v1/api/v1/achievements/{id}/files/{fileId}/download` | Unduh file bukti: signed URL berumur pendek (Supabase) atau stream (lokal). Hanya anggota/Admin. | 🔒 |
| `POST` | `/api/v1/api/v1/achievements/{id}/submit` | Kirim pengajuan. Belum menghasilkan EXP. | 🔒 |

## Gamification

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/leaderboard` | Leaderboard EXP (butuh login; tanpa NIS/email) | 🔒 |
| `GET` | `/api/v1/api/v1/badges` | Daftar semua badge | 🔒 |
| `GET` | `/api/v1/api/v1/students/me/points` | EXP dan level saya | 🔒 |
| `GET` | `/api/v1/api/v1/students/me/points/history` | Riwayat EXP saya | 🔒 |
| `GET` | `/api/v1/api/v1/students/me/badges` | Badge milik saya | 🔒 |

## Admin - Point Rules

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/admin/point-rules` | Daftar aturan EXP | 🔒 |
| `POST` | `/api/v1/api/v1/admin/point-rules` | Buat aturan EXP | 🔒 |
| `PATCH` | `/api/v1/api/v1/admin/point-rules/{id}` | Ubah aturan EXP | 🔒 |

## Admin - Verification

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/admin/achievements/pending` | Antrean pengajuan (SUBMITTED / SCREENING / PENDING_PHYSICAL_VERIFICATION) | 🔒 |
| `GET` | `/api/v1/api/v1/admin/achievements/{id}` | Detail pengajuan untuk pemeriksa (termasuk peringatan hash file duplikat) | 🔒 |
| `PATCH` | `/api/v1/api/v1/admin/achievements/{id}/screening` | Pemeriksaan awal. APPROVED → PENDING_PHYSICAL_VERIFICATION. Tidak memberi EXP. | 🔒 |
| `POST` | `/api/v1/api/v1/admin/achievements/{id}/physical-verification` | Catat pemeriksaan sertifikat asli (identitas admin + waktu dicatat). Tidak memberi EXP. | 🔒 |
| `POST` | `/api/v1/api/v1/admin/achievements/{id}/approve` | Sahkan prestasi → VERIFIED, EXP dihitung server dalam satu transaksi | 🔒 |
| `POST` | `/api/v1/api/v1/admin/achievements/{id}/reject` | Tolak pengajuan (alasan wajib) | 🔒 |

## Public

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| `GET` | `/api/v1/api/v1/public/passport/{slug}` | Achievement Passport publik (opt-in siswa). Tanpa NIS, email, file sertifikat, atau prestasi belum VERIFIED. | 🌐 |
