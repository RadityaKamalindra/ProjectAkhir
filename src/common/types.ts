import { UserRole } from './enums';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  /** null untuk admin */
  studentId: string | null;
}
