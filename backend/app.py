"""
SCHOLARA — Production Flask + SQLAlchemy REST API Backend.
Serves REST API (/api/*) with strict Admin/Student RBAC isolation,
course-wise attendance tracking, contact inquiry endpoint, and compiled Vite frontend (dist/).
"""

from __future__ import annotations

import csv
import datetime as dt
import hashlib
import io
import os
import re
import secrets
from functools import wraps
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, Response, jsonify, request, send_from_directory
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / "dist"
DEFAULT_DB_PATH = BASE_DIR / "data" / "scholara.db"

app = Flask(__name__, static_folder=str(DIST_DIR), static_url_path="")

raw_db_url = os.getenv("DATABASE_URL", "").strip()
if not raw_db_url:
    DEFAULT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    raw_db_url = f"sqlite:///{DEFAULT_DB_PATH}"

app.config["SQLALCHEMY_DATABASE_URI"] = raw_db_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY") or secrets.token_hex(32)

allowed_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
if allowed_origins:
    CORS(app, origins=allowed_origins, supports_credentials=False)

db = SQLAlchemy(app)

# Supports both standard emails and short academic demo emails (e.g. zayedadmin@edu, student@edu)
EMAIL_REGEX = re.compile(r"^[^\s@]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$")
VALID_STUDENT_STATUSES = {"Active", "Inactive", "Graduated"}
VALID_ATTENDANCE_STATUSES = {"Present", "Absent", "Late"}


def calc_percentage(attended: int, total: int) -> float:
    return round((attended / total) * 100, 1) if total > 0 else 0.0


# ---------------------------------------------------------------------------
# Database Models
# ---------------------------------------------------------------------------
class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(180), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="student")
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))

    def to_safe_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "created_at": self.created_at.isoformat(),
        }


class AuthSession(db.Model):
    __tablename__ = "sessions"
    token_hash = db.Column(db.String(64), primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))
    expires_at = db.Column(db.DateTime, nullable=False)
    user = db.relationship("User", backref=db.backref("sessions", cascade="all, delete-orphan"))


class Student(db.Model):
    __tablename__ = "students"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), unique=True, nullable=True)
    full_name = db.Column(db.String(120), nullable=False)
    roll_number = db.Column(db.String(40), unique=True, nullable=False, index=True)
    email = db.Column(db.String(180), unique=True, nullable=False)
    department = db.Column(db.String(80), nullable=False)
    semester = db.Column(db.Integer, nullable=False)
    phone = db.Column(db.String(32), nullable=False)
    enrollment_date = db.Column(db.String(10), nullable=False)
    status = db.Column(db.String(20), nullable=False, default="Active")
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))

    attendance_records = db.relationship("Attendance", backref="student", cascade="all, delete-orphan", lazy=True)
    course_attendance_records = db.relationship(
        "CourseAttendance", backref="student", cascade="all, delete-orphan", lazy=True
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "full_name": self.full_name,
            "roll_number": self.roll_number,
            "email": self.email,
            "department": self.department,
            "semester": self.semester,
            "phone": self.phone,
            "enrollment_date": self.enrollment_date,
            "status": self.status,
            "created_at": self.created_at.isoformat(),
        }


class Course(db.Model):
    __tablename__ = "courses"
    id = db.Column(db.Integer, primary_key=True)
    course_code = db.Column(db.String(20), unique=True, nullable=False, index=True)
    course_title = db.Column(db.String(140), nullable=False)
    instructor = db.Column(db.String(120), nullable=False)
    department = db.Column(db.String(80), nullable=False, default="Computer Science")
    credits = db.Column(db.Integer, nullable=False, default=3)
    semester = db.Column(db.Integer, nullable=False, default=6)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))

    enrollments = db.relationship("CourseEnrollment", backref="course", cascade="all, delete-orphan", lazy=True)
    attendance_records = db.relationship("CourseAttendance", backref="course", cascade="all, delete-orphan", lazy=True)

    def to_dict(self, include_counts: bool = False) -> dict:
        data = {
            "id": self.id,
            "course_code": self.course_code,
            "course_title": self.course_title,
            "instructor": self.instructor,
            "department": self.department,
            "credits": self.credits,
            "semester": self.semester,
            "created_at": self.created_at.isoformat(),
        }
        if include_counts:
            data["enrolled_count"] = CourseEnrollment.query.filter_by(course_id=self.id).count()
            data["sessions_count"] = (
                db.session.query(CourseAttendance.attendance_date)
                .filter_by(course_id=self.id)
                .distinct()
                .count()
            )
        return data


class CourseEnrollment(db.Model):
    __tablename__ = "course_enrollments"
    __table_args__ = (db.UniqueConstraint("course_id", "student_id", name="uq_course_student"),)
    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(db.Integer, db.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))


class CourseAttendance(db.Model):
    __tablename__ = "course_attendance"
    __table_args__ = (
        db.UniqueConstraint("course_id", "student_id", "attendance_date", name="uq_course_student_date"),
    )
    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(db.Integer, db.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False)
    attendance_date = db.Column(db.String(10), nullable=False, index=True)
    status = db.Column(db.String(10), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "course_id": self.course_id,
            "student_id": self.student_id,
            "attendance_date": self.attendance_date,
            "status": self.status,
            "created_at": self.created_at.isoformat(),
            "course_code": self.course.course_code,
            "course_title": self.course.course_title,
            "full_name": self.student.full_name,
            "roll_number": self.student.roll_number,
            "department": self.student.department,
        }


class Attendance(db.Model):
    __tablename__ = "attendance"
    __table_args__ = (db.UniqueConstraint("student_id", "attendance_date", name="uq_student_date"),)
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False)
    attendance_date = db.Column(db.String(10), nullable=False, index=True)
    status = db.Column(db.String(10), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_id": self.student_id,
            "attendance_date": self.attendance_date,
            "status": self.status,
            "created_at": self.created_at.isoformat(),
            "full_name": self.student.full_name,
            "roll_number": self.student.roll_number,
            "department": self.student.department,
            "semester": self.student.semester,
        }


