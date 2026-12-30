import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const PROJECT_ROOT = path.resolve(process.cwd());
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const SESSION_COOKIE_NAME = 'scholara_session';

const rawDbPath = process.env.DATABASE_PATH || path.join('data', 'scholara.db');
const dbPath = path.isAbsolute(rawDbPath)
  ? path.normalize(rawDbPath)
  : path.resolve(PROJECT_ROOT, rawDbPath);

if (!path.isAbsolute(rawDbPath) && !dbPath.startsWith(PROJECT_ROOT + path.sep)) {
  throw new Error('DATABASE_PATH must reside within the project directory.');
}

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// ---------------------------------------------------------------------------
// Database Schema
// ---------------------------------------------------------------------------
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('admin', 'student')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE,
    full_name TEXT NOT NULL,
    roll_number TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    department TEXT NOT NULL,
    semester INTEGER NOT NULL CHECK(semester >= 1 AND semester <= 12),
    phone TEXT NOT NULL,
    enrollment_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive', 'Graduated')),
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_code TEXT NOT NULL UNIQUE,
    course_title TEXT NOT NULL,
    instructor TEXT NOT NULL,
    department TEXT NOT NULL,
    credits INTEGER NOT NULL CHECK(credits >= 1 AND credits <= 6),
    semester INTEGER NOT NULL CHECK(semester >= 1 AND semester <= 12),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS course_enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(course_id, student_id),
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS course_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    attendance_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late')),
    created_at TEXT NOT NULL,
    UNIQUE(course_id, student_id, attendance_date),
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    attendance_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late')),
    created_at TEXT NOT NULL,
    UNIQUE(student_id, attendance_date),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS academic_courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    course_code TEXT NOT NULL,
    course_title TEXT NOT NULL,
    instructor TEXT NOT NULL,
    credits INTEGER NOT NULL,
    score REAL NOT NULL,
    grade TEXT NOT NULL,
    semester INTEGER NOT NULL,
    UNIQUE(student_id, course_code),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Academic',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    institution TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

// Safe migration if contact_messages existed before adding subject column
try {
  db.exec("ALTER TABLE contact_messages ADD COLUMN subject TEXT NOT NULL DEFAULT ''");
} catch {
  // Column already exists
}

// ---------------------------------------------------------------------------
// Security & Validation Helpers
// ---------------------------------------------------------------------------
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createSessionToken(userId: number, rememberDays = 7): string {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + rememberDays * 24 * 60 * 60 * 1000);
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, now.toISOString(), expires.toISOString());
  return token;
}

function cleanExpiredSessions(): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function setSessionCookie(res: Response, token: string, remember: boolean): void {
  const maxAge = remember ? 7 * 24 * 60 * 60 : undefined;
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  if (maxAge) attrs.push(`Max-Age=${maxAge}`);
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/.test(trimmed) && trimmed.length <= 180;
}

function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function scoreToGrade(score: number): string {
  if (score >= 93) return 'A';
  if (score >= 90) return 'A-';
  if (score >= 87) return 'B+';
  if (score >= 83) return 'B';
  if (score >= 80) return 'B-';
  if (score >= 75) return 'C+';
  if (score >= 70) return 'C';
  return 'C-';
}

function scoreToGpaPoints(score: number): number {
  if (score >= 93) return 4.0;
  if (score >= 90) return 3.7;
  if (score >= 87) return 3.3;
  if (score >= 83) return 3.0;
  if (score >= 80) return 2.7;
  if (score >= 75) return 2.3;
  if (score >= 70) return 2.0;
  return 1.7;
}

function calculatePercentage(attended: number, total: number): number {
  return total > 0 ? Math.round((attended / total) * 1000) / 10 : 0;
}

const VALID_ATT_STATUSES = new Set(['Present', 'Absent', 'Late']);

// ---------------------------------------------------------------------------
// Idempotent Demo Accounts, Courses & Course-Wise Attendance Seeding
// ---------------------------------------------------------------------------
function ensureUserAccount(name: string, email: string, password: string, role: 'admin' | 'student'): number {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail) as { id: number } | undefined;
  if (existing) return existing.id;

  const res = db
    .prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(name, normalizedEmail, hashPassword(password), role, new Date().toISOString());
  return Number(res.lastInsertRowid);
}

