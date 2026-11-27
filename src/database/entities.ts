import { User } from '../users/user.entity';
import { RefreshToken } from '../users/refresh-token.entity';
import { Student } from '../students/student.entity';
import { StudentAllowlist } from '../students/student-allowlist.entity';
import { StudentInterest } from '../students/student-interest.entity';
import { Category } from '../categories/category.entity';
import { Competition } from '../competitions/competition.entity';
import { SavedCompetition } from '../competitions/saved-competition.entity';
import { Team, TeamMember } from '../teams/team.entity';
import { Registration, RegistrationStatusHistory } from '../registrations/registration.entity';
import {
  Achievement,
  AchievementFile,
  AchievementMember,
  AchievementVerification,
} from '../achievements/achievement.entity';
import { Badge, PointRule, PointTransaction, StudentBadge } from '../gamification/gamification.entities';
import { Notification } from '../notifications/notification.entity';
import { AuditLog } from '../audit-logs/audit-log.entity';

export const ALL_ENTITIES = [
  User, RefreshToken, Student, StudentAllowlist, StudentInterest, Category,
  Competition, SavedCompetition, Team, TeamMember, Registration, RegistrationStatusHistory,
  Achievement, AchievementMember, AchievementFile, AchievementVerification,
  PointRule, PointTransaction, Badge, StudentBadge, Notification, AuditLog,
];
