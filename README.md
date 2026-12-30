# SCHOLARA — Academic Management Platform

*Where Academic Excellence Meets Innovation.*

Designed & Developed by **Zayed Zubair**

---

## Overview
**SCHOLARA** is a full-stack Academic Management System built as a university Cloud Computing & DevOps project. It features separate role-isolated **Admin** and **Student** portals, real-time SQLite persistence, Chart.js analytics, Docker containerization, automated testing, and dual CI/CD pipelines (Jenkins + GitHub Actions) targeting the same Microsoft Azure App Service instance.

## Key Features
- **Cinematic Landing Page**: Full-screen parallax campus hero, sticky blur navbar, About SCHOLARA, 3 core academic modules, institutional benefits, workflow timeline, animated database counters, contact form, CTA, and branded footer.
- **Role-Based Authentication**: Separate Admin and Student sign-in routing with password hashing (`scrypt` in Node preview, Werkzeug in Flask), HttpOnly session cookies, Bearer token support, and password visibility toggle.
- **Admin Dashboard (`/dashboard`)**: KPI cards, Chart.js enrollment/attendance/department charts, student CRUD (`/students`, `/students/new`), attendance management (`/attendance`), reports & CSV export (`/reports`), and settings (`/settings`).
- **Student Dashboard (`/student`)**: Private self-service portal showing only the logged-in student's profile, Student ID, GPA, courses/grades, personal attendance summary, recent activity, and mark-as-read notifications. Strictly blocked (`403 Forbidden`) from Admin routes and other students' records.

## Demonstration Accounts
Both demo accounts are seeded idempotently with securely hashed passwords (no duplicates on restart):
- **Admin Demo**: `zayedadmin@edu.pk` / `Admin@123` (role: `admin`)
- **Student Demo**: `student@edu.pk` / `Student@123` (role: `student`, Ayesha Khan, linked to `IMS-2026-001`)

Use the **Admin Demo** and **Student Demo** buttons on `/login` to auto-fill credentials quickly. Override credentials in production via `DEMO_ADMIN_*` and `DEMO_STUDENT_*` environment variables.

## Local Execution
### Integrated Preview Server (Node.js + Vite + SQLite)
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### Python Flask + Built Frontend
```bash
npm run build
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python backend/app.py
```

## Automated Testing
```bash
source .venv/bin/activate
pytest -v tests/
```
Tests verify homepage/health endpoint, idempotent demo account seeding, login validation, strict Student vs Admin RBAC isolation (`403`), Student CRUD, and attendance duplicate prevention (`409`).

## Branch & Pull Request Workflow
1. Create a feature branch: `git checkout -b feat/your-change`
2. Commit changes and push: `git push -u origin feat/your-change`
3. Open a Pull Request into `main` — `.github/workflows/ci.yml` automatically runs Pytest, TypeScript check, Vite build, and Docker build validation.
4. Merging into `main` triggers deployment via both GitHub Actions (`.github/workflows/deploy.yml`) and Jenkins (`Jenkinsfile`).

### Demonstrating Pipeline Failure & Recovery
1. Introduce a failing assertion or lint error on a branch and push to GitHub.
2. Observe Jenkins / GitHub Actions halt cleanly at the test or build stage without overwriting the healthy production container.
3. Revert or fix the error, commit, and push — the pipeline passes and deploys the recovered image automatically.

## Docker Build & Run
```bash
docker build -t <your-dockerhub-user>/scholara:latest .

docker run -d \
  --name scholara \
  -p 3000:3000 \
  -v scholara_data:/app/data \
  -e SECRET_KEY="<random-64-char-hex>" \
  <your-dockerhub-user>/scholara:latest

curl http://localhost:3000/api/health
```

> Note: No Docker Hub image, Jenkins instance, or Azure App Service has been provisioned automatically from this workspace. Follow the steps below with your own accounts.

## Microsoft Azure App Service Deployment
1. **Create Resource Group & Plan**
   ```bash
   az login
   az group create --name rg-scholara --location eastus
   az appservice plan create --name plan-scholara --resource-group rg-scholara --is-linux --sku B1
   ```
2. **Create Web App for Containers**
   ```bash
   az webapp create \
     --resource-group rg-scholara \
     --plan plan-scholara \
     --name <unique-scholara-webapp> \
     --deployment-container-image-name <your-dockerhub-user>/scholara:latest
   ```
3. **Configure App Settings**
   ```bash
   az webapp config appsettings set \
     --resource-group rg-scholara \
     --name <unique-scholara-webapp> \
     --settings \
       WEBSITES_PORT=3000 \
       WEBSITES_ENABLE_APP_SERVICE_STORAGE=true \
       SECRET_KEY="<random-64-char-hex>" \
       DEMO_ADMIN_PASSWORD="<production-admin-password>" \
       DEMO_STUDENT_PASSWORD="<production-student-password>"
   ```
4. **Configure CI/CD Secrets**
   - **GitHub Actions Secrets**: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `AZURE_WEBAPP_NAME`, `AZURE_RESOURCE_GROUP`, `AZURE_CREDENTIALS`
   - **Jenkins Credentials**: `dockerhub-credentials`, `azure-service-principal`, `azure-resource-group`, `azure-webapp-name` + env vars `DOCKERHUB_USERNAME`, `AZURE_TENANT_ID`

---

© 2026 **SCHOLARA**. All Rights Reserved.
Designed & Developed by **Zayed Zubair**.
