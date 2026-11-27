export enum UserRole { STUDENT = 'STUDENT', ADMIN = 'ADMIN' }
export enum UserStatus { PENDING = 'PENDING', ACTIVE = 'ACTIVE', SUSPENDED = 'SUSPENDED' }

export enum CompetitionLevel {
  SEKOLAH = 'SEKOLAH',
  KOTA_KABUPATEN = 'KOTA_KABUPATEN',
  PROVINSI = 'PROVINSI',
  NASIONAL = 'NASIONAL',
  INTERNASIONAL = 'INTERNASIONAL',
}
export enum CompetitionType { INDIVIDUAL = 'INDIVIDUAL', TEAM = 'TEAM' }
export enum CompetitionMode { ONLINE = 'ONLINE', OFFLINE = 'OFFLINE', HYBRID = 'HYBRID' }
export enum CompetitionStatus { DRAFT = 'DRAFT', PUBLISHED = 'PUBLISHED', ARCHIVED = 'ARCHIVED' }

export enum RegistrationStatus {
  INTERESTED = 'INTERESTED',
  REGISTERED = 'REGISTERED',
  PREPARING = 'PREPARING',
  PARTICIPATING = 'PARTICIPATING',
  FINISHED = 'FINISHED',
  WITHDRAWN = 'WITHDRAWN',
}

export enum TeamMemberRole { LEADER = 'LEADER', MEMBER = 'MEMBER' }
export enum TeamMemberStatus { INVITED = 'INVITED', ACCEPTED = 'ACCEPTED', DECLINED = 'DECLINED' }

export enum AchievementRank {
  JUARA_1 = 'JUARA_1',
  JUARA_2 = 'JUARA_2',
  JUARA_3 = 'JUARA_3',
  /** Harapan, finalis, peserta: dicatat di Passport, tanpa EXP */
  LAINNYA = 'LAINNYA',
}

export enum AchievementStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  SCREENING = 'SCREENING',
  NEEDS_REVISION = 'NEEDS_REVISION',
  PENDING_PHYSICAL_VERIFICATION = 'PENDING_PHYSICAL_VERIFICATION',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
}
export enum VerificationType { SCREENING = 'SCREENING', PHYSICAL = 'PHYSICAL' }
export enum VerificationDecision { APPROVED = 'APPROVED', REJECTED = 'REJECTED', REVISION = 'REVISION' }
export enum PointTransactionType { AWARD = 'AWARD', ADJUSTMENT = 'ADJUSTMENT' }