function seedDemoAndAcademicData(): void {
  const adminName = (process.env.DEMO_ADMIN_NAME || 'Zayed Zubair').trim();
  const adminEmail = (process.env.DEMO_ADMIN_EMAIL || 'zayedadmin@edu.pk').trim().toLowerCase();
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD || 'Admin@123';

  const studentDemoName = (process.env.DEMO_STUDENT_NAME || 'Ayesha Khan').trim();
  const studentDemoEmail = (process.env.DEMO_STUDENT_EMAIL || 'student@edu.pk').trim().toLowerCase();
  const studentDemoPassword = process.env.DEMO_STUDENT_PASSWORD || 'Student@123';

  // Safe idempotent migration: upgrade existing demo accounts and student emails to @edu.pk in-place
  // Preserves password hashes, roles, sessions, courses, enrollments, and attendance records.
  const migrateUserEmail = (oldEmail: string, newEmail: string) => {
    const oldRow = db.prepare('SELECT id FROM users WHERE email = ?').get(oldEmail) as { id: number } | undefined;
    const newRow = db.prepare('SELECT id FROM users WHERE email = ?').get(newEmail) as { id: number } | undefined;
    if (oldRow && !newRow) {
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(newEmail, oldRow.id);
    }
  };
  migrateUserEmail('zayedadmin@edu', adminEmail);
  migrateUserEmail('student@edu', studentDemoEmail);

  const migrateStudentEmail = (oldEmail: string, newEmail: string) => {
    const oldRow = db.prepare('SELECT id FROM students WHERE email = ?').get(oldEmail) as { id: number } | undefined;
    const newRow = db.prepare('SELECT id FROM students WHERE email = ?').get(newEmail) as { id: number } | undefined;
    if (oldRow && !newRow) {
      db.prepare('UPDATE students SET email = ? WHERE id = ?').run(newEmail, oldRow.id);
    }
  };
  migrateStudentEmail('student@edu', studentDemoEmail);

  // Upgrade any @imsciences.edu.pk / @ims.edu.pk / @ims.edu sample student emails to @edu.pk
  const legacyStuEmails = db
    .prepare("SELECT id, email FROM students WHERE email LIKE '%@imsciences.edu.pk' OR email LIKE '%@ims.edu.pk' OR email LIKE '%@ims.edu'")
    .all() as unknown as Array<{ id: number; email: string }>;
  for (const row of legacyStuEmails) {
    const localPart = row.email.split('@')[0];
    const nextEmail = `${localPart}@edu.pk`;
    const conflict = db.prepare('SELECT id FROM students WHERE email = ? AND id != ?').get(nextEmail, row.id);
    if (!conflict) {
      db.prepare('UPDATE students SET email = ? WHERE id = ?').run(nextEmail, row.id);
    }
  }

  ensureUserAccount(adminName, adminEmail, adminPassword, 'admin');
  const studentUserId = ensureUserAccount(studentDemoName, studentDemoEmail, studentDemoPassword, 'student');

  // Safe one-time migration: replace previous international placeholder sample data with Pakistani IMS-2026 cohort
  const hasLegacySample = Boolean(
    db
      .prepare("SELECT id FROM students WHERE email = 'daniel.lindholm@campus.edu' OR roll_number = 'CS-2026-001' LIMIT 1")
      .get()
  );
  if (hasLegacySample) {
    db.exec('DELETE FROM course_attendance; DELETE FROM course_enrollments; DELETE FROM academic_courses; DELETE FROM attendance; DELETE FROM courses; DELETE FROM students; DELETE FROM notifications;');
  }

  // Keep demo student user display name aligned with Ayesha Khan (never rename admin)
  const existingStudentUser = db.prepare('SELECT id, name FROM users WHERE id = ?').get(studentUserId) as { id: number; name: string } | undefined;
  if (existingStudentUser && existingStudentUser.name === 'Amina Farooq') {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(studentDemoName, studentUserId);
  }

  // Seed 40 balanced Pakistani students (20 boys, 20 girls) if empty
  const countRow = db.prepare('SELECT COUNT(*) as count FROM students').get() as { count: number };
  if (countRow.count === 0) {
    const seedStudents: Array<{
      user_id: number | null;
      full_name: string;
      roll_number: string;
      email: string;
      department: string;
      semester: number;
      phone: string;
      enrollment_date: string;
      status: 'Active' | 'Inactive' | 'Graduated';
    }> = [
      { user_id: studentUserId, full_name: studentDemoName, roll_number: 'IMS-2026-001', email: studentDemoEmail, department: 'Computer Science', semester: 6, phone: '+92 300-555-0101', enrollment_date: '2024-09-02', status: 'Active' },
      { user_id: null, full_name: 'Muhammad Hamza', roll_number: 'IMS-2026-002', email: 'muhammad.hamza@edu.pk', department: 'Computer Science', semester: 6, phone: '+92 301-555-0102', enrollment_date: '2024-09-02', status: 'Active' },
      { user_id: null, full_name: 'Fatima Ahmed', roll_number: 'IMS-2026-003', email: 'fatima.ahmed@edu.pk', department: 'Software Engineering', semester: 6, phone: '+92 302-555-0103', enrollment_date: '2024-09-03', status: 'Active' },
      { user_id: null, full_name: 'Ahmed Raza', roll_number: 'IMS-2026-004', email: 'ahmed.raza@edu.pk', department: 'Data Science', semester: 6, phone: '+92 303-555-0104', enrollment_date: '2024-09-03', status: 'Active' },
      { user_id: null, full_name: 'Zainab Ali', roll_number: 'IMS-2026-005', email: 'zainab.ali@edu.pk', department: 'Cybersecurity', semester: 6, phone: '+92 304-555-0105', enrollment_date: '2024-09-04', status: 'Active' },
      { user_id: null, full_name: 'Ali Abbas', roll_number: 'IMS-2026-006', email: 'ali.abbas@edu.pk', department: 'Computer Science', semester: 6, phone: '+92 305-555-0106', enrollment_date: '2024-09-04', status: 'Active' },
      { user_id: null, full_name: 'Hira Shah', roll_number: 'IMS-2026-007', email: 'hira.shah@edu.pk', department: 'Software Engineering', semester: 5, phone: '+92 306-555-0107', enrollment_date: '2024-09-05', status: 'Active' },
      { user_id: null, full_name: 'Usman Tariq', roll_number: 'IMS-2026-008', email: 'usman.tariq@edu.pk', department: 'Data Science', semester: 5, phone: '+92 307-555-0108', enrollment_date: '2024-09-05', status: 'Active' },
      { user_id: null, full_name: 'Mahnoor Malik', roll_number: 'IMS-2026-009', email: 'mahnoor.malik@edu.pk', department: 'Information Technology', semester: 6, phone: '+92 308-555-0109', enrollment_date: '2024-09-06', status: 'Active' },
      { user_id: null, full_name: 'Hassan Ahmed', roll_number: 'IMS-2026-010', email: 'hassan.ahmed@edu.pk', department: 'Cybersecurity', semester: 6, phone: '+92 309-555-0110', enrollment_date: '2024-09-06', status: 'Active' },
      { user_id: null, full_name: 'Maryam Hassan', roll_number: 'IMS-2026-011', email: 'maryam.hassan@edu.pk', department: 'Computer Science', semester: 4, phone: '+92 310-555-0111', enrollment_date: '2025-01-13', status: 'Active' },
      { user_id: null, full_name: 'Bilal Hussain', roll_number: 'IMS-2026-012', email: 'bilal.hussain@edu.pk', department: 'Software Engineering', semester: 4, phone: '+92 311-555-0112', enrollment_date: '2025-01-13', status: 'Active' },
      { user_id: null, full_name: 'Eman Khan', roll_number: 'IMS-2026-013', email: 'eman.khan@edu.pk', department: 'Data Science', semester: 3, phone: '+92 312-555-0113', enrollment_date: '2025-09-01', status: 'Active' },
      { user_id: null, full_name: 'Saad Iqbal', roll_number: 'IMS-2026-014', email: 'saad.iqbal@edu.pk', department: 'Computer Science', semester: 7, phone: '+92 313-555-0114', enrollment_date: '2023-09-04', status: 'Active' },
      { user_id: null, full_name: 'Laiba Ahmad', roll_number: 'IMS-2026-015', email: 'laiba.ahmad@edu.pk', department: 'Cybersecurity', semester: 5, phone: '+92 314-555-0115', enrollment_date: '2024-09-09', status: 'Active' },
      { user_id: null, full_name: 'Abdullah Farooq', roll_number: 'IMS-2026-016', email: 'abdullah.farooq@edu.pk', department: 'Software Engineering', semester: 6, phone: '+92 315-555-0116', enrollment_date: '2024-09-09', status: 'Active' },
      { user_id: null, full_name: 'Noor Fatima', roll_number: 'IMS-2026-017', email: 'noor.fatima@edu.pk', department: 'Computer Science', semester: 2, phone: '+92 316-555-0117', enrollment_date: '2026-02-02', status: 'Active' },
      { user_id: null, full_name: 'Huzaifa Malik', roll_number: 'IMS-2026-018', email: 'huzaifa.malik@edu.pk', department: 'Information Technology', semester: 6, phone: '+92 317-555-0118', enrollment_date: '2024-09-10', status: 'Active' },
      { user_id: null, full_name: 'Alishba Ali', roll_number: 'IMS-2026-019', email: 'alishba.ali@edu.pk', department: 'Data Science', semester: 4, phone: '+92 318-555-0119', enrollment_date: '2025-01-15', status: 'Active' },
      { user_id: null, full_name: 'Daniyal Sheikh', roll_number: 'IMS-2026-020', email: 'daniyal.sheikh@edu.pk', department: 'Cybersecurity', semester: 3, phone: '+92 319-555-0120', enrollment_date: '2025-09-02', status: 'Active' },
      { user_id: null, full_name: 'Iqra Hussain', roll_number: 'IMS-2026-021', email: 'iqra.hussain@edu.pk', department: 'Software Engineering', semester: 5, phone: '+92 320-555-0121', enrollment_date: '2024-09-11', status: 'Active' },
      { user_id: null, full_name: 'Ibrahim Qureshi', roll_number: 'IMS-2026-022', email: 'ibrahim.qureshi@edu.pk', department: 'Computer Science', semester: 7, phone: '+92 321-555-0122', enrollment_date: '2023-09-05', status: 'Active' },
      { user_id: null, full_name: 'Sana Qureshi', roll_number: 'IMS-2026-023', email: 'sana.qureshi@edu.pk', department: 'Information Technology', semester: 6, phone: '+92 322-555-0123', enrollment_date: '2024-09-12', status: 'Active' },
      { user_id: null, full_name: 'Adeel Khan', roll_number: 'IMS-2026-024', email: 'adeel.khan@edu.pk', department: 'Data Science', semester: 6, phone: '+92 323-555-0124', enrollment_date: '2024-09-12', status: 'Active' },
      { user_id: null, full_name: 'Dua Siddiqui', roll_number: 'IMS-2026-025', email: 'dua.siddiqui@edu.pk', department: 'Computer Science', semester: 3, phone: '+92 324-555-0125', enrollment_date: '2025-09-03', status: 'Active' },
      { user_id: null, full_name: 'Fahad Mahmood', roll_number: 'IMS-2026-026', email: 'fahad.mahmood@edu.pk', department: 'Software Engineering', semester: 8, phone: '+92 325-555-0126', enrollment_date: '2023-01-16', status: 'Graduated' },
      { user_id: null, full_name: 'Anaya Sheikh', roll_number: 'IMS-2026-027', email: 'anaya.sheikh@edu.pk', department: 'Cybersecurity', semester: 2, phone: '+92 330-555-0127', enrollment_date: '2026-02-03', status: 'Active' },
      { user_id: null, full_name: 'Shahzaib Anwar', roll_number: 'IMS-2026-028', email: 'shahzaib.anwar@edu.pk', department: 'Computer Science', semester: 5, phone: '+92 331-555-0128', enrollment_date: '2024-09-14', status: 'Active' },
      { user_id: null, full_name: 'Komal Tariq', roll_number: 'IMS-2026-029', email: 'komal.tariq@edu.pk', department: 'Data Science', semester: 6, phone: '+92 332-555-0129', enrollment_date: '2024-09-14', status: 'Active' },
      { user_id: null, full_name: 'Salman Javed', roll_number: 'IMS-2026-030', email: 'salman.javed@edu.pk', department: 'Information Technology', semester: 4, phone: '+92 333-555-0130', enrollment_date: '2025-01-16', status: 'Inactive' },
      { user_id: null, full_name: 'Minal Raza', roll_number: 'IMS-2026-031', email: 'minal.raza@edu.pk', department: 'Software Engineering', semester: 1, phone: '+92 334-555-0131', enrollment_date: '2026-09-01', status: 'Active' },
      { user_id: null, full_name: 'Rayyan Aslam', roll_number: 'IMS-2026-032', email: 'rayyan.aslam@edu.pk', department: 'Computer Science', semester: 6, phone: '+92 335-555-0132', enrollment_date: '2024-09-16', status: 'Active' },
      { user_id: null, full_name: 'Rabia Aslam', roll_number: 'IMS-2026-033', email: 'rabia.aslam@edu.pk', department: 'Information Technology', semester: 7, phone: '+92 336-555-0133', enrollment_date: '2023-09-06', status: 'Active' },
      { user_id: null, full_name: 'Talha Siddiqui', roll_number: 'IMS-2026-034', email: 'talha.siddiqui@edu.pk', department: 'Cybersecurity', semester: 8, phone: '+92 340-555-0134', enrollment_date: '2023-01-18', status: 'Graduated' },
      { user_id: null, full_name: 'Amna Javed', roll_number: 'IMS-2026-035', email: 'amna.javed@edu.pk', department: 'Data Science', semester: 5, phone: '+92 341-555-0135', enrollment_date: '2024-09-16', status: 'Active' },
      { user_id: null, full_name: 'Waleed Akram', roll_number: 'IMS-2026-036', email: 'waleed.akram@edu.pk', department: 'Software Engineering', semester: 3, phone: '+92 342-555-0136', enrollment_date: '2025-09-04', status: 'Active' },
      { user_id: null, full_name: 'Mehwish Akram', roll_number: 'IMS-2026-037', email: 'mehwish.akram@edu.pk', department: 'Computer Science', semester: 4, phone: '+92 343-555-0137', enrollment_date: '2025-01-18', status: 'Inactive' },
      { user_id: null, full_name: 'Haris Nawaz', roll_number: 'IMS-2026-038', email: 'haris.nawaz@edu.pk', department: 'Data Science', semester: 7, phone: '+92 344-555-0138', enrollment_date: '2023-09-07', status: 'Active' },
      { user_id: null, full_name: 'Hareem Nawaz', roll_number: 'IMS-2026-039', email: 'hareem.nawaz@edu.pk', department: 'Cybersecurity', semester: 1, phone: '+92 345-555-0139', enrollment_date: '2026-09-02', status: 'Active' },
      { user_id: null, full_name: 'Arsalan Mirza', roll_number: 'IMS-2026-040', email: 'arsalan.mirza@edu.pk', department: 'Information Technology', semester: 8, phone: '+92 346-555-0140', enrollment_date: '2023-01-20', status: 'Graduated' },
    ];

    const insertStudent = db.prepare(`
      INSERT INTO students (user_id, full_name, roll_number, email, department, semester, phone, enrollment_date, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const studentIds: Array<{ id: number; status: string }> = [];
    for (let i = 0; i < seedStudents.length; i++) {
      const s = seedStudents[i];
      const createdAt = new Date(Date.now() - (seedStudents.length - i) * 24 * 60 * 60 * 1000).toISOString();
      const res = insertStudent.run(
        s.user_id, s.full_name, s.roll_number, s.email, s.department,
        s.semester, s.phone, s.enrollment_date, s.status, createdAt
      );
      studentIds.push({ id: Number(res.lastInsertRowid), status: s.status });
    }

    const insertAttendance = db.prepare(`
      INSERT OR IGNORE INTO attendance (student_id, attendance_date, status, created_at)
      VALUES (?, ?, ?, ?)
    `);
    const activeStudents = studentIds.filter((s) => s.status === 'Active');
    const now = new Date();
    for (let d = 13; d >= 0; d--) {
      const dayDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - d));
      const dateStr = dayDate.toISOString().slice(0, 10);
      for (let i = 0; i < activeStudents.length; i++) {
        const stu = activeStudents[i];
        const hash = (stu.id * 17 + d * 13 + i * 7) % 100;
        insertAttendance.run(stu.id, dateStr, hash < 14 ? 'Absent' : 'Present', new Date(dayDate.getTime() + 8 * 3600 * 1000).toISOString());
      }
    }
  } else {
    const existingDemoStu = db
      .prepare('SELECT id FROM students WHERE user_id = ? OR email = ?')
      .get(studentUserId, studentDemoEmail) as { id: number } | undefined;
    if (existingDemoStu) {
      db.prepare('UPDATE students SET user_id = ? WHERE id = ?').run(studentUserId, existingDemoStu.id);
    }
  }

  // Seed Courses, Enrollments & Course-Wise Attendance (idempotent)
  const courseCount = (db.prepare('SELECT COUNT(*) as c FROM courses').get() as { c: number }).c;
  if (courseCount === 0) {
    const nowIso = new Date().toISOString();
    const courseDefs = [
      { code: 'CS-304', title: 'Database Systems', instructor: 'Prof. Kenji Sato', dept: 'Computer Science', credits: 3, semester: 6, demoAbsentDays: [3, 14] as number[], demoLateDays: [8] as number[] },
      { code: 'CS-301', title: 'Cloud Computing', instructor: 'Prof. Imran Siddiqui', dept: 'Computer Science', credits: 4, semester: 6, demoAbsentDays: [2, 6, 11, 17] as number[], demoLateDays: [13] as number[] },
      { code: 'CS-312', title: 'Machine Learning', instructor: 'Prof. David Alvarez', dept: 'Data Science', credits: 3, semester: 6, demoAbsentDays: [15] as number[], demoLateDays: [5] as number[] },
      { code: 'CS-318', title: 'Distributed Systems', instructor: 'Dr. Helena Meyer', dept: 'Software Engineering', credits: 3, semester: 6, demoAbsentDays: [1, 9, 12] as number[], demoLateDays: [] as number[] },
      { code: 'CS-325', title: 'Software Security', instructor: 'Dr. Nadia Rahman', dept: 'Cybersecurity', credits: 3, semester: 6, demoAbsentDays: [4, 10] as number[], demoLateDays: [18] as number[] },
    ];

    const insertCourse = db.prepare(`
      INSERT INTO courses (course_code, course_title, instructor, department, credits, semester, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertEnrollment = db.prepare(`
      INSERT OR IGNORE INTO course_enrollments (course_id, student_id, created_at) VALUES (?, ?, ?)
    `);
    const insertCourseAtt = db.prepare(`
      INSERT OR IGNORE INTO course_attendance (course_id, student_id, attendance_date, status, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    const activeStudents = db
      .prepare("SELECT id, email FROM students WHERE status = 'Active' ORDER BY id ASC")
      .all() as unknown as Array<{ id: number; email: string }>;

    const today = new Date();
    for (let cIdx = 0; cIdx < courseDefs.length; cIdx++) {
      const c = courseDefs[cIdx];
      const res = insertCourse.run(c.code, c.title, c.instructor, c.dept, c.credits, c.semester, nowIso);
      const courseId = Number(res.lastInsertRowid);

      // Assign varied cohorts across all active Pakistani students so every course has a distinct roster
      const enrolled = activeStudents.filter((s, idx) => {
        if (s.email === studentDemoEmail) return true;
        return (idx + cIdx) % 5 !== 0 && (idx + cIdx * 2) % 3 !== 2;
      });
      for (const stu of enrolled) {
        insertEnrollment.run(courseId, stu.id, nowIso);

        // Generate 20 distinct class sessions per course
        for (let d = 19; d >= 0; d--) {
          const dt = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - d));
          const dateStr = dt.toISOString().slice(0, 10);
          let status: 'Present' | 'Absent' | 'Late' = 'Present';

          if (stu.email === studentDemoEmail) {
            if (c.demoAbsentDays.includes(d)) status = 'Absent';
            else if (c.demoLateDays.includes(d)) status = 'Late';
            else status = 'Present';
          } else {
            const h = (courseId * 23 + stu.id * 11 + d * 19) % 100;
            if (h < 12) status = 'Absent';
            else if (h < 20) status = 'Late';
            else status = 'Present';
          }
          insertCourseAtt.run(courseId, stu.id, dateStr, status, new Date(dt.getTime() + 9 * 3600 * 1000).toISOString());
        }
      }
    }
  }

  // Seed academic grades for demo student (Ayesha Khan)
  const demoStu = db.prepare('SELECT id FROM students WHERE user_id = ?').get(studentUserId) as { id: number } | undefined;
  if (demoStu) {
    const gc = (db.prepare('SELECT COUNT(*) as c FROM academic_courses WHERE student_id = ?').get(demoStu.id) as { c: number }).c;
    if (gc === 0) {
      const ins = db.prepare(`
        INSERT OR IGNORE INTO academic_courses (student_id, course_code, course_title, instructor, credits, score, grade, semester)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const grades = [
        { code: 'CS-301', title: 'Cloud Computing', instructor: 'Prof. Imran Siddiqui', credits: 4, score: 94, semester: 6 },
        { code: 'CS-304', title: 'Database Systems', instructor: 'Prof. Kenji Sato', credits: 3, score: 92, semester: 6 },
        { code: 'CS-312', title: 'Machine Learning', instructor: 'Prof. David Alvarez', credits: 3, score: 91, semester: 6 },
        { code: 'CS-318', title: 'Distributed Systems', instructor: 'Dr. Helena Meyer', credits: 3, score: 89, semester: 6 },
        { code: 'CS-325', title: 'Software Security', instructor: 'Dr. Nadia Rahman', credits: 3, score: 86, semester: 6 },
      ];
      for (const g of grades) {
        ins.run(demoStu.id, g.code, g.title, g.instructor, g.credits, g.score, scoreToGrade(g.score), g.semester);
      }
    }
  }

  // Seed notifications for demo student
  const nc = (db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ?').get(studentUserId) as { c: number }).c;
  if (nc === 0) {
    const insN = db.prepare(`
      INSERT INTO notifications (user_id, title, message, category, is_read, created_at)
      VALUES (?, ?, ?, ?, 0, ?)
    `);
    insN.run(
      studentUserId,
      'Course-Wise Attendance Now Live',
      'Track your Present, Late, and Absent records independently across all enrolled courses in your Student Portal.',
      'Attendance',
      new Date(Date.now() - 8 * 3600 * 1000).toISOString()
    );
    insN.run(
      studentUserId,
      'Cloud Computing Midterm Posted',
      'Your CS-301 midterm result (94% · Grade A) has been recorded.',
      'Grades',
      new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    );
    insN.run(
      studentUserId,
      'IMSciences Semester Feedback Open',
      'Submit course evaluations before Friday to keep academic reporting up to date.',
      'Announcement',
      new Date(Date.now() - 72 * 3600 * 1000).toISOString()
    );
  }
}

seedDemoAndAcademicData();

// ---------------------------------------------------------------------------
// Auth Middleware
// ---------------------------------------------------------------------------
interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'student';
  created_at: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  tokenHash?: string;
  usedCookie?: boolean;
}

function getAuthenticatedSession(req: Request): { user: AuthUser; tokenHash: string; usedCookie: boolean } | null {
  let rawToken = '';
  let usedCookie = false;

  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    rawToken = header.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      rawToken = cookies[SESSION_COOKIE_NAME];
      usedCookie = true;
    }
  }

  if (!rawToken || rawToken.length < 20) return null;

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as unknown as (AuthUser & { expires_at: string }) | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    tokenHash,
    usedCookie,
    user: { id: row.id, name: row.name, email: row.email, role: row.role, created_at: row.created_at },
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const auth = getAuthenticatedSession(req);
  if (!auth) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  if (auth.usedCookie && isMutation) {
    const requestedWith = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    let originMatches = false;
    if (origin && host) {
      try {
        originMatches = new URL(origin).host === host;
      } catch {
        originMatches = false;
      }
    }
    if (requestedWith !== 'SCHOLARA' && !originMatches) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
  }

  req.user = auth.user;
  req.tokenHash = auth.tokenHash;
  req.usedCookie = auth.usedCookie;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges are required for this action.' });
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Express Setup
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------------------------------------------------------------------------
// Health, Public Stats & Contact Endpoint
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  const check = db.prepare('SELECT 1 as ok').get() as { ok: number };
  res.json({ service: 'SCHOLARA', status: check.ok === 1 ? 'ok' : 'error', database: 'sqlite', timestamp: new Date().toISOString() });
});

