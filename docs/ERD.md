# Rancangan Database (ERD) — CompeteHub

PostgreSQL (Supabase) · 22 tabel · semua primary key `uuid` · waktu `timestamptz`.
Skema dibuat TypeORM dari entity di `src/**/*.entity.ts`.

```mermaid
erDiagram
  users ||--o| students : "profil"
  users ||--o{ refresh_tokens : "sesi"
  users ||--o{ notifications : "menerima"
  users ||--o{ competitions : "dibuat admin"
  users ||--o{ achievement_verifications : "memeriksa"
  student_allowlist ||..o| users : "aktivasi (NIS+email)"

  categories ||--o{ competitions : "kategori"
  categories ||--o{ student_interests : ""
  students ||--o{ student_interests : "minat"

  students ||--o{ saved_competitions : "bookmark"
  competitions ||--o{ saved_competitions : ""

  competitions ||--o{ teams : "kompetisi TEAM"
  teams ||--o{ team_members : ""
  students ||--o{ team_members : ""

  students ||--o{ registrations : "tracker"
  competitions ||--o{ registrations : ""
  teams ||--o{ registrations : ""
  registrations ||--o{ registration_status_history : ""

  students ||--o{ achievements : "pengaju"
  competitions ||--o{ achievements : ""
  teams ||--o{ achievements : ""
  achievements ||--o{ achievement_members : "penerima"
  students ||--o{ achievement_members : ""
  achievements ||--o{ achievement_files : "bukti"
  achievements ||--o{ achievement_verifications : "riwayat"

  point_rules ||--o{ point_transactions : "aturan"
  achievements ||--o{ point_transactions : "sumber EXP"
  students ||--o{ point_transactions : "ledger"
  badges ||--o{ student_badges : ""
  students ||--o{ student_badges : ""

  users { uuid id PK
    string email UK
    string password_hash
    enum role "STUDENT|ADMIN"
    enum status "PENDING|ACTIVE|SUSPENDED"
    int failed_login_count
    timestamptz locked_until }
  student_allowlist { uuid id PK
    string nis UK
    string school_email UK
    string full_name
    string class_name
    string activation_code_hash
    timestamptz activated_at }
  students { uuid id PK
    uuid user_id FK,UK
    string student_number UK
    string full_name
    string class_name
    int total_exp "cache dari ledger"
    bool is_public
    string public_slug UK }
  competitions { uuid id PK
    uuid category_id FK
    string title
    enum competition_level
    enum competition_type "INDIVIDUAL|TEAM"
    int min_team_size
    int max_team_size
    enum mode
    string registration_url
    timestamptz registration_deadline
    enum status "DRAFT|PUBLISHED|ARCHIVED" }
  teams { uuid id PK
    uuid competition_id FK
    uuid leader_id FK
    string name }
  team_members { uuid id PK
    uuid team_id FK
    uuid student_id FK
    enum role "LEADER|MEMBER"
    enum status "INVITED|ACCEPTED|DECLINED" }
  registrations { uuid id PK
    uuid student_id FK
    uuid competition_id FK
    uuid team_id FK
    enum status "INTERESTED..FINISHED|WITHDRAWN" }
  achievements { uuid id PK
    uuid submitter_id FK
    uuid competition_id FK
    uuid team_id FK
    enum rank "JUARA_1|2|3|LAINNYA"
    enum achievement_level
    int achievement_year
    enum status "DRAFT..VERIFIED|REJECTED" }
  achievement_members { uuid achievement_id FK
    uuid student_id FK }
  achievement_files { uuid id PK
    uuid achievement_id FK
    text storage_path "private bucket"
    string mime_type
    string sha256_hash "deteksi duplikat" }
  achievement_verifications { uuid id PK
    uuid achievement_id FK
    uuid verifier_user_id FK
    enum verification_type "SCREENING|PHYSICAL"
    enum decision
    timestamptz inspected_at }
  point_rules { uuid id PK
    enum competition_level
    enum achievement_rank
    int exp_amount }
  point_transactions { uuid id PK
    uuid student_id FK
    uuid achievement_id FK
    uuid point_rule_id FK
    int amount
    enum transaction_type "AWARD|ADJUSTMENT" }
```

## Penjelasan tabel

| Kelompok | Tabel | Fungsi |
|---|---|---|
| Akun | `users`, `refresh_tokens`, `student_allowlist`, `students` | Aktivasi hanya untuk siswa yang ada di allowlist (NIS + email sekolah). Refresh token disimpan sebagai hash, dikelompokkan per `family_id` untuk deteksi pencurian token. |
| Katalog | `categories`, `competitions`, `saved_competitions`, `student_interests` | Kompetisi dikurasi admin. Bookmark dan minat dipakai untuk rekomendasi dan pengingat deadline. |
| Tim | `teams`, `team_members` | Kompetisi bertipe TEAM; undangan INVITED → ACCEPTED/DECLINED. |
| Tracker | `registrations`, `registration_status_history` | Catatan partisipasi mandiri. Pendaftaran resmi tetap di website penyelenggara. |
| Prestasi | `achievements`, `achievement_members`, `achievement_files`, `achievement_verifications` | `achievement_members` = siapa yang berhak atas prestasi (1 untuk individu, banyak untuk tim). Riwayat verifikasi mencatat admin pemeriksa dan waktunya. |
| Gamifikasi | `point_rules`, `point_transactions`, `badges`, `student_badges` | EXP dihitung server dari `point_rules`. `point_transactions` adalah ledger (sumber kebenaran). |
| Sistem | `notifications`, `audit_logs` | Notifikasi in-app; audit log append-only. |

## Constraint penting

| Constraint | Tujuan |
|---|---|
| `UNIQUE (student_id, competition_id)` di `registrations` | Satu siswa satu tracker per kompetisi |
| `UNIQUE (achievement_id, student_id)` di `achievement_members` | Tidak ada anggota ganda |
| Partial unique index `(achievement_id, student_id) WHERE transaction_type='AWARD'` | EXP prestasi hanya bisa diberikan sekali per siswa, walau approve dipanggil bersamaan |
| `UNIQUE (competition_level, achievement_rank)` di `point_rules` | Satu aturan per kombinasi |
| `CHECK (min_team_size <= max_team_size)`, `CHECK (exp_amount >= 0)` | Integritas data |
| Partial unique index `public_slug WHERE NOT NULL` | Slug Passport publik unik |
| FK `ON DELETE CASCADE/RESTRICT/SET NULL` | Data poin dan audit tidak ikut terhapus sembarangan |

## Alur status prestasi

```
DRAFT ─submit→ SUBMITTED ─screening→ PENDING_PHYSICAL_VERIFICATION ─pemeriksaan fisik + approve→ VERIFIED (EXP diberikan)
                    │                              │
                    ├─revisi→ NEEDS_REVISION ←─────┘      (siswa perbaiki → submit lagi)
                    └─tolak→ REJECTED
```
EXP hanya diberikan pada transisi menuju `VERIFIED`, di dalam satu transaksi database dengan row lock.
