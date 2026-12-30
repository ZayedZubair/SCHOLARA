"""Automated Pytest suite for SCHOLARA Academic Management Platform."""

import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["DEMO_ADMIN_EMAIL"] = "zayedadmin@edu.pk"
os.environ["DEMO_ADMIN_PASSWORD"] = "Admin@123"
os.environ["DEMO_STUDENT_EMAIL"] = "student@edu.pk"
os.environ["DEMO_STUDENT_PASSWORD"] = "Student@123"

import app as scholara_app  # noqa: E402


@pytest.fixture()
def client():
    scholara_app.app.config["TESTING"] = True
    with scholara_app.app.app_context():
        scholara_app.db.drop_all()
        scholara_app.db.create_all()
        scholara_app.seed_demo_accounts()
        # Re-seed again to verify idempotency (no duplicates)
        scholara_app.seed_demo_accounts()
    with scholara_app.app.test_client() as test_client:
        yield test_client


def login_token(client, email: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.get_json()["token"]


def test_health_and_homepage(client):
    assert client.get("/").status_code == 200
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.get_json()["service"] == "SCHOLARA"


def test_demo_accounts_seeded_once_and_login(client):
    with scholara_app.app.app_context():
        assert scholara_app.User.query.filter_by(email="zayedadmin@edu.pk").count() == 1
        assert scholara_app.User.query.filter_by(email="student@edu.pk").count() == 1

    bad = client.post("/api/auth/login", json={"email": "zayedadmin@edu.pk", "password": "wrong"})
    assert bad.status_code == 401

    assert login_token(client, "zayedadmin@edu.pk", "Admin@123")
    assert login_token(client, "student@edu.pk", "Student@123")


def test_student_role_cannot_access_admin_endpoints(client):
    token = login_token(client, "student@edu.pk", "Student@123")
    headers = {"Authorization": f"Bearer {token}"}

    # Student can access own portal and sees independent course-wise attendance
    own = client.get("/api/student/me", headers=headers)
    assert own.status_code == 200
    payload = own.get_json()
    assert payload["profile"]["email"] == "student@edu.pk"
    assert "courseAttendance" in payload
    assert len(payload["courseAttendance"]) == 3
    by_code = {c["course_code"]: c["percentage"] for c in payload["courseAttendance"]}
    assert by_code["CS-304"] == 90.0
    assert by_code["CS-301"] == 80.0
    assert by_code["CS-312"] == 95.0

    # Student blocked from all Admin endpoints including course & attendance routes
    assert client.get("/api/students", headers=headers).status_code == 403
    assert client.get("/api/attendance", headers=headers).status_code == 403
    assert client.get("/api/courses", headers=headers).status_code == 403
    assert client.get("/api/attendance/courses", headers=headers).status_code == 403
    assert client.get("/api/attendance/courses/reports", headers=headers).status_code == 403
    assert client.get("/api/attendance/students/1/courses", headers=headers).status_code == 403
    assert client.get("/api/reports/export", headers=headers).status_code == 403


def test_admin_student_crud_lifecycle(client):
    token = login_token(client, "zayedadmin@edu.pk", "Admin@123")
    headers = {"Authorization": f"Bearer {token}"}

    create = client.post(
        "/api/students",
        headers=headers,
        json={
            "full_name": "Sadia Kamran",
            "roll_number": "IMS-2026-101",
            "email": "sadia.kamran@edu.pk",
            "department": "Computer Science",
            "semester": 4,
            "phone": "+92 300-123-4567",
            "enrollment_date": "2025-09-01",
            "status": "Active",
        },
    )
    assert create.status_code == 201
    sid = create.get_json()["student"]["id"]

    assert len(client.get("/api/students?search=sadia", headers=headers).get_json()["students"]) == 1
    assert client.put(f"/api/students/{sid}", headers=headers, json={"semester": 5}).get_json()["student"]["semester"] == 5
    assert client.delete(f"/api/students/{sid}", headers=headers).status_code == 200


def test_course_wise_attendance_lifecycle_and_duplicate_guard(client):
    token = login_token(client, "zayedadmin@edu.pk", "Admin@123")
    headers = {"Authorization": f"Bearer {token}"}

    # Create a new course
    course_res = client.post(
        "/api/courses",
        headers=headers,
        json={
            "course_code": "CS-399",
            "course_title": "Cloud Security",
            "instructor": "Dr. Tariq Mahmood",
            "department": "Cybersecurity",
            "credits": 3,
            "semester": 6,
        },
    )
    assert course_res.status_code == 201
    cid = course_res.get_json()["course"]["id"]

    students = client.get("/api/students", headers=headers).get_json()["students"]
    sid = students[0]["id"]

    # Enroll student
    enroll = client.post(f"/api/courses/{cid}/enrollments", headers=headers, json={"student_id": sid})
    assert enroll.status_code == 201

    # Record Present, Late, Absent for different dates
    r1 = client.post(
        "/api/attendance/courses",
        headers=headers,
        json={"course_id": cid, "student_id": sid, "attendance_date": "2026-11-10", "status": "Present"},
    )
    assert r1.status_code == 201
    r2 = client.post(
        "/api/attendance/courses",
        headers=headers,
        json={"course_id": cid, "student_id": sid, "attendance_date": "2026-11-11", "status": "Late"},
    )
    assert r2.status_code == 201
    r3 = client.post(
        "/api/attendance/courses",
        headers=headers,
        json={"course_id": cid, "student_id": sid, "attendance_date": "2026-11-12", "status": "Absent"},
    )
    assert r3.status_code == 201

    # Duplicate guard (same course + student + date)
    dup = client.post(
        "/api/attendance/courses",
        headers=headers,
        json={"course_id": cid, "student_id": sid, "attendance_date": "2026-11-10", "status": "Absent"},
    )
    assert dup.status_code == 409

    # Independent percentage check: (Present + Late) / Total = (1 + 1) / 3 * 100 = 66.7%
    reports = client.get("/api/attendance/courses/reports", headers=headers).get_json()["courseReports"]
    target = next(r for r in reports if r["course_id"] == cid)
    assert target["total_records"] == 3
    assert target["attended"] == 2
    assert target["absent"] == 1
    assert target["percentage"] == 66.7

    # Update Absent -> Present and re-check percentage == 100.0%
    rid3 = r3.get_json()["record"]["id"]
    upd = client.put(f"/api/attendance/courses/{rid3}", headers=headers, json={"status": "Present"})
    assert upd.status_code == 200
    assert upd.get_json()["record"]["status"] == "Present"

    reports_after = client.get("/api/attendance/courses/reports", headers=headers).get_json()["courseReports"]
    target_after = next(r for r in reports_after if r["course_id"] == cid)
    assert target_after["percentage"] == 100.0


def test_contact_endpoint_validation_and_persistence(client):
    missing_subject = client.post(
        "/api/contact",
        json={"name": "Ali Raza", "email": "ali@edu.pk", "message": "Hello from Peshawar campus!"},
    )
    assert missing_subject.status_code == 400

    valid = client.post(
        "/api/contact",
        json={
            "name": "Ali Raza",
            "email": "ali@edu.pk",
            "subject": "Demo access inquiry",
            "message": "Interested in exploring course-wise attendance reporting.",
        },
    )
    assert valid.status_code == 201
    with scholara_app.app.app_context():
        assert scholara_app.ContactMessage.query.filter_by(subject="Demo access inquiry").count() == 1