app.get('/api/stats/public', (_req, res) => {
  const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  const courseAttCount = (db.prepare('SELECT COUNT(*) as c FROM course_attendance').get() as { c: number }).c;
  const departments = (db.prepare('SELECT COUNT(DISTINCT department) as c FROM students').get() as { c: number }).c;
  res.json({ totalStudents, attendanceRecords: courseAttCount, departments, modules: 3 });
});

app.post('/api/contact', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const institution = typeof req.body?.institution === 'string' ? req.body.institution.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (subject.length < 2 || subject.length > 150) {
    res.status(400).json({ error: 'Please enter a subject for your message.' });
    return;
  }
  if (message.length < 10 || message.length > 2000) {
    res.status(400).json({ error: 'Message must be between 10 and 2,000 characters.' });
    return;
  }

  db.prepare(
    'INSERT INTO contact_messages (name, email, subject, institution, message, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(name, email, subject, institution.slice(0, 140), message, new Date().toISOString());

  res.status(201).json({ message: 'Your message has been sent and recorded. Thank you for contacting SCHOLARA.' });
});

// ---------------------------------------------------------------------------
// Auth Routes
// ---------------------------------------------------------------------------
app.post('/api/auth/register', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const department = typeof req.body?.department === 'string' && req.body.department.trim()
    ? req.body.department.trim()
    : 'Computer Science';

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (confirmPassword && password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    res.status(409).json({ error: 'An account with this email address already exists.' });
    return;
  }

  const createdAt = new Date().toISOString();
  const userRes = db
    .prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(name, email, hashPassword(password), 'student', createdAt);
  const userId = Number(userRes.lastInsertRowid);

  const existingStu = db.prepare('SELECT id FROM students WHERE email = ?').get(email) as { id: number } | undefined;
  let studentId: number;
  if (existingStu) {
    db.prepare('UPDATE students SET user_id = ? WHERE id = ?').run(userId, existingStu.id);
    studentId = existingStu.id;
  } else {
    const rollCode = `IMS-2026-${String(100 + userId).padStart(3, '0')}`;
    const sRes = db
      .prepare(
        `INSERT INTO students (user_id, full_name, roll_number, email, department, semester, phone, enrollment_date, status, created_at)
         VALUES (?, ?, ?, ?, ?, 1, 'Not provided', ?, 'Active', ?)`
      )
      .run(userId, name, rollCode, email, department, todayISO(), createdAt);
    studentId = Number(sRes.lastInsertRowid);
  }

  // Enroll new student in first course by default? No, let admin assign courses cleanly; welcome notification explains it
  db.prepare(
    'INSERT INTO notifications (user_id, title, message, category, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)'
  ).run(userId, 'Welcome to SCHOLARA', 'Your student account is active. Enrolled courses and course-wise attendance will appear once assigned by your administrator.', 'Announcement', createdAt);

  // Also record starter presence entry in legacy attendance table
  db.prepare('INSERT OR IGNORE INTO attendance (student_id, attendance_date, status, created_at) VALUES (?, ?, ?, ?)').run(
    studentId, todayISO(), 'Present', createdAt
  );

  const token = createSessionToken(userId, 7);
  setSessionCookie(res, token, true);
  res.status(201).json({ token, user: { id: userId, name, email, role: 'student', created_at: createdAt } });
});