class AcademicCourse(db.Model):
    __tablename__ = "academic_courses"
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False)
    course_code = db.Column(db.String(20), nullable=False)
    course_title = db.Column(db.String(120), nullable=False)
    instructor = db.Column(db.String(100), nullable=False)
    credits = db.Column(db.Integer, nullable=False)
    score = db.Column(db.Float, nullable=False)
    grade = db.Column(db.String(5), nullable=False)
    semester = db.Column(db.Integer, nullable=False)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_id": self.student_id,
            "course_code": self.course_code,
            "course_title": self.course_title,
            "instructor": self.instructor,
            "credits": self.credits,
            "score": self.score,
            "grade": self.grade,
            "semester": self.semester,
        }


class Notification(db.Model):
    __tablename__ = "notifications"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = db.Column(db.String(160), nullable=False)
    message = db.Column(db.String(600), nullable=False)
    category = db.Column(db.String(40), nullable=False, default="Academic")
    is_read = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))


class ContactMessage(db.Model):
    __tablename__ = "contact_messages"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(180), nullable=False)
    subject = db.Column(db.String(150), nullable=False, default="")
    institution = db.Column(db.String(140), nullable=False, default="")
    message = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: dt.datetime.now(dt.timezone.utc))


# ---------------------------------------------------------------------------
# Helpers & Security
# ---------------------------------------------------------------------------
def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def issue_session(user: User, days: int = 7) -> str:
    raw = secrets.token_hex(32)
    now = dt.datetime.now(dt.timezone.utc)
    db.session.add(
        AuthSession(
            token_hash=hash_token(raw),
            user_id=user.id,
            created_at=now,
            expires_at=now + dt.timedelta(days=days),
        )
    )
    db.session.commit()
    return raw


def get_authenticated_user() -> tuple[User | None, AuthSession | None]:
    header = request.headers.get("Authorization", "")
    raw = header[7:].strip() if header.startswith("Bearer ") else request.cookies.get("scholara_session", "")
    if len(raw) < 20:
        return None, None
    sess = db.session.get(AuthSession, hash_token(raw))
    if not sess:
        return None, None
    expires = sess.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=dt.timezone.utc)
    if expires <= dt.datetime.now(dt.timezone.utc):
        db.session.delete(sess)
        db.session.commit()
        return None, None
    return sess.user, sess


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user, sess = get_authenticated_user()
        if not user:
            return jsonify({"error": "Authentication required."}), 401
        return fn(user, sess, *args, **kwargs)

    return wrapper


def require_admin(user: User):
    if user.role != "admin":
        return jsonify({"error": "Administrator privileges are required."}), 403
    return None


def is_valid_email(value: str) -> bool:
    return bool(EMAIL_REGEX.match(value.strip()))


def is_valid_date(value: str) -> bool:
    try:
        dt.date.fromisoformat(value)
        return len(value) == 10
    except ValueError:
        return False


def csv_safe(value: object) -> str:
    text = str(value if value is not None else "").replace("\r", " ").replace("\n", " ")
    if text and text[0] in ("=", "+", "-", "@", "\t"):
        return "'" + text
    return text


def get_student_course_attendance_breakdown(student_id: int) -> list[dict]:
    enrolled_courses = (
        Course.query.join(CourseEnrollment, CourseEnrollment.course_id == Course.id)
        .filter(CourseEnrollment.student_id == student_id)
        .order_by(Course.course_title.asc())
        .all()
    )
    breakdown = []
    for c in enrolled_courses:
        history = (
            CourseAttendance.query.filter_by(course_id=c.id, student_id=student_id)
            .order_by(CourseAttendance.attendance_date.desc())
            .all()
        )
        total = len(history)
        present = sum(1 for h in history if h.status == "Present")
        late = sum(1 for h in history if h.status == "Late")
        absent = sum(1 for h in history if h.status == "Absent")
        attended = present + late
        missed = absent
        breakdown.append(
            {
                "course_id": c.id,
                "course_code": c.course_code,
                "course_title": c.course_title,
                "instructor": c.instructor,
                "credits": c.credits,
                "total_classes": total,
                "present": present,
                "late": late,
                "absent": absent,
                "attended": attended,
                "missed": missed,
                "percentage": calc_percentage(attended, total),
                "history": [
                    {
                        "id": h.id,
                        "attendance_date": h.attendance_date,
                        "status": h.status,
                        "created_at": h.created_at.isoformat(),
                    }
                    for h in history
                ],
            }
        )
    return breakdown


