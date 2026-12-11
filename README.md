# CareSync AI

[![PHP](https://img.shields.io/badge/PHP-7.4%20to%208.3-777BB4?logo=php&logoColor=white)](https://www.php.net/)
[![MySQL](https://img.shields.io/badge/MySQL-14%20Tables-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Groq](https://img.shields.io/badge/Groq-openai%2Fgpt--oss--120b-F55036)](https://groq.com/)
[![Languages](https://img.shields.io/badge/Languages-English%20%7C%20Bangla-24CBE5)](#core-features)
[![Event](https://img.shields.io/badge/CloudCamp%20BD-AI%20Builders%20Congress%202026-8C5CFF)](https://cloudcampbd.com/ai-builders-congress)

CareSync AI is a privacy-first personal health management platform built by **Team BlueDot** from **Dhaka University of Engineering & Technology, Gazipur (DUET)** for the **International AI Builders Congress 2026** (Health Domain).

Patients managing chronic conditions often keep vitals, prescriptions, and lab reports scattered across paper notes and disconnected apps. CareSync AI brings these records into a single MySQL-backed workspace with bilingual (English and Bangla) support, client- and server-side PII redaction, deterministic drug-interaction safety rules, OCR prescription scanning, and cardiovascular risk modeling.

---

## Core Features

### 1. Patient Health Dashboard (`/dashboard`)
- Displays Blood Pressure, Pulse Rate, Glucose Level, Blood Count, Weight Progress, Lab Results, and upcoming Doctor Consultations loaded directly from MySQL.
- Calculates a composite Health Score from recorded adherence, blood pressure, and glucose values, with clean empty states for newly registered accounts.
- Validates vital inputs and raises a persistent emergency banner when blood pressure reaches or exceeds `180/120 mmHg`.

### 2. AI Health Companion (`/chat`)
- Powered by Groq (`openai/gpt-oss-120b` with automatic fallback to `openai/gpt-oss-20b`).
- Runs dual client-side and server-side PII redaction (names, emergency contacts, phone numbers, email addresses, SSN/MRN, dates of birth, and street addresses) before sending any prompt to Groq, with a built-in Privacy Inspector modal.
- Automatically generates a concise session title and unique `cs_chat_<hex>` session key persisted in MySQL.
- Renders structured clinical responses (tables, highlighted takeaways, bold key values, chemical/medical subscripts and superscripts, lists, and clickable follow-up question chips).
- Enforces deterministic server-side emergency detection for high blood pressure (`>= 180/120`) and acute red-flag symptoms in both English and Bangla.

### 3. Prescription and Lab Scanner (`/scanner`)
- Validates uploaded files using PNG, JPEG, and WEBP magic-byte inspection and stores images inside an HTTP `403`-protected `uploads/` directory.
- Combines client-side `Tesseract.js` OCR with Groq structured JSON extraction.
- Requires explicit patient review and confirmation before writing extracted medications or lab markers to MySQL.

### 4. Medications and Drug-Interaction Review (`/medications`)
- Tracks active and paused prescriptions with one-tap daily dose logging and adherence tracking.
- Pairs deterministic high-priority pharmacology rules (such as `Warfarin + Aspirin/NSAIDs`, `Sildenafil + Nitrates`, and `MAOI + SSRI`) with Groq clinical review and localized doctor questions in English and Bangla.

### 5. Cardiovascular Digital Twin (`/digital-twin`)
- Implements the Framingham 2008 10-year cardiovascular risk calculation with interactive sliders for target systolic blood pressure, medication adherence, daily walking minutes, and smoking cessation.
- Saves scenario profiles directly to `digital_twin_profiles` in MySQL.

### 6. Health Records Timeline (`/records`) and Settings (`/settings`)
- Filterable timeline for wearable readings, symptoms, scanned documents, medication changes, and AI-derived insights.
- Profile management, privacy and notification toggles, dark/light theme, instant English/Bangla switching, and full JSON export (`/api/export`).

---

## System Architecture

```mermaid
flowchart LR
  A["Browser Client (PHP + Vanilla JS)<br/>Clean URLs, EN/Bangla, Tesseract.js"] -->|Session Cookie| B["Apache .htaccess<br/>Clean Routing + 403 Protection"]
  B --> C["PHP REST API<br/>auth, state, chat, med-check, scan"]
  C --> D["Security and Safety Layer<br/>PII Redaction, Lethal-Pair & Emergency Rules"]
  D --> E[("MySQL / MariaDB<br/>14 Normalized InnoDB Tables")]
  D --> F["Groq API<br/>openai/gpt-oss-120b with 20b Fallback"]
```

---

## API Overview

| Endpoint | Methods | Purpose |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Lightweight service and database health check |
| `/api/auth` | `GET`, `POST` | Session check (`me`), login, signup, and logout (bcrypt + session regeneration) |
| `/api/state` | `GET`, `PUT`, `POST` | Full user state hydration, transactional sync, and demo reset |
| `/api/chat` | `GET`, `POST`, `DELETE` | Groq AI chat sessions, auto-titling, session keys, and message persistence |
| `/api/med-check` | `POST` | Deterministic lethal-pair + Groq drug interaction analysis |
| `/api/scan` | `POST` | Magic-byte image validation, OCR text parsing via Groq, and scan logging |
| `/api/medications` | `GET`, `POST`, `PUT`, `DELETE` | Dedicated medication CRUD |
| `/api/records` | `GET`, `POST`, `DELETE` | Dedicated health record CRUD |
| `/api/vitals` | `GET`, `POST` | Vitals history retrieval and validated reading submission |
| `/api/export` | `GET` | Downloadable JSON export of the authenticated user's MySQL data |

---

## Project Structure

```text
caresync-ai/
├── index.php                       # PHP front controller and SSR session bootstrap
├── .htaccess                       # Portable clean URLs and 403 rules for private folders
├── .env.example                    # Environment configuration template
├── views/partials/                 # Reusable PHP sidebar and header partials
├── assets/
│   ├── styles/main.css             # Dark/light design system and chat typography
│   ├── images/                     # Application logos and favicons
│   └── js/                         # ES modules (app, store, api, privacy, i18n, pages/*)
├── backend/
│   ├── config/                     # database.php, bootstrap.php, env.php
│   ├── services/                   # StateService.php, SeedService.php, GroqService.php
│   └── api/                        # REST endpoint controllers
├── database/
│   ├── caresync_ai.sql             # Full schema and 3 demo accounts (local MySQL)
│   └── profreehost_import.sql      # Shared-hosting SQL import (no CREATE DATABASE / USE)
├── uploads/                        # 403-protected private prescription upload directory
└── CareSync_AI_BlueDot_DUET_Presentation.pptx
```

---

## Local Setup (XAMPP / Apache + MySQL + PHP)

1. Clone the repository into your web root (for example, `C:\xampp\htdocs\caresync-ai`):
   ```bash
   git clone https://github.com/mohatamimhaque/caresync-ai.git
   ```
2. Copy `.env.example` to `.env` and add your Groq API key:
   ```env
   groq_key=gsk_your_groq_api_key
   GROQ_MODEL=openai/gpt-oss-120b
   ```
3. Start Apache and MySQL, then import the database schema and seed data:
   ```bash
   mysql -u root --default-character-set=utf8mb4 < database/caresync_ai.sql
   ```
4. Open `http://localhost/caresync-ai/` in your browser.

### Shared Hosting Deployment (ProFreeHost / cPanel)

1. Select your database in phpMyAdmin and import `database/profreehost_import.sql`.
2. Upload the project files to `htdocs/` (or `public_html/`).
3. Create `.env` on the server with your `groq_key` and `CARESYNC_DB_HOST`, `CARESYNC_DB_NAME`, `CARESYNC_DB_USER`, and `CARESYNC_DB_PASS` values.
4. Protocol, domain, and base path are detected automatically at runtime.

### Seeded Demo Accounts (Password: `123456`)

| Patient | Email | Phone | Seeded Profile |
| :--- | :--- | :--- | :--- |
| Mohatamim | `mohatamimhauq7@gmail.com` | `01518749114` | Hypertension and glucose tracking (12 vitals, 6 labs, 4 meds) |
| Ayesha Rahman | `ayesha.rahman@caresync.ai` | `01712345678` | Thyroid and wellness tracking (6 vitals, 4 labs, 2 meds) |
| Rafiq Hasan | `rafiq.hasan@caresync.ai` | `01898765432` | Cardiovascular prevention (6 vitals, 4 labs, 2 meds) |

You can also create a new clean-slate account at `/signup`.

---

## Team BlueDot (DUET, Gazipur)

Developed at **Dhaka University of Engineering & Technology, Gazipur (DUET)** for the **International AI Builders Congress 2026**:

- **Md. Rafiuzzaman Rafi**, Team Lead and Product/UX Designer
- **Mohatamim Haque**, AI/ML Engineer and Full-Stack Developer
- **Avijit Mondal**, AI/ML Engineer
- **Nishan Das**, Product/UX Designer and Domain Expert

---

## Clinical Disclaimer

CareSync AI is an educational health-organization tool and does not diagnose medical conditions or replace licensed clinical care. Always consult a qualified physician or pharmacist before starting, stopping, or adjusting any medication.