app.post('/api/auth/login', (req, res) => {
  cleanExpiredSessions();
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const remember = Boolean(req.body?.remember);

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = db
    .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
    .get(email) as unknown as (AuthUser & { password_hash: string }) | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }

  const token = createSessionToken(user.id, remember ? 14 : 1);
  setSessionCookie(res, token, remember);
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, created_at: user.created_at },
  });
});

app.post('/api/auth/logout', (req, res) => {
  const auth = getAuthenticatedSession(req);
  if (auth) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(auth.tokenHash);
  clearSessionCookie(res);
  res.json({ message: 'Signed out successfully.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.put('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : null;

  if (name.length < 2 || !isValidEmail(email)) {
    res.status(400).json({ error: 'Valid name and email are required.' });
    return;
  }
  if (db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, user.id)) {
    res.status(409).json({ error: 'That email address is already in use.' });
    return;
  }

  db.prepare('UPDATE users SET name = ?, email = ? WHERE id = ?').run(name, email, user.id);
  if (user.role === 'student') {
    if (phone !== null) {
      db.prepare('UPDATE students SET full_name = ?, email = ?, phone = ? WHERE user_id = ?').run(name, email, phone, user.id);
    } else {
      db.prepare('UPDATE students SET full_name = ?, email = ? WHERE user_id = ?').run(name, email, user.id);
    }
  }
  const updated = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(user.id) as unknown as AuthUser;
  res.json({ user: updated });
});

app.put('/api/auth/password', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!currentPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and an 8+ character new password are required.' });
    return;
  }
  const record = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string } | undefined;
  if (!record || !verifyPassword(currentPassword, record.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
  res.json({ message: 'Password updated successfully.' });
});

