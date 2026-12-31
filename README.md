# SCHOLARA — Academic Management Platform

*Where Academic Excellence Meets Innovation.*

**Designed & Developed by Zayed Zubair**

---

## Overview

**SCHOLARA** is a full-stack Academic Management System developed as a university Cloud Computing and DevOps project.

It provides separate, role-based Admin and Student portals, persistent SQLite database integration, interactive Chart.js analytics, automated testing, Docker containerization, and two independent CI/CD pipelines using Jenkins and GitHub Actions.

The application is deployed on Microsoft Azure App Service, demonstrating the integration of modern web development and cloud-based DevOps practices.

## Key Features

- **Cinematic Landing Page:** Full-screen parallax campus hero, sticky navigation bar, About SCHOLARA section, academic modules, institutional benefits, workflow timeline, animated database counters, contact form, call-to-action section, and branded footer.

- **Role-Based Authentication:** Separate Admin and Student authentication, secure password hashing, HttpOnly session cookies, Bearer token support, and role-based access control.

- **Admin Dashboard (`/dashboard`):** KPI cards, interactive enrollment, attendance and department charts, student management, attendance management, academic reports, CSV export, and application settings.

- **Student Dashboard (`/student`):** Personalized student profile, Student ID, GPA, courses and grades, attendance summary, recent activity, and notification management.

- **Data Security:** Restricted administrative access, student data isolation, authentication validation, and authorization checks to protect academic information.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, Flask |
| Database | SQLite |
| Data Visualization | Chart.js |
| Automated Testing | Pytest |
| Version Control | Git |
| Source Code Management | GitHub |
| Containerization | Docker |
| Container Registry | Docker Hub |
| CI/CD Platform | Jenkins |
| Automation Platform | GitHub Actions |
| Cloud Hosting | Microsoft Azure App Service |

## Automated Testing

SCHOLARA uses **Pytest** to validate important application functionality.

The testing process covers:

- Homepage and application health endpoint.
- Demo account initialization.
- Authentication and login validation.
- Admin and Student role-based access isolation.
- Student record management.
- Attendance validation.
- Duplicate attendance prevention.

Automated testing helps identify application issues before deployment.

## Branch & Pull Request Workflow

The project follows a Git-based development workflow to manage source code changes and maintain development history.

1. Create feature branches for individual changes.
2. Commit changes using meaningful commit messages.
3. Push feature branches to GitHub.
4. Create Pull Requests for code integration.
5. Review and merge approved changes into the main branch.
6. Run automated validation through GitHub Actions.
7. Trigger application deployment through the configured CI/CD pipelines.

## CI/CD Implementation

SCHOLARA implements two independent CI/CD pipelines targeting the same Microsoft Azure application.

### 1. Jenkins CI/CD Pipeline

The Jenkins pipeline automates the following stages:

1. Source Code Checkout
2. Dependency Installation
3. Automated Testing
4. Application Build
5. Docker Image Build
6. Docker Image Publishing
7. Microsoft Azure Deployment
8. Deployment Verification

### 2. GitHub Actions CI/CD Pipeline

GitHub Actions provides a second automated pipeline with the following stages:

1. Workflow Trigger
2. Dependency Installation
3. Automated Testing
4. Application Build and Validation
5. Docker Image Build
6. Docker Image Publishing
7. Microsoft Azure Deployment
8. Deployment Verification

Both pipelines are designed to automate the software delivery process and deploy the same SCHOLARA application.

## Deployment Testing and Recovery

The project incorporates deployment validation and troubleshooting practices to improve application reliability.

The CI/CD implementation supports:

- Automated build and test validation.
- Detection of unsuccessful pipeline stages.
- Inspection of pipeline execution logs.
- Correction of application and build errors.
- Re-execution of pipelines after fixes.
- Verification of successful application deployment.

## Cloud Deployment

SCHOLARA is hosted on **Microsoft Azure App Service** using a Docker-based deployment architecture.

The deployment demonstrates:

- Cloud-based application hosting.
- Containerized application delivery.
- Automated CI/CD integration.
- Public application accessibility.
- Deployment verification and maintenance.

## Project Objectives

The main objectives of SCHOLARA are:

- Develop a functional academic management platform.
- Implement role-based application access.
- Integrate frontend, backend, and database technologies.
- Apply Git and GitHub version control practices.
- Understand Docker-based application containerization.
- Implement Jenkins and GitHub Actions CI/CD pipelines.
- Deploy the application to Microsoft Azure.
- Understand automated testing, cloud deployment, and application maintenance.

## Project Information

**Project Name:** SCHOLARA — Academic Management Platform

**Project Domain:** Cloud Computing and DevOps

**Project Type:** University Practical Project

**Developer:** Zayed Zubair

**Cloud Platform:** Microsoft Azure

**CI/CD Tools:** Jenkins and GitHub Actions

---

*SCHOLARA — Where Academic Excellence Meets Innovation.*

© 2026 SCHOLARA. All Rights Reserved.

**Designed & Developed by Zayed Zubair.**