def seed_demo_accounts() -> None:
    admin_email = os.getenv("DEMO_ADMIN_EMAIL", "zayedadmin@edu.pk").strip().lower()
    admin_password = os.getenv("DEMO_ADMIN_PASSWORD", "Admin@123")
    admin_name = os.getenv("DEMO_ADMIN_NAME", "Zayed Zubair").strip()

    old_admin = User.query.filter_by(email="zayedadmin@edu").first()
    if old_admin and not User.query.filter_by(email=admin_email).first():
        old_admin.email = admin_email

    if not User.query.filter_by(email=admin_email).first():
        db.session.add(
            User(
                name=admin_name,
                email=admin_email,
                password_hash=generate_password_hash(admin_password),
                role="admin",
            )
        )

    student_email = os.getenv("DEMO_STUDENT_EMAIL", "student@edu.pk").strip().lower()
    student_password = os.getenv("DEMO_STUDENT_PASSWORD", "Student@123")
    student_name = os.getenv("DEMO_STUDENT_NAME", "Ayesha Khan").strip()

    old_stu = User.query.filter_by(email="student@edu").first()
    if old_stu and not User.query.filter_by(email=student_email).first():
        old_stu.email = student_email

    student_user = User.query.filter_by(email=student_email).first()
    if not student_user:
        student_user = User(
            name=student_name,
            email=student_email,
            password_hash=generate_password_hash(student_password),
            role="student",
        )
        db.session.add(student_user)
        db.session.flush()
    elif student_user.name == "Amina Farooq":
        student_user.name = student_name

    seed_students = [
        (student_user.id, student_name, "IMS-2026-001", student_email, "Computer Science", 6, "+92 300-555-0101", "2024-09-02", "Active"),
        (None, "Muhammad Hamza", "IMS-2026-002", "muhammad.hamza@edu.pk", "Computer Science", 6, "+92 301-555-0102", "2024-09-02", "Active"),
        (None, "Fatima Ahmed", "IMS-2026-003", "fatima.ahmed@edu.pk", "Software Engineering", 6, "+92 302-555-0103", "2024-09-03", "Active"),
        (None, "Ahmed Raza", "IMS-2026-004", "ahmed.raza@edu.pk", "Data Science", 6, "+92 303-555-0104", "2024-09-03", "Active"),
        (None, "Zainab Ali", "IMS-2026-005", "zainab.ali@edu.pk", "Cybersecurity", 6, "+92 304-555-0105", "2024-09-04", "Active"),
        (None, "Ali Abbas", "IMS-2026-006", "ali.abbas@edu.pk", "Computer Science", 6, "+92 305-555-0106", "2024-09-04", "Active"),
        (None, "Hira Shah", "IMS-2026-007", "hira.shah@edu.pk", "Software Engineering", 5, "+92 306-555-0107", "2024-09-05", "Active"),
        (None, "Usman Tariq", "IMS-2026-008", "usman.tariq@edu.pk", "Data Science", 5, "+92 307-555-0108", "2024-09-05", "Active"),
        (None, "Mahnoor Malik", "IMS-2026-009", "mahnoor.malik@edu.pk", "Information Technology", 6, "+92 308-555-0109", "2024-09-06", "Active"),
        (None, "Hassan Ahmed", "IMS-2026-010", "hassan.ahmed@edu.pk", "Cybersecurity", 6, "+92 309-555-0110", "2024-09-06", "Active"),
        (None, "Maryam Hassan", "IMS-2026-011", "maryam.hassan@edu.pk", "Computer Science", 4, "+92 310-555-0111", "2025-01-13", "Active"),
        (None, "Bilal Hussain", "IMS-2026-012", "bilal.hussain@edu.pk", "Software Engineering", 4, "+92 311-555-0112", "2025-01-13", "Active"),
        (None, "Eman Khan", "IMS-2026-013", "eman.khan@edu.pk", "Data Science", 3, "+92 312-555-0113", "2025-09-01", "Active"),
        (None, "Saad Iqbal", "IMS-2026-014", "saad.iqbal@edu.pk", "Computer Science", 7, "+92 313-555-0114", "2023-09-04", "Active"),
        (None, "Laiba Ahmad", "IMS-2026-015", "laiba.ahmad@edu.pk", "Cybersecurity", 5, "+92 314-555-0115", "2024-09-09", "Active"),
        (None, "Abdullah Farooq", "IMS-2026-016", "abdullah.farooq@edu.pk", "Software Engineering", 6, "+92 315-555-0116", "2024-09-09", "Active"),
        (None, "Noor Fatima", "IMS-2026-017", "noor.fatima@edu.pk", "Computer Science", 2, "+92 316-555-0117", "2026-02-02", "Active"),
        (None, "Huzaifa Malik", "IMS-2026-018", "huzaifa.malik@edu.pk", "Information Technology", 6, "+92 317-555-0118", "2024-09-10", "Active"),
        (None, "Alishba Ali", "IMS-2026-019", "alishba.ali@edu.pk", "Data Science", 4, "+92 318-555-0119", "2025-01-15", "Active"),
        (None, "Daniyal Sheikh", "IMS-2026-020", "daniyal.sheikh@edu.pk", "Cybersecurity", 3, "+92 319-555-0120", "2025-09-02", "Active"),
        (None, "Iqra Hussain", "IMS-2026-021", "iqra.hussain@edu.pk", "Software Engineering", 5, "+92 320-555-0121", "2024-09-11", "Active"),
        (None, "Ibrahim Qureshi", "IMS-2026-022", "ibrahim.qureshi@edu.pk", "Computer Science", 7, "+92 321-555-0122", "2023-09-05", "Active"),
        (None, "Sana Qureshi", "IMS-2026-023", "sana.qureshi@edu.pk", "Information Technology", 6, "+92 322-555-0123", "2024-09-12", "Active"),
        (None, "Adeel Khan", "IMS-2026-024", "adeel.khan@edu.pk", "Data Science", 6, "+92 323-555-0124", "2024-09-12", "Active"),
        (None, "Dua Siddiqui", "IMS-2026-025", "dua.siddiqui@edu.pk", "Computer Science", 3, "+92 324-555-0125", "2025-09-03", "Active"),
        (None, "Fahad Mahmood", "IMS-2026-026", "fahad.mahmood@edu.pk", "Software Engineering", 8, "+92 325-555-0126", "2023-01-16", "Graduated"),
        (None, "Anaya Sheikh", "IMS-2026-027", "anaya.sheikh@edu.pk", "Cybersecurity", 2, "+92 330-555-0127", "2026-02-03", "Active"),
        (None, "Shahzaib Anwar", "IMS-2026-028", "shahzaib.anwar@edu.pk", "Computer Science", 5, "+92 331-555-0128", "2024-09-14", "Active"),
        (None, "Komal Tariq", "IMS-2026-029", "komal.tariq@edu.pk", "Data Science", 6, "+92 332-555-0129", "2024-09-14", "Active"),
        (None, "Salman Javed", "IMS-2026-030", "salman.javed@edu.pk", "Information Technology", 4, "+92 333-555-0130", "2025-01-16", "Inactive"),
        (None, "Minal Raza", "IMS-2026-031", "minal.raza@edu.pk", "Software Engineering", 1, "+92 334-555-0131", "2026-09-01", "Active"),
        (None, "Rayyan Aslam", "IMS-2026-032", "rayyan.aslam@edu.pk", "Computer Science", 6, "+92 335-555-0132", "2024-09-16", "Active"),
        (None, "Rabia Aslam", "IMS-2026-033", "rabia.aslam@edu.pk", "Information Technology", 7, "+92 336-555-0133", "2023-09-06", "Active"),
        (None, "Talha Siddiqui", "IMS-2026-034", "talha.siddiqui@edu.pk", "Cybersecurity", 8, "+92 340-555-0134", "2023-01-18", "Graduated"),
        (None, "Amna Javed", "IMS-2026-035", "amna.javed@edu.pk", "Data Science", 5, "+92 341-555-0135", "2024-09-16", "Active"),
        (None, "Waleed Akram", "IMS-2026-036", "waleed.akram@edu.pk", "Software Engineering", 3, "+92 342-555-0136", "2025-09-04", "Active"),
        (None, "Mehwish Akram", "IMS-2026-037", "mehwish.akram@edu.pk", "Computer Science", 4, "+92 343-555-0137", "2025-01-18", "Inactive"),
        (None, "Haris Nawaz", "IMS-2026-038", "haris.nawaz@edu.pk", "Data Science", 7, "+92 344-555-0138", "2023-09-07", "Active"),
        (None, "Hareem Nawaz", "IMS-2026-039", "hareem.nawaz@edu.pk", "Cybersecurity", 1, "+92 345-555-0139", "2026-09-02", "Active"),
        (None, "Arsalan Mirza", "IMS-2026-040", "arsalan.mirza@edu.pk", "Information Technology", 8, "+92 346-555-0140", "2023-01-20", "Graduated"),
    ]

    if Student.query.count() == 0:
        for row in seed_students:
            db.session.add(
                Student(
                    user_id=row[0],
                    full_name=row[1],
                    roll_number=row[2],
                    email=row[3],
                    department=row[4],
                    semester=row[5],
                    phone=row[6],
                    enrollment_date=row[7],
                    status=row[8],
                )
            )
        db.session.flush()

    student_profile = Student.query.filter_by(email=student_email).first()
    if student_profile and AcademicCourse.query.filter_by(student_id=student_profile.id).count() == 0:
        db.session.add_all(
            [
                AcademicCourse(student_id=student_profile.id, course_code="CS-301", course_title="Cloud Computing", instructor="Prof. Imran Siddiqui", credits=4, score=94, grade="A", semester=6),
                AcademicCourse(student_id=student_profile.id, course_code="CS-304", course_title="Database Systems", instructor="Dr. Helena Meyer", credits=3, score=89, grade="B+", semester=6),
                AcademicCourse(student_id=student_profile.id, course_code="CS-312", course_title="Machine Learning", instructor="Prof. Kenji Sato", credits=3, score=92, grade="A-", semester=6),
            ]
        )

    if Course.query.count() == 0 and student_profile:
        c_db = Course(course_code="CS-304", course_title="Database Systems", instructor="Dr. Helena Meyer", department="Computer Science", credits=3, semester=6)
        c_cloud = Course(course_code="CS-301", course_title="Cloud Computing", instructor="Prof. Imran Siddiqui", department="Computer Science", credits=4, semester=6)
        c_ml = Course(course_code="CS-312", course_title="Machine Learning", instructor="Prof. Kenji Sato", department="Computer Science", credits=3, semester=6)
        db.session.add_all([c_db, c_cloud, c_ml])
        db.session.flush()

        active_students = Student.query.filter_by(status="Active").order_by(Student.id.asc()).all()
        base = dt.date.today()
        patterns = {
            c_db.id: 18,    # 90%
            c_cloud.id: 16, # 80%
            c_ml.id: 19,    # 95%
        }
        for c_idx, course in enumerate((c_db, c_cloud, c_ml)):
            enrolled = [
                s for idx, s in enumerate(active_students)
                if s.id == student_profile.id or ((idx + c_idx) % 5 != 0 and (idx + c_idx * 2) % 3 != 2)
            ]
            attended_target = patterns[course.id]
            for stu in enrolled:
                db.session.add(CourseEnrollment(course_id=course.id, student_id=stu.id))
                for i in range(20):
                    d = (base - dt.timedelta(days=20 - i)).isoformat()
                    if stu.id == student_profile.id:
                        status = ("Late" if i == 2 else "Present") if i < attended_target else "Absent"
                    else:
                        h = (course.id * 23 + stu.id * 11 + i * 19) % 100
                        status = "Absent" if h < 12 else ("Late" if h < 20 else "Present")
                    db.session.add(
                        CourseAttendance(
                            course_id=course.id,
                            student_id=stu.id,
                            attendance_date=d,
                            status=status,
                        )
                    )

    db.session.commit()