// ---------------------------------------------------------------------------
// Student Course-Wise Self-Service Portal Route (Strictly Own Records)
// ---------------------------------------------------------------------------
function getStudentCourseAttendanceBreakdown(studentId: number) {
  const enrolledCourses = db
    .prepare(
      `SELECT c.id, c.course_code, c.course_title, c.instructor, c.credits
       FROM course_enrollments e
       JOIN courses c ON c.id = e.course_id
       WHERE e.student_id = ?
       ORDER BY c.course_title ASC`
    )
    .all(studentId) as unknown as Array<{
    id: number;
    course_code: string;
    course_title: string;
    instructor: string;
    credits: number;
  }>;

  return enrolledCourses.map((c) => {
    const history = db
      .prepare(
        `SELECT id, attendance_date, status, created_at
         FROM course_attendance
         WHERE course_id = ? AND student_id = ?
         ORDER BY attendance_date DESC`
      )
      .all(c.id, studentId) as unknown as Array<{
      id: number;
      attendance_date: string;
      status: 'Present' | 'Absent' | 'Late';
      created_at: string;
    }>;

    const total = history.length;
    const present = history.filter((h) => h.status === 'Present').length;
    const late = history.filter((h) => h.status === 'Late').length;
    const absent = history.filter((h) => h.status === 'Absent').length;
    const attended = present + late;
    const missed = absent;
    const percentage = calculatePercentage(attended, total);

    return {
      course_id: c.id,
      course_code: c.course_code,
      course_title: c.course_title,
      instructor: c.instructor,
      credits: c.credits,
      total_classes: total,
      present,
      late,
      absent,
      attended,
      missed,
      percentage,
      history,
    };
  });
}

app.get('/api/student/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const profile = db
    .prepare('SELECT * FROM students WHERE user_id = ? OR LOWER(email) = ? LIMIT 1')
    .get(user.id, user.email.toLowerCase()) as unknown as Record<string, unknown> | undefined;

  if (!profile) {
    res.status(404).json({ error: 'No linked student profile was found for this account.' });
    return;
  }

  const studentId = Number(profile.id);
  const courses = db
    .prepare('SELECT * FROM academic_courses WHERE student_id = ? ORDER BY course_code ASC')
    .all(studentId) as unknown as Array<{
    id: number; course_code: string; course_title: string; instructor: string; credits: number; score: number; grade: string; semester: number;
  }>;

  const totalCredits = courses.reduce((acc, c) => acc + c.credits, 0);
  const averageScore = courses.length > 0 ? Math.round((courses.reduce((acc, c) => acc + c.score, 0) / courses.length) * 10) / 10 : 0;
  const weightedPoints = courses.reduce((acc, c) => acc + scoreToGpaPoints(c.score) * c.credits, 0);
  const gpa = totalCredits > 0 ? Math.round((weightedPoints / totalCredits) * 100) / 100 : 0;

  const courseAttendance = getStudentCourseAttendanceBreakdown(studentId);

  const notifications = db
    .prepare('SELECT id, title, message, category, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 15')
    .all(user.id) as unknown as Array<{ id: number; title: string; message: string; category: string; is_read: number; created_at: string }>;

  const recentCourseLogs = db
    .prepare(
      `SELECT ca.id, ca.attendance_date, ca.status, c.course_code, c.course_title
       FROM course_attendance ca
       JOIN courses c ON c.id = ca.course_id
       WHERE ca.student_id = ?
       ORDER BY ca.attendance_date DESC, ca.id DESC
       LIMIT 5`
    )
    .all(studentId) as unknown as Array<{ id: number; attendance_date: string; status: string; course_code: string; course_title: string }>;

  const recentActivity = [
    ...recentCourseLogs.map((l) => ({
      id: `ca-${l.id}`,
      type: 'attendance' as const,
      title: `${l.course_code}: ${l.status}`,
      detail: l.course_title,
      date: l.attendance_date,
    })),
    ...notifications.slice(0, 3).map((n) => ({
      id: `notif-${n.id}`,
      type: 'notification' as const,
      title: n.title,
      detail: n.category,
      date: n.created_at.slice(0, 10),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  res.json({
    profile,
    academic: { gpa, totalCredits, averageScore, completedCourses: courses.length, courses },
    courseAttendance,
    notifications,
    recentActivity,
  });
});

app.post('/api/student/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const notifId = Number(req.params.id);
  if (!Number.isInteger(notifId) || notifId <= 0) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(notifId, req.user!.id);
  res.json({ message: 'Notification marked as read.' });
});

// ---------------------------------------------------------------------------
// Admin-Only Course Management & Enrollments
// ---------------------------------------------------------------------------
app.get('/api/courses', requireAuth, requireAdmin, (_req, res) => {
  const courses = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id) as enrolled_count,
              (SELECT COUNT(DISTINCT ca.attendance_date) FROM course_attendance ca WHERE ca.course_id = c.id) as sessions_count
       FROM courses c
       ORDER BY c.course_code ASC`
    )
    .all();
  res.json({ courses });
});

app.post('/api/courses', requireAuth, requireAdmin, (req, res) => {
  const code = typeof req.body?.course_code === 'string' ? req.body.course_code.trim().toUpperCase() : '';
  const title = typeof req.body?.course_title === 'string' ? req.body.course_title.trim() : '';
  const instructor = typeof req.body?.instructor === 'string' ? req.body.instructor.trim() : '';
  const department = typeof req.body?.department === 'string' ? req.body.department.trim() : 'Computer Science';
  const credits = Number(req.body?.credits ?? 3);
  const semester = Number(req.body?.semester ?? 6);

  if (code.length < 2 || code.length > 20 || title.length < 2 || instructor.length < 2) {
    res.status(400).json({ error: 'Course code, title, and instructor are required.' });
    return;
  }
  if (!Number.isInteger(credits) || credits < 1 || credits > 6) {
    res.status(400).json({ error: 'Credits must be between 1 and 6.' });
    return;
  }
  if (!Number.isInteger(semester) || semester < 1 || semester > 12) {
    res.status(400).json({ error: 'Semester must be between 1 and 12.' });
    return;
  }
  if (db.prepare('SELECT id FROM courses WHERE course_code = ?').get(code)) {
    res.status(409).json({ error: `Course code "${code}" already exists.` });
    return;
  }

  const createdAt = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO courses (course_code, course_title, instructor, department, credits, semester, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(code, title, instructor, department, credits, semester, createdAt);
  const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ course });
});

app.put('/api/courses/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !db.prepare('SELECT id FROM courses WHERE id = ?').get(id)) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  const code = typeof req.body?.course_code === 'string' ? req.body.course_code.trim().toUpperCase() : '';
  const title = typeof req.body?.course_title === 'string' ? req.body.course_title.trim() : '';
  const instructor = typeof req.body?.instructor === 'string' ? req.body.instructor.trim() : '';
  const department = typeof req.body?.department === 'string' ? req.body.department.trim() : 'Computer Science';
  const credits = Number(req.body?.credits ?? 3);
  const semester = Number(req.body?.semester ?? 6);

  if (code.length < 2 || title.length < 2 || instructor.length < 2 || !Number.isInteger(credits) || !Number.isInteger(semester)) {
    res.status(400).json({ error: 'Invalid course details.' });
    return;
  }
  if (db.prepare('SELECT id FROM courses WHERE course_code = ? AND id != ?').get(code, id)) {
    res.status(409).json({ error: `Course code "${code}" is already in use.` });
    return;
  }

  db.prepare('UPDATE courses SET course_code = ?, course_title = ?, instructor = ?, department = ?, credits = ?, semester = ? WHERE id = ?').run(
    code, title, instructor, department, credits, semester, id
  );
  res.json({ course: db.prepare('SELECT * FROM courses WHERE id = ?').get(id) });
});

app.delete('/api/courses/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !db.prepare('SELECT id FROM courses WHERE id = ?').get(id)) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  res.json({ message: 'Course removed.' });
});

app.get('/api/courses/:id/enrollments', requireAuth, requireAdmin, (req, res) => {
  const courseId = Number(req.params.id);
  if (!Number.isInteger(courseId) || courseId <= 0 || !db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId)) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  const enrolled = db
    .prepare(
      `SELECT s.id, s.full_name, s.roll_number, s.email, s.department, s.semester, s.status
       FROM course_enrollments e JOIN students s ON s.id = e.student_id
       WHERE e.course_id = ? ORDER BY s.full_name ASC`
    )
    .all(courseId);
  const available = db
    .prepare(
      `SELECT s.id, s.full_name, s.roll_number, s.department, s.semester, s.status
       FROM students s
       WHERE s.id NOT IN (SELECT student_id FROM course_enrollments WHERE course_id = ?)
       ORDER BY s.full_name ASC`
    )
    .all(courseId);
  res.json({ enrolled, available });
});

app.post('/api/courses/:id/enrollments', requireAuth, requireAdmin, (req, res) => {
  const courseId = Number(req.params.id);
  const studentId = Number(req.body?.student_id);
  if (!Number.isInteger(courseId) || courseId <= 0 || !Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'Valid course ID and student ID are required.' });
    return;
  }
  if (!db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId) || !db.prepare('SELECT id FROM students WHERE id = ?').get(studentId)) {
    res.status(404).json({ error: 'Course or student not found.' });
    return;
  }
  db.prepare('INSERT OR IGNORE INTO course_enrollments (course_id, student_id, created_at) VALUES (?, ?, ?)').run(
    courseId, studentId, new Date().toISOString()
  );
  res.status(201).json({ message: 'Student assigned to course.' });
});

app.delete('/api/courses/:id/enrollments/:studentId', requireAuth, requireAdmin, (req, res) => {
  const courseId = Number(req.params.id);
  const studentId = Number(req.params.studentId);
  db.prepare('DELETE FROM course_enrollments WHERE course_id = ? AND student_id = ?').run(courseId, studentId);
  res.json({ message: 'Student removed from course.' });
});

// ---------------------------------------------------------------------------
// Admin-Only Course-Wise Attendance Endpoints
// ---------------------------------------------------------------------------
app.get('/api/attendance/courses', requireAuth, requireAdmin, (req, res) => {
  const courseId = Number(req.query.course_id);
  const studentId = Number(req.query.student_id);
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (Number.isInteger(courseId) && courseId > 0) {
    clauses.push('ca.course_id = ?');
    params.push(courseId);
  }
  if (Number.isInteger(studentId) && studentId > 0) {
    clauses.push('ca.student_id = ?');
    params.push(studentId);
  }
  if (date && isValidDateString(date)) {
    clauses.push('ca.attendance_date = ?');
    params.push(date);
  }
  if (VALID_ATT_STATUSES.has(status)) {
    clauses.push('ca.status = ?');
    params.push(status);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const records = db
    .prepare(
      `SELECT ca.id, ca.course_id, ca.student_id, ca.attendance_date, ca.status, ca.created_at,
              c.course_code, c.course_title,
              s.full_name, s.roll_number, s.department
       FROM course_attendance ca
       JOIN courses c ON c.id = ca.course_id
       JOIN students s ON s.id = ca.student_id
       ${where}
       ORDER BY ca.attendance_date DESC, c.course_code ASC, s.full_name ASC
       LIMIT 600`
    )
    .all(...params) as unknown as Array<{ status: string }>;

  const present = records.filter((r) => r.status === 'Present').length;
  const late = records.filter((r) => r.status === 'Late').length;
  const absent = records.filter((r) => r.status === 'Absent').length;
  const total = records.length;
  const attended = present + late;

  res.json({
    records,
    summary: {
      total,
      present,
      late,
      absent,
      attended,
      percentage: calculatePercentage(attended, total),
    },
  });
});

app.post('/api/attendance/courses', requireAuth, requireAdmin, (req, res) => {
  const courseId = Number(req.body?.course_id);
  const studentId = Number(req.body?.student_id);
  const attendanceDate = typeof req.body?.attendance_date === 'string' ? req.body.attendance_date.trim() : todayISO();
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';

  if (!Number.isInteger(courseId) || courseId <= 0 || !Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'Please select a valid course and student.' });
    return;
  }
  if (!isValidDateString(attendanceDate)) {
    res.status(400).json({ error: 'Date must be in YYYY-MM-DD format.' });
    return;
  }
  if (!VALID_ATT_STATUSES.has(status)) {
    res.status(400).json({ error: 'Status must be Present, Absent, or Late.' });
    return;
  }
  if (!db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId)) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  if (!db.prepare('SELECT id FROM students WHERE id = ?').get(studentId)) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  if (db.prepare('SELECT id FROM course_attendance WHERE course_id = ? AND student_id = ? AND attendance_date = ?').get(courseId, studentId, attendanceDate)) {
    res.status(409).json({ error: 'Attendance is already recorded for this student, course, and date.' });
    return;
  }

  // Ensure student is enrolled if marked directly
  db.prepare('INSERT OR IGNORE INTO course_enrollments (course_id, student_id, created_at) VALUES (?, ?, ?)').run(
    courseId, studentId, new Date().toISOString()
  );

  const createdAt = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO course_attendance (course_id, student_id, attendance_date, status, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(courseId, studentId, attendanceDate, status, createdAt);

  const record = db
    .prepare(
      `SELECT ca.id, ca.course_id, ca.student_id, ca.attendance_date, ca.status, ca.created_at,
              c.course_code, c.course_title, s.full_name, s.roll_number, s.department
       FROM course_attendance ca
       JOIN courses c ON c.id = ca.course_id
       JOIN students s ON s.id = ca.student_id
       WHERE ca.id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ record });
});

