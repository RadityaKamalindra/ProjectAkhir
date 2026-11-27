// Uji end-to-end API. Prasyarat: server berjalan di NODE_ENV=development dengan DB kosong + `npm run seed`, THROTTLE_DISABLED=true.
// Pemakaian: node scripts/api-e2e.mjs <path-log-server>   (kode aktivasi dibaca dari log mode dev)
import fs from 'node:fs';
const BASE = process.env.API_BASE || 'http://localhost:3000/api/v1';
const LOG = process.argv[2];
let pass = 0, fail = 0;
const ok = (name, cond, extra='') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + extra}`); };

async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form; else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(BASE + path, { method, headers, body: payload });
  let json = null; const text = await r.text(); try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lastCode = (email) => { const m = [...fs.readFileSync(LOG, 'utf8').matchAll(new RegExp(`Kode aktivasi untuk ${email.replace(/[.+]/g, '\\$&')}: (\\d{6})`, 'g'))]; return m.at(-1)?.[1]; };

async function activate(nis, email, password) {
  const r1 = await call('POST', '/auth/activate/request', { body: { nis, email } });
  await sleep(300);
  const code = lastCode(email);
  const r2 = await call('POST', '/auth/activate/confirm', { body: { nis, email, code, password } });
  return { r1, r2, code };
}
const login = async (email, password) => (await call('POST', '/auth/login', { body: { email, password } }));

// minimal valid PNG (1x1)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const fileForm = (buf, name, type) => { const f = new FormData(); f.append('file', new Blob([buf], { type }), name); return f; };

const E1 = 'demo_satu_34rpl@student.smktelkom-mlg.sch.id', E2 = 'demo_dua_34rpl@student.smktelkom-mlg.sch.id', E3 = 'demo_tiga_34tkj@student.smktelkom-mlg.sch.id';
const PW = 'PasswordKuat123';

// ---------------- AUTH
let r = await call('POST', '/auth/activate/request', { body: { nis: '000', email: E1 } });
ok('activation request with wrong NIS gives generic 200', r.status === 200 && /Jika NIS/.test(r.json?.data?.message ?? r.text), r.text);
r = await call('POST', '/auth/activate/request', { body: { nis: '900000001', email: 'x@gmail.com' } });
ok('non-school email gives same generic response', r.status === 200, r.text);
r = await call('POST', '/auth/activate/confirm', { body: { nis: '900000001', email: E1, code: '000000', password: PW } });
ok('confirm without requested code -> 400', r.status === 400, r.text);

const a1 = await activate('900000001', E1, PW);
ok('student1 activated', a1.r2.status === 201, a1.r2.text);
let rr = await call('POST', '/auth/activate/confirm', { body: { nis: '900000001', email: E1, code: a1.code, password: PW } });
ok('reusing activation code -> 400', rr.status === 400, rr.text);
const a2 = await activate('900000002', E2, PW);
ok('student2 activated', a2.r2.status === 201, a2.r2.text);
const a3 = await activate('900000003', E3, PW);
ok('student3 activated', a3.r2.status === 201, a3.r2.text);
r = await call('POST', '/auth/activate/confirm', { body: { nis: '900000003', email: E3, code: '123456', password: 'short' } });
ok('weak password rejected by validation -> 400', r.status === 400, r.text);

const L1 = (await login(E1, PW)).json.data, L2 = (await login(E2, PW)).json.data;
ok('student login returns tokens', !!L1?.accessToken && !!L1?.refreshToken, JSON.stringify(L1));
const adminL = await login('admin1@smktelkom-mlg.sch.id', 'AdminPassword123!');
const T_ADMIN = adminL.json.data.accessToken, T1 = L1.accessToken, T2 = L2.accessToken;
ok('admin login ok, role ADMIN', adminL.json.data.user.role === 'ADMIN');

r = await login(E1, 'wrong-password');
ok('wrong password -> 401', r.status === 401, r.text);
r = await call('GET', '/auth/me');
ok('no token -> 401', r.status === 401);
r = await call('GET', '/auth/me', { token: 'garbage.token.value' });
ok('garbage token -> 401', r.status === 401);

// lockout on student3
for (let i = 0; i < 5; i++) await login(E3, 'bad-bad-bad');
r = await login(E3, PW);
ok('account locked after 5 failed logins (429, even with correct password)', r.status === 429, r.text);

// refresh rotation
const rf1 = await call('POST', '/auth/refresh', { body: { refreshToken: L2.refreshToken } });
ok('refresh works', rf1.status === 200 && !!rf1.json?.data?.refreshToken, rf1.text);
const replay = await call('POST', '/auth/refresh', { body: { refreshToken: L2.refreshToken } });
ok('old refresh token replay -> 401', replay.status === 401);
const afterReplay = await call('POST', '/auth/refresh', { body: { refreshToken: rf1.json.data.refreshToken } });
ok('replay revokes whole token family (new token dead too)', afterReplay.status === 401);
const L2b = (await login(E2, PW)).json.data; const T2b = L2b.accessToken;

// ---------------- AUTHZ
r = await call('GET', '/admin/allowlist', { token: T1 });
ok('student cannot access admin endpoint -> 403', r.status === 403, r.text);
r = await call('POST', '/competitions', { token: T1, body: {} });
ok('student cannot create competition -> 403', r.status === 403);
r = await call('GET', '/students/me', { token: T_ADMIN });
ok('admin has no student profile endpoint access -> 403', r.status === 403);
r = await call('PATCH', '/students/me', { token: T1, body: { role: 'ADMIN', totalExp: 99999 } });
ok('mass assignment (role/totalExp) rejected -> 400', r.status === 400, r.text);
r = await call('PATCH', '/students/me', { token: T1, body: { nickname: 'Satu', bio: 'Suka coding' } });
ok('profile update ok', r.status === 200 && r.json.data.nickname === 'Satu', r.text);
r = await call('GET', '/students/me', { token: T1 });
ok('totalExp still 0 after attack', r.json.data.totalExp === 0 && r.json.data.passwordHash === undefined);

// ---------------- CATALOG
const cats = (await call('GET', '/categories', { token: T1 })).json.data;
ok('categories seeded', cats.length >= 7);
r = await call('PUT', '/students/me/interests', { token: T1, body: { interests: [{ categoryId: cats.find(c => c.name === 'Informatika').id, weight: 5 }, { categoryId: cats.find(c => c.name === 'Data Science').id, weight: 4 }] } });
ok('set interests', r.status === 200 && r.json.data.length === 2, r.text);
r = await call('GET', '/competitions?limit=50', { token: T1 });
const comps = r.json.data;
ok('competitions list paginated with meta', r.status === 200 && r.json.meta?.total >= 4 && Array.isArray(comps), r.text.slice(0, 200));
const web = comps.find(c => c.title.startsWith('Lomba Web')), hack = comps.find(c => c.title.startsWith('Hackathon'));
r = await call('GET', '/competitions?q=%25&limit=5', { token: T1 });
ok('LIKE wildcard in search is escaped (no match-all)', r.json.meta.total === 0, JSON.stringify(r.json.meta));
r = await call('GET', '/competitions?level=KOTA_KABUPATEN&mode=OFFLINE&openOnly=true', { token: T1 });
ok('filters (level+mode+openOnly)', r.json.data.length === 1 && r.json.data[0].labels.includes('Admin Reviewed'), r.text.slice(0, 300));
r = await call('GET', '/competitions/recommended', { token: T1 });
ok('recommendation returns scored list, top is Informatics/DS interest', r.status === 200 && r.json.data[0].score >= r.json.data.at(-1).score && /Web|Hackathon/.test(r.json.data[0].competition.title), r.text.slice(0, 300));
r = await call('POST', '/competitions', { token: T_ADMIN, body: { categoryId: cats[0].id, title: 'Draft Comp', description: 'x', organizer: 'o', competitionLevel: 'SEKOLAH', competitionType: 'INDIVIDUAL', mode: 'ONLINE', registrationUrl: 'javascript:alert(1)', registrationDeadline: new Date(Date.now() + 86400000).toISOString() } });
ok('registrationUrl javascript: scheme rejected -> 400', r.status === 400, r.text);
r = await call('POST', '/competitions', { token: T_ADMIN, body: { categoryId: cats[0].id, title: 'Draft Comp', description: 'x', organizer: 'o', competitionLevel: 'SEKOLAH', competitionType: 'INDIVIDUAL', mode: 'ONLINE', registrationUrl: 'https://example.com', registrationDeadline: new Date(Date.now() + 86400000).toISOString() } });
const draftId = r.json.data.id;
ok('admin creates DRAFT competition', r.status === 201 && r.json.data.status === 'DRAFT', r.text);
r = await call('GET', `/competitions/${draftId}`, { token: T1 });
ok('student cannot see DRAFT competition (404)', r.status === 404);
r = await call('DELETE', `/competitions/${draftId}`, { token: T_ADMIN });
ok('admin archives competition (soft delete)', r.status === 200 && r.json.data.status === 'ARCHIVED', r.text);

// bookmarks
r = await call('POST', '/saved-competitions', { token: T1, body: { competitionId: web.id } });
const savedId = r.json?.data?.id;
ok('bookmark created', r.status === 201, r.text);
r = await call('POST', '/saved-competitions', { token: T1, body: { competitionId: web.id } });
ok('duplicate bookmark -> 409', r.status === 409);
r = await call('DELETE', `/saved-competitions/${savedId}`, { token: T2b });
ok("cannot delete another student's bookmark (404)", r.status === 404);
r = await call('GET', '/competitions/deadlines/mine', { token: T1 });
ok('deadlines/mine lists saved competition', r.status === 200 && r.json.data.some(d => d.competitionId === web.id), r.text);

// tracker
r = await call('POST', '/registrations', { token: T1, body: { competitionId: web.id } });
const regId = r.json?.data?.id;
ok('tracker created INTERESTED', r.status === 201 && r.json.data.status === 'INTERESTED', r.text);
r = await call('PATCH', `/registrations/${regId}/status`, { token: T1, body: { status: 'FINISHED' } });
ok('invalid status transition INTERESTED->FINISHED -> 422', r.status === 422, r.text);
r = await call('PATCH', `/registrations/${regId}/status`, { token: T1, body: { status: 'REGISTERED' } });
ok('valid transition to REGISTERED sets registeredAt', r.status === 200 && !!r.json.data.registeredAt, r.text);
r = await call('GET', `/registrations/${regId}`, { token: T2b });
ok("BOLA: other student's tracker -> 404", r.status === 404);
r = await call('GET', `/registrations/${regId}`, { token: T1 });
ok('tracker history recorded (2 entries)', r.json.data.history.length === 2, r.text);
r = await call('POST', '/registrations', { token: T1, body: { competitionId: hack.id } });
ok('team competition tracker without teamId -> 400', r.status === 400, r.text);

// ---------------- TEAMS
r = await call('POST', '/teams', { token: T1, body: { competitionId: web.id, name: 'X' } });
ok('team for INDIVIDUAL competition -> 400', r.status === 400);
r = await call('POST', '/teams', { token: T1, body: { competitionId: hack.id, name: 'Tim Garuda' } });
const teamId = r.json?.data?.id;
ok('team created, creator is LEADER', r.status === 201 && r.json.data.members[0].role === 'LEADER', r.text);
r = await call('POST', `/teams/${teamId}/invite`, { token: T2b, body: { studentNumber: '900000001' } });
ok('non-member cannot invite (404)', r.status === 404);
r = await call('POST', `/teams/${teamId}/invite`, { token: T1, body: { studentNumber: '900000002' } });
ok('leader invites student2 by NIS', r.status === 201, r.text);
r = await call('POST', `/achievements`, { token: T1, body: { teamId, title: 'Test', rank: 'JUARA_1', achievementYear: 2026 } });
ok('team with <min accepted members cannot submit achievement -> 422', r.status === 422, r.text);
r = await call('POST', `/teams/${teamId}/respond`, { token: T2b, body: { accept: true } });
ok('student2 accepts invite', r.status === 200 && r.json.data.status === 'ACCEPTED', r.text);
r = await call('GET', `/teams/${teamId}`, { token: T2b });
ok('team view hides NIS/email', r.status === 200 && !/studentNumber|900000|@student/.test(r.text), r.text);
r = await call('POST', '/registrations', { token: T2b, body: { competitionId: hack.id, teamId } });
ok('accepted member can track team competition', r.status === 201, r.text);
r = await call('GET', '/notifications', { token: T2b });
ok('invitee got in-app notification', r.json.data.some(n => n.type === 'TEAM_INVITE'), r.text.slice(0, 200));

// ---------------- ACHIEVEMENT: individual
r = await call('POST', '/achievements', { token: T1, body: { competitionId: web.id, title: 'Juara 1 Web Dev Kota', rank: 'JUARA_1', achievementLevel: 'NASIONAL', achievementYear: 2026 } });
ok('claiming higher level than competition -> 422 (EXP inflation blocked)', r.status === 422, r.text);
r = await call('POST', '/achievements', { token: T1, body: { competitionId: web.id, title: 'Juara 1 Web Dev Kota', rank: 'JUARA_1', achievementYear: 2026, expAmount: 9999 } });
ok('client-supplied expAmount rejected -> 400', r.status === 400, r.text);
r = await call('POST', '/achievements', { token: T1, body: { competitionId: web.id, title: 'Juara 1 Web Dev Kota', rank: 'JUARA_1', achievementYear: 2026 } });
const ach = r.json?.data;
ok('achievement draft created; level forced from competition', r.status === 201 && ach.status === 'DRAFT' && ach.achievementLevel === 'KOTA_KABUPATEN', r.text);
r = await call('POST', '/achievements', { token: T1, body: { competitionId: web.id, title: 'Duplikat', rank: 'JUARA_1', achievementYear: 2026 } });
ok('duplicate submission for same competition -> 409', r.status === 409, r.text);
r = await call('POST', `/achievements/${ach.id}/submit`, { token: T1 });
ok('submit without file -> 422', r.status === 422, r.text);
r = await call('POST', `/achievements/${ach.id}/files`, { token: T1, form: fileForm(Buffer.from('MZ\x90\x00 fake exe'), 'virus.png', 'image/png') });
ok('exe disguised as .png rejected by magic-byte check -> 422', r.status === 422, r.text);
r = await call('POST', `/achievements/${ach.id}/files`, { token: T1, form: fileForm(Buffer.from('<svg onload=alert(1)></svg>'), 'x.svg', 'image/svg+xml') });
ok('SVG rejected -> 422', r.status === 422);
r = await call('POST', `/achievements/${ach.id}/files`, { token: T2b, form: fileForm(PNG, 'c.png', 'image/png') });
ok("other student cannot upload to my achievement (404)", r.status === 404);
r = await call('POST', `/achievements/${ach.id}/files`, { token: T1, form: fileForm(PNG, 'sertifikat.png', 'image/png') });
const fileId = r.json?.data?.id;
ok('valid PNG uploaded; storage path not leaked', r.status === 201 && !/storage|achievements\//.test(r.text), r.text);
r = await call('GET', `/achievements/${ach.id}`, { token: T2b });
ok('BOLA: other student reads my achievement -> 404', r.status === 404);
r = await call('GET', `/achievements/${ach.id}/files/${fileId}/download`, { token: T2b });
ok("BOLA: other student downloads my certificate -> 404", r.status === 404);
r = await fetch(`${BASE}/achievements/${ach.id}/files/${fileId}/download`, { headers: { Authorization: `Bearer ${T1}` } });
const dl = Buffer.from(await r.arrayBuffer());
ok('owner downloads own certificate (bytes match)', r.status === 200 && dl.equals(PNG), `status ${r.status}`);

r = await call('POST', `/admin/achievements/${ach.id}/approve`, { token: T_ADMIN, body: {} });
ok('approve while still DRAFT -> 409', r.status === 409, r.text);
r = await call('POST', `/achievements/${ach.id}/submit`, { token: T1 });
ok('submit ok -> SUBMITTED, message says EXP not given', r.status === 200 && r.json.data.status === 'SUBMITTED' && /EXP belum diberikan/.test(r.json.data.message), r.text);
r = await call('PATCH', `/achievements/${ach.id}`, { token: T1, body: { title: 'Ubah diam-diam' } });
ok('cannot edit after submit -> 409', r.status === 409);
r = await call('POST', `/admin/achievements/${ach.id}/approve`, { token: T1, body: {} });
ok('student cannot approve own achievement -> 403', r.status === 403, r.text);
r = await call('POST', `/admin/achievements/${ach.id}/approve`, { token: T_ADMIN, body: {} });
ok('approve before screening -> 409', r.status === 409, r.text);
r = await call('GET', '/admin/achievements/pending', { token: T_ADMIN });
ok('admin queue lists submission with NIS', r.status === 200 && r.json.data.some(x => x.id === ach.id && x.submitter.studentNumber === '900000001'), r.text.slice(0, 300));
r = await call('PATCH', `/admin/achievements/${ach.id}/screening`, { token: T_ADMIN, body: { decision: 'REJECTED' } });
ok('screening reject without notes -> 422', r.status === 422, r.text);
r = await call('PATCH', `/admin/achievements/${ach.id}/screening`, { token: T_ADMIN, body: { decision: 'APPROVED' } });
ok('screening APPROVED -> PENDING_PHYSICAL_VERIFICATION', r.status === 200 && r.json.data.status === 'PENDING_PHYSICAL_VERIFICATION', r.text);
let pts = await call('GET', '/students/me/points', { token: T1 });
ok('screening gives NO EXP', pts.json.data.totalExp === 0, pts.text);
r = await call('GET', '/notifications', { token: T1 });
ok('student notified about physical verification', r.json.data.some(n => /sertifikat asli/.test(n.message)), r.text.slice(0, 300));
r = await call('POST', `/admin/achievements/${ach.id}/approve`, { token: T_ADMIN, body: {} });
ok('approve without physical check recorded -> 422', r.status === 422, r.text);
r = await call('POST', `/admin/achievements/${ach.id}/physical-verification`, { token: T_ADMIN, body: { decision: 'APPROVED', notes: 'Sertifikat asli sesuai' } });
ok('physical verification recorded', r.status === 200, r.text);
pts = await call('GET', '/students/me/points', { token: T1 });
ok('physical check alone gives NO EXP', pts.json.data.totalExp === 0);
r = await call('POST', `/admin/achievements/${ach.id}/approve`, { token: T_ADMIN, body: {} });
ok('approve -> VERIFIED, 25 EXP (Kota, Juara 1)', r.status === 200 && r.json.data.status === 'VERIFIED' && r.json.data.expPerStudent === 25, r.text);
r = await call('POST', `/admin/achievements/${ach.id}/approve`, { token: T_ADMIN, body: {} });
ok('second approve -> 409 (no double EXP)', r.status === 409, r.text);
pts = await call('GET', '/students/me/points', { token: T1 });
ok('student EXP == 25 and ledger == cache', pts.json.data.totalExp === 25 && pts.json.data.ledgerTotal === 25, pts.text);
r = await call('GET', '/students/me/points/history', { token: T1 });
ok('EXP history has 1 AWARD transaction', r.json.data.length === 1 && r.json.data[0].amount === 25 && r.json.data[0].type === 'AWARD', r.text);
r = await call('GET', '/students/me/badges', { token: T1 });
ok('badge FIRST_ACHIEVEMENT earned', r.json.data.some(b => b.code === 'FIRST_ACHIEVEMENT'), r.text);

// ---------------- ACHIEVEMENT: team + concurrency
r = await call('POST', '/achievements', { token: T2b, body: { teamId, title: 'Hackathon', rank: 'JUARA_2', achievementYear: 2026 } });
ok('non-leader cannot submit team achievement -> 422', r.status === 422, r.text);
r = await call('POST', '/achievements', { token: T1, body: { teamId, title: 'Juara 2 Hackathon Data Science', rank: 'JUARA_2', achievementYear: 2026 } });
const tach = r.json?.data;
ok('team achievement draft: 2 members snapshot', r.status === 201 && tach.members.length === 2 && tach.achievementLevel === 'PROVINSI', r.text);
r = await call('DELETE', `/teams/${teamId}/members/${(await call('GET','/students/me',{token:T2b})).json.data.id}`, { token: T1 });
ok('team members locked once achievement exists -> 409', r.status === 409, r.text);
await call('POST', `/achievements/${tach.id}/files`, { token: T1, form: fileForm(PNG, 'tim.png', 'image/png') });
await call('POST', `/achievements/${tach.id}/submit`, { token: T1 });
await call('PATCH', `/admin/achievements/${tach.id}/screening`, { token: T_ADMIN, body: { decision: 'APPROVED' } });
r = await call('GET', `/admin/achievements/${tach.id}`, { token: T_ADMIN });
ok('admin detail flags duplicate certificate hash across achievements', r.json.data.possibleDuplicates.length >= 1, r.text.slice(0, 400));
await call('POST', `/admin/achievements/${tach.id}/physical-verification`, { token: T_ADMIN, body: { decision: 'APPROVED' } });
const par = await Promise.all(Array.from({ length: 6 }, () => call('POST', `/admin/achievements/${tach.id}/approve`, { token: T_ADMIN, body: {} })));
const codes = par.map(p => p.status).sort().join(',');
ok('6 parallel approves -> exactly one 200, rest 409', par.filter(p => p.status === 200).length === 1 && par.filter(p => p.status === 409).length === 5, codes);
const p1 = await call('GET', '/students/me/points', { token: T1 }), p2 = await call('GET', '/students/me/points', { token: T2b });
ok('team EXP: leader 25+40=65, member 40 (full per member, once)', p1.json.data.totalExp === 65 && p2.json.data.totalExp === 40, `${p1.json.data.totalExp}/${p2.json.data.totalExp}`);
ok('ledger equals cache for both', p1.json.data.ledgerTotal === 65 && p2.json.data.ledgerTotal === 40);

// rejection flow & revision
r = await call('POST', '/achievements', { token: T2b, body: { title: 'Lomba luar katalog', rank: 'JUARA_1', achievementLevel: 'SEKOLAH', achievementYear: 2026 } });
const x = r.json.data; ok('external (non-catalog) achievement draft requires/accepts level', r.status === 201, r.text);
await call('POST', `/achievements/${x.id}/files`, { token: T2b, form: fileForm(PNG, 'a.png', 'image/png') });
await call('POST', `/achievements/${x.id}/submit`, { token: T2b });
r = await call('POST', `/admin/achievements/${x.id}/reject`, { token: T_ADMIN, body: {} });
ok('reject without reason -> 400', r.status === 400, r.text);
r = await call('PATCH', `/admin/achievements/${x.id}/screening`, { token: T_ADMIN, body: { decision: 'REVISION', notes: 'Foto sertifikat buram' } });
ok('screening REVISION -> NEEDS_REVISION', r.json.data.status === 'NEEDS_REVISION', r.text);
r = await call('PATCH', `/achievements/${x.id}`, { token: T2b, body: { title: 'Lomba luar katalog (diperbaiki)' } });
ok('student can edit after revision request', r.status === 200, r.text);
await call('POST', `/achievements/${x.id}/submit`, { token: T2b });
r = await call('POST', `/admin/achievements/${x.id}/reject`, { token: T_ADMIN, body: { reason: 'Sertifikat tidak sesuai' } });
ok('reject with reason -> REJECTED', r.json.data.status === 'REJECTED', r.text);
r = await call('GET', `/achievements/${x.id}`, { token: T2b });
ok('student sees rejection reason, no verifier identity', r.json.data.reviewNote === 'Sertifikat tidak sesuai' && !/verifier/i.test(r.text), r.text.slice(0, 300));

// ---------------- gamification, public
r = await call('GET', '/leaderboard', { token: T2b });
ok('leaderboard: rank 1 = leader (65), me = student2 rank 2, no NIS/email', r.json.data[0].totalExp === 65 && r.json.meta.me.rank === 2 && !/900000|@student/.test(r.text), r.text.slice(0, 300));
r = await call('GET', '/leaderboard');
ok('leaderboard requires login', r.status === 401);
r = await call('GET', '/admin/point-rules', { token: T_ADMIN });
ok('admin sees 15 EXP rules', r.json.data.length === 15, String(r.json.data?.length));
r = await call('POST', '/admin/point-rules', { token: T_ADMIN, body: { competitionLevel: 'SEKOLAH', achievementRank: 'JUARA_1', expAmount: 11 } });
ok('duplicate point rule -> 409', r.status === 409, r.text);
r = await call('GET', '/public/passport/doesnotexist1');
ok('unknown public passport -> 404', r.status === 404);
r = await call('PATCH', '/students/me/visibility', { token: T1, body: { isPublic: true } });
const slug = r.json.data.publicSlug;
ok('student opts in to public passport (random slug)', r.status === 200 && slug.length >= 12 && !/satu|demo|900000/i.test(slug), r.text);
r = await call('GET', `/public/passport/${slug}`);
ok('public passport shows verified achievements only, no PII', r.status === 200 && r.json.data.achievements.length === 2 && !/900000|@student|storage|fileId|certificate/i.test(r.text) && r.json.data.displayName === 'Satu', r.text.slice(0, 500));
await call('PATCH', '/students/me/visibility', { token: T1, body: { isPublic: false } });
r = await call('GET', `/public/passport/${slug}`);
ok('after opt-out passport -> 404', r.status === 404);

// admin: audit, suspend
r = await call('GET', '/admin/audit-logs?limit=50', { token: T_ADMIN });
const actions = new Set(r.json.data.map(a => a.action));
ok('audit log has key actions', ['ACHIEVEMENT_VERIFIED', 'EXP_AWARDED', 'ACHIEVEMENT_PHYSICAL_CHECKED', 'LOGIN_FAILED'].every(a => actions.has(a)) || ['ACHIEVEMENT_VERIFIED','EXP_AWARDED'].every(a => actions.has(a)), [...actions].join(','));
ok('audit log leaks no secrets', !/password|refreshToken|accessToken|"code"/i.test(JSON.stringify(r.json.data)));
const st = (await call('GET', '/admin/students', { token: T_ADMIN })).json.data.find(s => s.studentNumber === '900000002');
r = await call('PATCH', `/admin/students/${st.id}/status`, { token: T_ADMIN, body: { status: 'SUSPENDED' } });
ok('admin suspends student', r.status === 200, r.text);
r = await call('GET', '/students/me', { token: T2b });
ok('suspended student loses access immediately (401)', r.status === 401, r.text);
r = await login(E2, PW);
ok('suspended student cannot login (403)', r.status === 403, r.text);
r = await call('POST', '/auth/refresh', { body: { refreshToken: L2b.refreshToken } });
ok('suspended student refresh token revoked (401)', r.status === 401, r.text);

// ---------------- misc hardening
r = await call('GET', '/competitions/not-a-uuid', { token: T1 });
ok('invalid UUID -> 400', r.status === 400, r.text);
r = await call('GET', '/competitions?page=0&limit=1000', { token: T1 });
ok('pagination bounds validated -> 400', r.status === 400, r.text);
r = await call('POST', '/auth/login', { body: '{bad json' });
ok('error format consistent', r.json?.success === false && typeof r.json?.statusCode === 'number' && !!r.json?.error, r.text);
r = await call('GET', '/auth/me', { token: T1 });
const pj = JSON.stringify(r.json);
ok('/auth/me leaks no password hash', !/hash/i.test(pj), pj);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
