/* Jalankan: npm run create-admin -- admin2@sekolah.sch.id "PasswordKuat123!" */
import 'reflect-metadata';
import * as argon2 from 'argon2';
import { DataSource } from 'typeorm';
import { UserRole, UserStatus } from '../common/enums';
import { User } from '../users/user.entity';
import { buildDataSourceOptions } from './data-source';

try { (process as any).loadEnvFile?.(); } catch { /* optional */ }

async function main() {
  const [emailArg, password] = process.argv.slice(2);
  const email = (emailArg || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !password) throw new Error('Pemakaian: npm run create-admin -- <email> <password>');
  if (password.length < 12) throw new Error('Password admin minimal 12 karakter');
  const ds = new DataSource({ ...buildDataSourceOptions({ get: (k: string) => process.env[k] } as any), synchronize: false });
  await ds.initialize();
  const repo = ds.getRepository(User);
  if (await repo.exists({ where: { email } })) throw new Error('Email sudah terdaftar');
  const adminCount = await repo.count({ where: { role: UserRole.ADMIN } });
  await repo.save(repo.create({ email, passwordHash: await argon2.hash(password, { type: argon2.argon2id }), role: UserRole.ADMIN, status: UserStatus.ACTIVE }));
  console.log(`✔ Admin dibuat: ${email} (total admin sekarang ${adminCount + 1})`);
  await ds.destroy();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