app.post('/api/attendance/courses/bulk', requireAuth, requireAdmin, (req, res) => {
  const courseId = Number(req.body?.course_id);
  const attendanceDate = typeof req.body?.attendance_date === 'string' ? req.body.attendance_date.trim() : todayISO();
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

  if (!Number.isInteger(courseId) || courseId <= 0 || !isValidDateString(attendanceDate) || entries.length === 0) {
    res.status(400).json({ error: 'Valid course, date, and roster entries are required.' });
    return;
  }
  if (!db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId)) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }

  const upsertStmt = db.prepare(`
    INSERT INTO course_attendance (course_id, student_id, attendance_date, status, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(course_id, student_id, attendance_date) DO UPDATE SET status = excluded.status
  `);
  const nowIso = new Date().toISOString();
  let saved = 0;

  for (const item of entries) {
    const sid = Number(item?.student_id);
    const st = typeof item?.status === 'string' ? item.status.trim() : '';
    if (!Number.isInteger(sid) || sid <= 0 || !VALID_ATT_STATUSES.has(st)) continue;
    upsertStmt.run(courseId, sid, attendanceDate, st, nowIso);
    saved += 1;
  }

  res.json({ message: `Saved ${saved} attendance ${saved === 1 ? 'entry' : 'entries'} for ${attendanceDate}.`, saved });
});

app.put('/api/attendance/courses/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  if (!Number.isInteger(id) || id <= 0 || !VALID_ATT_STATUSES.has(status)) {
    res.status(400).json({ error: 'Status must be Present, Absent, or Late.' });
    return;
  }
  if (!db.prepare('SELECT id FROM course_attendance WHERE id = ?').get(id)) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }
  db.prepare('UPDATE course_attendance SET status = ? WHERE id = ?').run(status, id);
  const updated = db
    .prepare(
      `SELECT ca.id, ca.course_id, ca.student_id, ca.attendance_date, ca.status, ca.created_at,
              c.course_code, c.course_title, s.full_name, s.roll_number, s.department
       FROM course_attendance ca
       JOIN courses c ON c.id = ca.course_id
       JOIN students s ON s.id = ca.student_id
       WHERE ca.id = ?`
    )
    .get(id);
  res.json({ record: updated });
});

app.delete('/api/attendance/courses/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !db.prepare('SELECT id FROM course_attendance WHERE id = ?').get(id)) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }
  db.prepare('DELETE FROM course_attendance WHERE id = ?').run(id);
  res.json({ message: 'Attendance entry deleted.' });
});