# ---------------------------------------------------------------------------
# Public, Contact & Auth Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health():
    return jsonify(
        {
            "service": "SCHOLARA",
            "status": "ok",
            "database": "sqlalchemy",
            "timestamp": dt.datetime.now(dt.timezone.utc).isoformat(),
        }
    )


@app.get("/api/stats/public")
def public_stats():
    return jsonify(
        {
            "totalStudents": Student.query.count(),
            "attendanceRecords": CourseAttendance.query.count(),
            "departments": db.session.query(Student.department).distinct().count(),
            "modules": 3,
        }
    )


@app.post("/api/contact")
def submit_contact():
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    email = str(payload.get("email", "")).strip().lower()
    subject = str(payload.get("subject", "")).strip()
    institution = str(payload.get("institution", "")).strip()
    message = str(payload.get("message", "")).strip()

    if len(name) < 2 or len(name) > 100:
        return jsonify({"error": "Please enter your full name (at least 2 characters)."}), 400
    if not is_valid_email(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(subject) < 2 or len(subject) > 150:
        return jsonify({"error": "Please enter a subject for your message."}), 400
    if len(message) < 10 or len(message) > 2000:
        return jsonify({"error": "Message must be between 10 and 2,000 characters."}), 400

    db.session.add(
        ContactMessage(
            name=name,
            email=email,
            subject=subject,
            institution=institution[:140],
            message=message,
        )
    )
    db.session.commit()
    return (
        jsonify({"message": "Your message has been sent and recorded. Thank you for contacting SCHOLARA."}),
        201,
    )


@app.post("/api/auth/register")
def register():
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    confirm = str(payload.get("confirmPassword", ""))
    department = str(payload.get("department", "Computer Science")).strip() or "Computer Science"

    if len(name) < 2 or not is_valid_email(email) or len(password) < 8:
        return jsonify({"error": "Valid name, email, and 8+ character password are required."}), 400
    if confirm and password != confirm:
        return jsonify({"error": "Passwords do not match."}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists."}), 409

    user = User(name=name, email=email, password_hash=generate_password_hash(password), role="student")
    db.session.add(user)
    db.session.flush()

    student = Student(
        user_id=user.id,
        full_name=name,
        roll_number=f"IMS-2026-{100 + user.id:03d}",
        email=email,
        department=department,
        semester=1,
        phone="Not provided",
        enrollment_date=dt.date.today().isoformat(),
        status="Active",
    )
    db.session.add(student)
    db.session.commit()
    token = issue_session(user)
    return jsonify({"token": token, "user": user.to_safe_dict()}), 201


@app.post("/api/auth/login")
def login():
    payload = request.get_json(silent=True) or {}
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify({"error": "Invalid email address or password."}), 401

    token = issue_session(user, days=14 if payload.get("remember") else 1)
    return jsonify({"token": token, "user": user.to_safe_dict()})


@app.post("/api/auth/logout")
def logout():
    _, sess = get_authenticated_user()
    if sess:
        db.session.delete(sess)
        db.session.commit()
    return jsonify({"message": "Signed out successfully."})


@app.get("/api/auth/me")
@require_auth
def me(user: User, _sess: AuthSession):
    return jsonify({"user": user.to_safe_dict()})


# ---------------------------------------------------------------------------
# Student Self-Service Portal Endpoint (Strictly Own Records)
# ---------------------------------------------------------------------------
@app.get("/api/student/me")
@require_auth
def student_portal_me(user: User, _sess: AuthSession):
    profile = Student.query.filter(db.or_(Student.user_id == user.id, Student.email == user.email)).first()
    if not profile:
        return jsonify({"error": "No linked student profile found."}), 404

    courses = AcademicCourse.query.filter_by(student_id=profile.id).all()
    total_credits = sum(c.credits for c in courses)
    avg_score = round(sum(c.score for c in courses) / len(courses), 1) if courses else 0.0
    course_attendance = get_student_course_attendance_breakdown(profile.id)
    notifs = Notification.query.filter_by(user_id=user.id).order_by(Notification.created_at.desc()).limit(15).all()

    return jsonify(
        {
            "profile": profile.to_dict(),
            "academic": {
                "gpa": round((avg_score / 25.0), 2) if courses else 0.0,
                "totalCredits": total_credits,
                "averageScore": avg_score,
                "completedCourses": len(courses),
                "courses": [c.to_dict() for c in courses],
            },
            "courseAttendance": course_attendance,
            "notifications": [
                {
                    "id": n.id,
                    "title": n.title,
                    "message": n.message,
                    "category": n.category,
                    "is_read": n.is_read,
                    "created_at": n.created_at.isoformat(),
                }
                for n in notifs
            ],
            "recentActivity": [],
        }
    )


# ---------------------------------------------------------------------------
# Admin-Only Course Management & Enrollments
# ---------------------------------------------------------------------------
@app.get("/api/courses")
@require_auth
def list_courses(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    courses = Course.query.order_by(Course.course_code.asc()).all()
    return jsonify({"courses": [c.to_dict(include_counts=True) for c in courses]})


@app.post("/api/courses")
@require_auth
def create_course(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    payload = request.get_json(silent=True) or {}
    code = str(payload.get("course_code", "")).strip().upper()
    title = str(payload.get("course_title", "")).strip()
    instructor = str(payload.get("instructor", "")).strip()
    department = str(payload.get("department", "Computer Science")).strip() or "Computer Science"
    try:
        credits = int(payload.get("credits", 3))
        semester = int(payload.get("semester", 6))
    except (TypeError, ValueError):
        return jsonify({"error": "Credits and semester must be integers."}), 400

    if len(code) < 2 or len(code) > 20 or len(title) < 2 or len(instructor) < 2:
        return jsonify({"error": "Course code, title, and instructor are required."}), 400
    if not (1 <= credits <= 6) or not (1 <= semester <= 12):
        return jsonify({"error": "Invalid credits or semester."}), 400
    if Course.query.filter_by(course_code=code).first():
        return jsonify({"error": f'Course code "{code}" already exists.'}), 409

    course = Course(
        course_code=code,
        course_title=title,
        instructor=instructor,
        department=department,
        credits=credits,
        semester=semester,
    )
    db.session.add(course)
    db.session.commit()
    return jsonify({"course": course.to_dict(include_counts=True)}), 201


@app.put("/api/courses/<int:course_id>")
@require_auth
def update_course(user: User, _sess: AuthSession, course_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    course = db.session.get(Course, course_id)
    if not course:
        return jsonify({"error": "Course not found."}), 404
    payload = request.get_json(silent=True) or {}
    code = str(payload.get("course_code", course.course_code)).strip().upper()
    title = str(payload.get("course_title", course.course_title)).strip()
    instructor = str(payload.get("instructor", course.instructor)).strip()
    department = str(payload.get("department", course.department)).strip() or "Computer Science"
    try:
        credits = int(payload.get("credits", course.credits))
        semester = int(payload.get("semester", course.semester))
    except (TypeError, ValueError):
        return jsonify({"error": "Credits and semester must be integers."}), 400

    if len(code) < 2 or len(title) < 2 or len(instructor) < 2 or not (1 <= credits <= 6) or not (1 <= semester <= 12):
        return jsonify({"error": "Invalid course details."}), 400
    existing = Course.query.filter_by(course_code=code).first()
    if existing and existing.id != course.id:
        return jsonify({"error": f'Course code "{code}" is already in use.'}), 409

    course.course_code = code
    course.course_title = title
    course.instructor = instructor
    course.department = department
    course.credits = credits
    course.semester = semester
    db.session.commit()
    return jsonify({"course": course.to_dict(include_counts=True)})


@app.delete("/api/courses/<int:course_id>")
@require_auth
def delete_course(user: User, _sess: AuthSession, course_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    course = db.session.get(Course, course_id)
    if not course:
        return jsonify({"error": "Course not found."}), 404
    db.session.delete(course)
    db.session.commit()
    return jsonify({"message": "Course removed."})


@app.get("/api/courses/<int:course_id>/enrollments")
@require_auth
def get_course_enrollments(user: User, _sess: AuthSession, course_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    if not db.session.get(Course, course_id):
        return jsonify({"error": "Course not found."}), 404
    enrolled_ids = {e.student_id for e in CourseEnrollment.query.filter_by(course_id=course_id).all()}
    all_students = Student.query.order_by(Student.full_name.asc()).all()
    enrolled = [s.to_dict() for s in all_students if s.id in enrolled_ids]
    available = [s.to_dict() for s in all_students if s.id not in enrolled_ids]
    return jsonify({"enrolled": enrolled, "available": available})


@app.post("/api/courses/<int:course_id>/enrollments")
@require_auth
def add_course_enrollment(user: User, _sess: AuthSession, course_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    payload = request.get_json(silent=True) or {}
    student_id = payload.get("student_id")
    if not isinstance(student_id, int) or student_id <= 0:
        return jsonify({"error": "Valid student_id is required."}), 400
    if not db.session.get(Course, course_id) or not db.session.get(Student, student_id):
        return jsonify({"error": "Course or student not found."}), 404
    if not CourseEnrollment.query.filter_by(course_id=course_id, student_id=student_id).first():
        db.session.add(CourseEnrollment(course_id=course_id, student_id=student_id))
        db.session.commit()
    return jsonify({"message": "Student assigned to course."}), 201


@app.delete("/api/courses/<int:course_id>/enrollments/<int:student_id>")
@require_auth
def remove_course_enrollment(user: User, _sess: AuthSession, course_id: int, student_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    entry = CourseEnrollment.query.filter_by(course_id=course_id, student_id=student_id).first()
    if entry:
        db.session.delete(entry)
        db.session.commit()
    return jsonify({"message": "Student removed from course."})


# ---------------------------------------------------------------------------
# Admin-Only Course-Wise Attendance Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/attendance/courses")
@require_auth
def list_course_attendance(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    query = CourseAttendance.query.join(Course).join(Student)
    course_id = request.args.get("course_id", type=int)
    student_id = request.args.get("student_id", type=int)
    date = request.args.get("date", "").strip()
    status = request.args.get("status", "").strip()
    if course_id:
        query = query.filter(CourseAttendance.course_id == course_id)
    if student_id:
        query = query.filter(CourseAttendance.student_id == student_id)
    if date and is_valid_date(date):
        query = query.filter(CourseAttendance.attendance_date == date)
    if status in VALID_ATTENDANCE_STATUSES:
        query = query.filter(CourseAttendance.status == status)

    records = (
        query.order_by(CourseAttendance.attendance_date.desc(), Course.course_code.asc(), Student.full_name.asc())
        .limit(600)
        .all()
    )
    present = sum(1 for r in records if r.status == "Present")
    late = sum(1 for r in records if r.status == "Late")
    absent = sum(1 for r in records if r.status == "Absent")
    attended = present + late
    total = len(records)
    return jsonify(
        {
            "records": [r.to_dict() for r in records],
            "summary": {
                "total": total,
                "present": present,
                "late": late,
                "absent": absent,
                "attended": attended,
                "percentage": calc_percentage(attended, total),
            },
        }
    )


@app.post("/api/attendance/courses")
@require_auth
def create_course_attendance(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    payload = request.get_json(silent=True) or {}
    course_id = payload.get("course_id")
    student_id = payload.get("student_id")
    attendance_date = str(payload.get("attendance_date", dt.date.today().isoformat())).strip()
    status = str(payload.get("status", "")).strip()

    if not isinstance(course_id, int) or not isinstance(student_id, int):
        return jsonify({"error": "Valid course_id and student_id are required."}), 400
    if not is_valid_date(attendance_date) or status not in VALID_ATTENDANCE_STATUSES:
        return jsonify({"error": "Valid date and status (Present, Absent, Late) are required."}), 400
    if not db.session.get(Course, course_id) or not db.session.get(Student, student_id):
        return jsonify({"error": "Course or student not found."}), 404
    if CourseAttendance.query.filter_by(
        course_id=course_id, student_id=student_id, attendance_date=attendance_date
    ).first():
        return jsonify({"error": "Attendance is already recorded for this student, course, and date."}), 409

    if not CourseEnrollment.query.filter_by(course_id=course_id, student_id=student_id).first():
        db.session.add(CourseEnrollment(course_id=course_id, student_id=student_id))

    rec = CourseAttendance(
        course_id=course_id,
        student_id=student_id,
        attendance_date=attendance_date,
        status=status,
    )
    db.session.add(rec)
    db.session.commit()
    return jsonify({"record": rec.to_dict()}), 201


@app.post("/api/attendance/courses/bulk")
@require_auth
def bulk_course_attendance(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    payload = request.get_json(silent=True) or {}
    course_id = payload.get("course_id")
    attendance_date = str(payload.get("attendance_date", dt.date.today().isoformat())).strip()
    entries = payload.get("entries")

    if not isinstance(course_id, int) or not is_valid_date(attendance_date) or not isinstance(entries, list) or not entries:
        return jsonify({"error": "Valid course, date, and roster entries are required."}), 400
    if not db.session.get(Course, course_id):
        return jsonify({"error": "Course not found."}), 404

    saved = 0
    for item in entries:
        sid = item.get("student_id") if isinstance(item, dict) else None
        st = str(item.get("status", "")).strip() if isinstance(item, dict) else ""
        if not isinstance(sid, int) or st not in VALID_ATTENDANCE_STATUSES:
            continue
        existing = CourseAttendance.query.filter_by(
            course_id=course_id, student_id=sid, attendance_date=attendance_date
        ).first()
        if existing:
            existing.status = st
        else:
            db.session.add(
                CourseAttendance(
                    course_id=course_id, student_id=sid, attendance_date=attendance_date, status=st
                )
            )
        saved += 1
    db.session.commit()
    return jsonify({"message": f"Saved {saved} attendance entries for {attendance_date}.", "saved": saved})


@app.put("/api/attendance/courses/<int:record_id>")
@require_auth
def update_course_attendance(user: User, _sess: AuthSession, record_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    rec = db.session.get(CourseAttendance, record_id)
    if not rec:
        return jsonify({"error": "Attendance record not found."}), 404
    payload = request.get_json(silent=True) or {}
    status = str(payload.get("status", "")).strip()
    if status not in VALID_ATTENDANCE_STATUSES:
        return jsonify({"error": "Status must be Present, Absent, or Late."}), 400
    rec.status = status
    db.session.commit()
    return jsonify({"record": rec.to_dict()})


@app.delete("/api/attendance/courses/<int:record_id>")
@require_auth
def delete_course_attendance(user: User, _sess: AuthSession, record_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    rec = db.session.get(CourseAttendance, record_id)
    if not rec:
        return jsonify({"error": "Attendance record not found."}), 404
    db.session.delete(rec)
    db.session.commit()
    return jsonify({"message": "Attendance entry deleted."})


@app.get("/api/attendance/courses/reports")
@require_auth
def course_attendance_reports(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    courses = Course.query.order_by(Course.course_title.asc()).all()
    reports = []
    for c in courses:
        records = CourseAttendance.query.filter_by(course_id=c.id).all()
        present = sum(1 for r in records if r.status == "Present")
        late = sum(1 for r in records if r.status == "Late")
        absent = sum(1 for r in records if r.status == "Absent")
        attended = present + late
        total = len(records)
        reports.append(
            {
                "course_id": c.id,
                "course_code": c.course_code,
                "course_title": c.course_title,
                "instructor": c.instructor,
                "enrolled_count": CourseEnrollment.query.filter_by(course_id=c.id).count(),
                "total_records": total,
                "present": present,
                "late": late,
                "absent": absent,
                "attended": attended,
                "percentage": calc_percentage(attended, total),
            }
        )
    return jsonify({"courseReports": reports})


@app.get("/api/attendance/students/<int:student_id>/courses")
@require_auth
def student_course_attendance_admin(user: User, _sess: AuthSession, student_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    student = db.session.get(Student, student_id)
    if not student:
        return jsonify({"error": "Student not found."}), 404
    return jsonify(
        {
            "student": {
                "id": student.id,
                "full_name": student.full_name,
                "roll_number": student.roll_number,
                "department": student.department,
                "semester": student.semester,
            },
            "courses": get_student_course_attendance_breakdown(student.id),
        }
    )


# ---------------------------------------------------------------------------
# Admin-Only Student CRUD & Legacy Attendance Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/students")
@require_auth
def list_students(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    query = Student.query
    search = request.args.get("search", "").strip().lower()
    if search:
        like = f"%{search}%"
        query = query.filter(
            db.or_(db.func.lower(Student.full_name).like(like), db.func.lower(Student.roll_number).like(like))
        )
    students = query.order_by(Student.id.desc()).all()
    departments = [row[0] for row in db.session.query(Student.department).distinct().order_by(Student.department).all()]
    return jsonify({"students": [s.to_dict() for s in students], "departments": departments})


@app.post("/api/students")
@require_auth
def create_student(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied

    payload = request.get_json(silent=True) or {}
    full_name = str(payload.get("full_name", "")).strip()
    roll_number = str(payload.get("roll_number", "")).strip().upper()
    email = str(payload.get("email", "")).strip().lower()
    department = str(payload.get("department", "")).strip()
    phone = str(payload.get("phone", "")).strip()
    enrollment_date = str(payload.get("enrollment_date", dt.date.today().isoformat())).strip()
    status = str(payload.get("status", "Active")).strip()
    try:
        semester = int(payload.get("semester", 1))
    except (TypeError, ValueError):
        return jsonify({"error": "Semester must be an integer."}), 400

    if len(full_name) < 2 or not roll_number or not is_valid_email(email) or not department:
        return jsonify({"error": "Please provide valid student details."}), 400
    if not (1 <= semester <= 12) or not is_valid_date(enrollment_date) or status not in VALID_STUDENT_STATUSES:
        return jsonify({"error": "Invalid semester, enrollment date, or status."}), 400
    if Student.query.filter_by(roll_number=roll_number).first():
        return jsonify({"error": "Roll number already exists."}), 409
    if Student.query.filter_by(email=email).first():
        return jsonify({"error": "Email already exists."}), 409

    student = Student(
        full_name=full_name,
        roll_number=roll_number,
        email=email,
        department=department,
        semester=semester,
        phone=phone,
        enrollment_date=enrollment_date,
        status=status,
    )
    db.session.add(student)
    db.session.commit()
    return jsonify({"student": student.to_dict()}), 201


@app.put("/api/students/<int:student_id>")
@require_auth
def update_student(user: User, _sess: AuthSession, student_id: int):
    denied = require_admin(user)
    if denied:
        return denied

    student = db.session.get(Student, student_id)
    if not student:
        return jsonify({"error": "Student not found."}), 404

    payload = request.get_json(silent=True) or {}
    student.full_name = str(payload.get("full_name", student.full_name)).strip()
    student.roll_number = str(payload.get("roll_number", student.roll_number)).strip().upper()
    student.email = str(payload.get("email", student.email)).strip().lower()
    student.department = str(payload.get("department", student.department)).strip()
    student.phone = str(payload.get("phone", student.phone)).strip()
    student.enrollment_date = str(payload.get("enrollment_date", student.enrollment_date)).strip()
    student.status = str(payload.get("status", student.status)).strip()
    try:
        student.semester = int(payload.get("semester", student.semester))
    except (TypeError, ValueError):
        return jsonify({"error": "Semester must be an integer."}), 400

    if not (1 <= student.semester <= 12) or not is_valid_date(student.enrollment_date) or student.status not in VALID_STUDENT_STATUSES:
        return jsonify({"error": "Invalid semester, enrollment date, or status."}), 400
    db.session.commit()
    return jsonify({"student": student.to_dict()})


@app.delete("/api/students/<int:student_id>")
@require_auth
def delete_student(user: User, _sess: AuthSession, student_id: int):
    denied = require_admin(user)
    if denied:
        return denied
    student = db.session.get(Student, student_id)
    if not student:
        return jsonify({"error": "Student not found."}), 404
    db.session.delete(student)
    db.session.commit()
    return jsonify({"message": "Student deleted."})


@app.get("/api/attendance")
@require_auth
def list_attendance(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    date = request.args.get("date", "").strip()
    query = Attendance.query.join(Student)
    if date and is_valid_date(date):
        query = query.filter(Attendance.attendance_date == date)
    records = query.order_by(Attendance.attendance_date.desc(), Student.full_name.asc()).limit(500).all()
    present = sum(1 for r in records if r.status == "Present")
    late = sum(1 for r in records if r.status == "Late")
    absent = sum(1 for r in records if r.status == "Absent")
    total = len(records)
    return jsonify(
        {
            "records": [r.to_dict() for r in records],
            "summary": {
                "total": total,
                "present": present,
                "late": late,
                "absent": absent,
                "percentage": calc_percentage(present + late, total),
            },
        }
    )


@app.post("/api/attendance")
@require_auth
def create_attendance(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    payload = request.get_json(silent=True) or {}
    student_id = payload.get("student_id")
    attendance_date = str(payload.get("attendance_date", dt.date.today().isoformat())).strip()
    status = str(payload.get("status", "")).strip()
    if not isinstance(student_id, int) or not is_valid_date(attendance_date) or status not in VALID_ATTENDANCE_STATUSES:
        return jsonify({"error": "Invalid attendance data."}), 400
    if not db.session.get(Student, student_id):
        return jsonify({"error": "Student not found."}), 404
    if Attendance.query.filter_by(student_id=student_id, attendance_date=attendance_date).first():
        return jsonify({"error": "Attendance already recorded for this student and date."}), 409
    rec = Attendance(student_id=student_id, attendance_date=attendance_date, status=status)
    db.session.add(rec)
    db.session.commit()
    return jsonify({"record": rec.to_dict()}), 201


@app.get("/api/reports/export")
@require_auth
def export_csv(user: User, _sess: AuthSession):
    denied = require_admin(user)
    if denied:
        return denied
    export_type = request.args.get("type", "students").strip().lower()
    output = io.StringIO()
    writer = csv.writer(output)
    if export_type == "attendance":
        writer.writerow(["Date", "Course Code", "Course Title", "Roll Number", "Student Name", "Department", "Status"])
        rows = (
            CourseAttendance.query.join(Course)
            .join(Student)
            .order_by(CourseAttendance.attendance_date.desc(), Course.course_code.asc())
            .all()
        )
        for r in rows:
            writer.writerow(
                [
                    csv_safe(v)
                    for v in (
                        r.attendance_date,
                        r.course.course_code,
                        r.course.course_title,
                        r.student.roll_number,
                        r.student.full_name,
                        r.student.department,
                        r.status,
                    )
                ]
            )
        filename = f"scholara-attendance-{dt.date.today().isoformat()}.csv"
    else:
        writer.writerow(["Roll Number", "Full Name", "Email", "Department", "Semester", "Status"])
        for s in Student.query.order_by(Student.roll_number.asc()).all():
            writer.writerow([csv_safe(v) for v in (s.roll_number, s.full_name, s.email, s.department, s.semester, s.status)])
        filename = f"scholara-students-{dt.date.today().isoformat()}.csv"
    return Response(
        output.getvalue(),
        mimetype="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path: str):
    if path.startswith("api/"):
        return jsonify({"error": "API endpoint not found."}), 404
    if DIST_DIR.exists():
        candidate = (DIST_DIR / path).resolve()
        if path and str(candidate).startswith(str(DIST_DIR.resolve()) + os.sep) and candidate.is_file():
            return send_from_directory(str(DIST_DIR), path)
        index_file = DIST_DIR / "index.html"
        if index_file.exists():
            return send_from_directory(str(DIST_DIR), "index.html")
    return jsonify({"service": "SCHOLARA", "message": "API running. Build frontend with npm run build."})


with app.app_context():
    db.create_all()
    seed_demo_accounts()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "3000")))