app.get('/api/attendance/courses/reports', requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id as course_id, c.course_code, c.course_title, c.instructor,
              (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id) as enrolled_count,
              COUNT(ca.id) as total_records,
              SUM(CASE WHEN ca.status = 'Present' THEN 1 ELSE 0 END) as present,
              SUM(CASE WHEN ca.status = 'Late' THEN 1 ELSE 0 END) as late,
              SUM(CASE WHEN ca.status = 'Absent' THEN 1 ELSE 0 END) as absent
       FROM courses c
       LEFT JOIN course_attendance ca ON ca.course_id = c.id
       GROUP BY c.id
       ORDER BY c.course_title ASC`
    )
    .all() as unknown as Array<{
    course_id: number; course_code: string; course_title: string; instructor: string;
    enrolled_count: number; total_records: number; present: number | null; late: number | null; absent: number | null;
  }>;

  const courseReports = rows.map((r) => {
    const present = r.present || 0;
    const late = r.late || 0;
    const absent = r.absent || 0;
    const total = r.total_records || 0;
    const attended = present + late;
    return {
      course_id: r.course_id,
      course_code: r.course_code,
      course_title: r.course_title,
      instructor: r.instructor,
      enrolled_count: r.enrolled_count,
      total_records: total,
      present,
      late,
      absent,
      attended,
      percentage: calculatePercentage(attended, total),
    };
  });

  res.json({ courseReports });
});

app.get('/api/attendance/students/:studentId/courses', requireAuth, requireAdmin, (req, res) => {
  const studentId = Number(req.params.studentId);
  const student = db.prepare('SELECT id, full_name, roll_number, department, semester FROM students WHERE id = ?').get(studentId);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const courses = getStudentCourseAttendanceBreakdown(studentId);
  res.json({ student, courses });
});

// ---------------------------------------------------------------------------
// Admin-Only Student CRUD Routes
// ---------------------------------------------------------------------------
const VALID_STATUSES = ['Active', 'Inactive', 'Graduated'];

function validateStudentInput(body: Record<string, unknown>) {
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  const rollNumber = typeof body.roll_number === 'string' ? body.roll_number.trim().toUpperCase() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const department = typeof body.department === 'string' ? body.department.trim() : '';
  const semester = Number(body.semester);
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const enrollmentDate = typeof body.enrollment_date === 'string' ? body.enrollment_date.trim() : todayISO();
  const status = typeof body.status === 'string' && VALID_STATUSES.includes(body.status) ? body.status : 'Active';

  if (fullName.length < 2 || fullName.length > 120) return { error: 'Full name must be between 2 and 120 characters.' };
  if (rollNumber.length < 2 || rollNumber.length > 40) return { error: 'Roll number is required (2–40 characters).' };
  if (!isValidEmail(email)) return { error: 'A valid student email address is required.' };
  if (department.length < 2 || department.length > 80) return { error: 'Department is required.' };
  if (!Number.isInteger(semester) || semester < 1 || semester > 12) return { error: 'Semester must be between 1 and 12.' };
  if (phone.length < 5 || phone.length > 30) return { error: 'A valid phone number is required.' };
  if (!isValidDateString(enrollmentDate)) return { error: 'Enrollment date must be in YYYY-MM-DD format.' };

  return { data: { full_name: fullName, roll_number: rollNumber, email, department, semester, phone, enrollment_date: enrollmentDate, status } };
}

app.get('/api/students', requireAuth, requireAdmin, (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
  const semesterParam = typeof req.query.semester === 'string' ? req.query.semester.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (search) {
    clauses.push('(LOWER(full_name) LIKE ? OR LOWER(roll_number) LIKE ? OR LOWER(email) LIKE ?)');
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern);
  }
  if (department && department !== 'All') { clauses.push('department = ?'); params.push(department); }
  if (semesterParam && semesterParam !== 'All' && Number.isInteger(Number(semesterParam))) {
    clauses.push('semester = ?'); params.push(Number(semesterParam));
  }
  if (status && status !== 'All') { clauses.push('status = ?'); params.push(status); }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM students ${where} ORDER BY id DESC`).all(...params);
  const departments = (db.prepare('SELECT DISTINCT department FROM students ORDER BY department ASC').all() as Array<{ department: string }>).map((d) => d.department);
  res.json({ students: rows, departments });
});

app.post('/api/students', requireAuth, requireAdmin, (req, res) => {
  const parsed = validateStudentInput((req.body || {}) as Record<string, unknown>);
  if ('error' in parsed) { res.status(400).json({ error: parsed.error }); return; }
  const s = parsed.data;
  if (db.prepare('SELECT id FROM students WHERE roll_number = ?').get(s.roll_number)) {
    res.status(409).json({ error: `Roll number "${s.roll_number}" is already registered.` }); return;
  }
  if (db.prepare('SELECT id FROM students WHERE email = ?').get(s.email)) {
    res.status(409).json({ error: `Email "${s.email}" is already assigned to another student.` }); return;
  }
  const result = db
    .prepare(
      `INSERT INTO students (full_name, roll_number, email, department, semester, phone, enrollment_date, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(s.full_name, s.roll_number, s.email, s.department, s.semester, s.phone, s.enrollment_date, s.status, new Date().toISOString());
  res.status(201).json({ student: db.prepare('SELECT * FROM students WHERE id = ?').get(Number(result.lastInsertRowid)) });
});

app.put('/api/students/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !db.prepare('SELECT id FROM students WHERE id = ?').get(id)) {
    res.status(404).json({ error: 'Student not found.' }); return;
  }
  const parsed = validateStudentInput((req.body || {}) as Record<string, unknown>);
  if ('error' in parsed) { res.status(400).json({ error: parsed.error }); return; }
  const s = parsed.data;
  if (db.prepare('SELECT id FROM students WHERE roll_number = ? AND id != ?').get(s.roll_number, id)) {
    res.status(409).json({ error: `Roll number "${s.roll_number}" is already assigned.` }); return;
  }
  if (db.prepare('SELECT id FROM students WHERE email = ? AND id != ?').get(s.email, id)) {
    res.status(409).json({ error: `Email "${s.email}" is already assigned to another student.` }); return;
  }
  db.prepare(
    `UPDATE students SET full_name = ?, roll_number = ?, email = ?, department = ?, semester = ?, phone = ?, enrollment_date = ?, status = ? WHERE id = ?`
  ).run(s.full_name, s.roll_number, s.email, s.department, s.semester, s.phone, s.enrollment_date, s.status, id);
  res.json({ student: db.prepare('SELECT * FROM students WHERE id = ?').get(id) });
});

app.delete('/api/students/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !db.prepare('SELECT id FROM students WHERE id = ?').get(id)) {
    res.status(404).json({ error: 'Student not found.' }); return;
  }
  db.prepare('DELETE FROM students WHERE id = ?').run(id);
  res.json({ message: 'Student record deleted.' });
});

// ---------------------------------------------------------------------------
// Legacy General Attendance & Admin Dashboard / Reports Routes
// ---------------------------------------------------------------------------
app.get('/api/attendance', requireAuth, requireAdmin, (req, res) => {
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const clauses: string[] = [];
  const params: Array<string | number> = [];
  if (date && isValidDateString(date)) { clauses.push('a.attendance_date = ?'); params.push(date); }
  if (search) { clauses.push('(LOWER(s.full_name) LIKE ? OR LOWER(s.roll_number) LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  if (VALID_ATT_STATUSES.has(status)) { clauses.push('a.status = ?'); params.push(status); }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const records = db
    .prepare(
      `SELECT a.id, a.student_id, a.attendance_date, a.status, a.created_at,
              s.full_name, s.roll_number, s.department, s.semester
       FROM attendance a JOIN students s ON s.id = a.student_id ${where}
       ORDER BY a.attendance_date DESC, s.full_name ASC LIMIT 500`
    )
    .all(...params) as unknown as Array<{ status: string }>;
  const present = records.filter((r) => r.status === 'Present' || r.status === 'Late').length;
  const absent = records.filter((r) => r.status === 'Absent').length;
  const total = records.length;
  res.json({ records, summary: { total, present, absent, percentage: calculatePercentage(present, total) } });
});

app.get('/api/dashboard/summary', requireAuth, requireAdmin, (_req, res) => {
  const today = todayISO();
  const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  const activeStudents = (db.prepare("SELECT COUNT(*) as c FROM students WHERE status = 'Active'").get() as { c: number }).c;
  const presentToday = (
    db.prepare("SELECT COUNT(*) as c FROM course_attendance WHERE attendance_date = ? AND status IN ('Present', 'Late')").get(today) as { c: number }
  ).c;
  const absentToday = (
    db.prepare("SELECT COUNT(*) as c FROM course_attendance WHERE attendance_date = ? AND status = 'Absent'").get(today) as { c: number }
  ).c;

  const attTotals = db
    .prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) as attended FROM course_attendance")
    .get() as { total: number; attended: number | null };
  const overallAttendanceRate = calculatePercentage(attTotals.attended || 0, attTotals.total || 0);

  const attendanceTrend = db
    .prepare(
      `SELECT attendance_date as date,
              SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) as present,
              SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) as absent
       FROM course_attendance GROUP BY attendance_date ORDER BY attendance_date DESC LIMIT 10`
    )
    .all()
    .reverse();

  const departmentDistribution = db.prepare('SELECT department, COUNT(*) as count FROM students GROUP BY department ORDER BY count DESC').all();
  const enrollmentTrend = db.prepare("SELECT SUBSTR(enrollment_date, 1, 7) as month, COUNT(*) as count FROM students GROUP BY month ORDER BY month ASC").all();
  const recentStudents = db.prepare('SELECT id, full_name, roll_number, department, semester, enrollment_date, status FROM students ORDER BY id DESC LIMIT 5').all();
  const recentAttendance = db
    .prepare(
      `SELECT ca.id, ca.attendance_date, ca.status, s.full_name, s.roll_number, c.course_code as department
       FROM course_attendance ca
       JOIN students s ON s.id = ca.student_id
       JOIN courses c ON c.id = ca.course_id
       ORDER BY ca.attendance_date DESC, ca.id DESC LIMIT 6`
    )
    .all();

  res.json({
    stats: { totalStudents, activeStudents, presentToday, absentToday, overallAttendanceRate },
    attendanceTrend,
    departmentDistribution,
    enrollmentTrend,
    recentStudents,
    recentAttendance,
    today,
  });
});

app.get('/api/reports/summary', requireAuth, requireAdmin, (_req, res) => {
  const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  const activeStudents = (db.prepare("SELECT COUNT(*) as c FROM students WHERE status = 'Active'").get() as { c: number }).c;
  const attTotals = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) as present,
              SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) as absent
       FROM course_attendance`
    )
    .get() as { total: number; present: number | null; absent: number | null };

  const avgRow = db.prepare('SELECT AVG(score) as avg_score FROM academic_courses').get() as { avg_score: number | null };
  const averageScore = avgRow.avg_score ? Math.round(avgRow.avg_score * 10) / 10 : 0;

  const totalAtt = attTotals.total || 0;
  const totalPresent = attTotals.present || 0;
  const totalAbsent = attTotals.absent || 0;
  const overallRate = calculatePercentage(totalPresent, totalAtt);

  const departmentBreakdown = (
    db
      .prepare(
        `SELECT s.department,
                COUNT(DISTINCT s.id) as student_count,
                COUNT(ca.id) as attendance_records,
                SUM(CASE WHEN ca.status IN ('Present', 'Late') THEN 1 ELSE 0 END) as present_count
         FROM students s LEFT JOIN course_attendance ca ON ca.student_id = s.id
         GROUP BY s.department ORDER BY student_count DESC`
      )
      .all() as unknown as Array<{ department: string; student_count: number; attendance_records: number; present_count: number | null }>
  ).map((d) => ({
    department: d.department,
    studentCount: d.student_count,
    attendanceRecords: d.attendance_records,
    presentCount: d.present_count || 0,
    attendanceRate: calculatePercentage(d.present_count || 0, d.attendance_records),
  }));

  const dailySummary = (
    db
      .prepare(
        `SELECT attendance_date as date, COUNT(*) as total,
                SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) as present,
                SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) as absent
         FROM course_attendance GROUP BY attendance_date ORDER BY attendance_date DESC LIMIT 14`
      )
      .all() as unknown as Array<{ date: string; total: number; present: number; absent: number }>
  ).map((d) => ({ ...d, rate: calculatePercentage(d.present, d.total) }));

  const monthlyOverview = (
    db
      .prepare(
        `SELECT SUBSTR(attendance_date, 1, 7) as month, COUNT(*) as total,
                SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) as present,
                SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) as absent
         FROM course_attendance GROUP BY month ORDER BY month DESC LIMIT 6`
      )
      .all() as unknown as Array<{ month: string; total: number; present: number; absent: number }>
  ).map((m) => ({ ...m, rate: calculatePercentage(m.present, m.total) }));

  const courseRows = db
    .prepare(
      `SELECT c.id as course_id, c.course_code, c.course_title, c.instructor,
              (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id) as enrolled_count,
              COUNT(ca.id) as total_records,
              SUM(CASE WHEN ca.status = 'Present' THEN 1 ELSE 0 END) as present,
              SUM(CASE WHEN ca.status = 'Late' THEN 1 ELSE 0 END) as late,
              SUM(CASE WHEN ca.status = 'Absent' THEN 1 ELSE 0 END) as absent
       FROM courses c LEFT JOIN course_attendance ca ON ca.course_id = c.id
       GROUP BY c.id ORDER BY c.course_title ASC`
    )
    .all() as unknown as Array<{
    course_id: number; course_code: string; course_title: string; instructor: string;
    enrolled_count: number; total_records: number; present: number | null; late: number | null; absent: number | null;
  }>;

  const courseReports = courseRows.map((r) => {
    const present = r.present || 0;
    const late = r.late || 0;
    const absent = r.absent || 0;
    const attended = present + late;
    return {
      course_id: r.course_id, course_code: r.course_code, course_title: r.course_title, instructor: r.instructor,
      enrolled_count: r.enrolled_count, total_records: r.total_records, present, late, absent, attended,
      percentage: calculatePercentage(attended, r.total_records),
    };
  });

  res.json({
    overview: { totalStudents, activeStudents, totalAttendanceRecords: totalAtt, totalPresent, totalAbsent, overallAttendanceRate: overallRate, averageScore },
    departmentBreakdown,
    dailySummary,
    monthlyOverview,
    courseReports,
  });
});

app.get('/api/reports/export', requireAuth, requireAdmin, (req, res) => {
  const type = typeof req.query.type === 'string' ? req.query.type : 'students';
  let csv = '';

  if (type === 'attendance') {
    const rows = db
      .prepare(
        `SELECT ca.attendance_date, c.course_code, c.course_title, s.roll_number, s.full_name, s.department, ca.status
         FROM course_attendance ca
         JOIN courses c ON c.id = ca.course_id
         JOIN students s ON s.id = ca.student_id
         ORDER BY ca.attendance_date DESC, c.course_code ASC, s.full_name ASC`
      )
      .all() as unknown as Array<Record<string, unknown>>;
    const header = ['Date', 'Course Code', 'Course Title', 'Roll Number', 'Student Name', 'Department', 'Status'];
    csv = [
      header.map(sanitizeCsvCell).join(','),
      ...rows.map((r) =>
        [r.attendance_date, r.course_code, r.course_title, r.roll_number, r.full_name, r.department, r.status]
          .map(sanitizeCsvCell)
          .join(',')
      ),
    ].join('\n');
    res.setHeader('Content-Disposition', `attachment; filename="scholara-course-attendance-${todayISO()}.csv"`);
  } else {
    const rows = db
      .prepare('SELECT roll_number, full_name, email, department, semester, phone, enrollment_date, status FROM students ORDER BY roll_number ASC')
      .all() as unknown as Array<Record<string, unknown>>;
    const header = ['Roll Number', 'Full Name', 'Email', 'Department', 'Semester', 'Phone', 'Enrollment Date', 'Status'];
    csv = [
      header.map(sanitizeCsvCell).join(','),
      ...rows.map((r) =>
        [r.roll_number, r.full_name, r.email, r.department, r.semester, r.phone, r.enrollment_date, r.status]
          .map(sanitizeCsvCell)
          .join(',')
      ),
    ].join('\n');
    res.setHeader('Content-Disposition', `attachment; filename="scholara-students-${todayISO()}.csv"`);
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.send(csv);
});

app.all('/api/{*splat}', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer(): Promise<void> {
  if (!IS_PRODUCTION) {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(PROJECT_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('{*splat}', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SCHOLARA server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SCHOLARA server:', err);
  process.exit(1);
});
