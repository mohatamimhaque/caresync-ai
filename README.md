# CareSync AI — Privacy-First Personal Health Companion

[![PHP 7.4–8.3](https://img.shields.io/badge/PHP-7.4%20%E2%80%93%208.3-777BB4?logo=php&logoColor=white)](https://www.php.net/)
[![MySQL 8 / MariaDB](https://img.shields.io/badge/MySQL-14%20Normalized%20Tables-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Groq AI](https://img.shields.io/badge/Groq%20LPU-openai%2Fgpt--oss--120b-F55036)](https://groq.com/)
[![Bilingual EN / বাংলা](https://img.shields.io/badge/Languages-English%20%7C%20%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE-24CBE5)](#bilingual-accessibility)
[![AI Builders Congress 2026](https://img.shields.io/badge/CloudCamp%20BD-AI%20Builders%20Congress%202026-8C5CFF)](https://cloudcampbd.com/ai-builders-congress)

**CareSync AI** is a privacy-first personal health dashboard and AI companion built by **Team BlueDot** from **Dhaka University of Engineering & Technology, Gazipur (DUET)** for the **International AI Builders Congress 2026 (Health Domain)**.

It unifies daily vitals tracking, medication adherence, human-in-the-loop OCR prescription scanning, hybrid drug-interaction safety checks, Framingham 2008 cardiovascular risk modeling, and Groq-powered bilingual (**English / বাংলা**) clinical guidance — while redacting personal identifiers before any AI request.

---

## Core Modules

1. **Unified Patient Health Dashboard (`/dashboard`)**
   - Tracks Blood Pressure, Pulse Rate, Glucose Level, Blood Count, Weight Progress, Lab Results, and upcoming Doctor Consultations directly from MySQL.
   - Dynamic Health Score ring with honest empty-states for newly registered users and persistent BP crisis alerts (`>= 180/120 mmHg`).
2. **Groq AI Health Companion (`/chat`)**
   - Powered by Groq LPU (`openai/gpt-oss-120b` with automatic `openai/gpt-oss-20b` fallback).
   - Dual client + server **longest-first PII redaction** (names, emergency contacts, phone numbers, emails, SSN/MRN, DOB, addresses) with a transparent **Privacy Inspector**.
   - Auto-generates clinical session titles and cryptographic `cs_chat_<hex>` session keys persisted in MySQL.
   - XSS-safe rich clinical Markdown renderer (styled tables, `==highlights==`, `**bold**`, `HbA~1c~` subscripts, superscripts, `<small>` notes) + 3 clickable follow-up suggestion chips.
   - Deterministic server-side emergency red-flag escalation (`BP >= 180/120`, chest pain, stroke, dyspnea) in both English and বাংলা.
3. **OCR + Groq Prescription Scanner (`/scanner`)**
   - Client-side `Tesseract.js` OCR + Groq structured JSON extraction with magic-byte image validation (PNG/JPEG/WEBP) and `HTTP 403`-locked private `uploads/` storage.
   - Mandatory **Human-in-the-Loop** confirmation gate before saving extracted drugs or lab markers into MySQL.
4. **Medications & Hybrid Drug-Interaction Safety (`/medications`)**
   - One-tap adherence logging, active/paused management, and a hybrid **Interaction Review** combining deterministic lethal-pair rules (`Warfarin + Aspirin/NSAIDs`, `Sildenafil + Nitrates`, `MAOI + SSRI`) with Groq pharmacology analysis in English & বাংলা.
5. **Cardiovascular Digital Twin (`/digital-twin`)**
   - Framingham 2008 10-year cardiovascular risk calculator with live interactive what-if sliders (target systolic BP, adherence %, daily walking, smoking cessation) persisted in MySQL.
6. **Health Records Timeline (`/records`)**
   - Searchable, filterable timeline across wearable readings, patient symptoms, scanned documents, medication changes, and unconfirmed AI insights.
7. **Settings & Portable Data Export (`/settings`)**
   - Profile management, privacy/wearable/reminder toggles, AI memory review, instant **English ↔ বাংলা** language toggle, dark/light theme, and live JSON export (`/api/export`).

---

## System Architecture

```mermaid
flowchart LR
  A["Browser SPA (PHP + Vanilla JS)<br/>Clean URLs · EN / বাংলা · Tesseract.js"] -->|HTTPS / Session Cookie| B["Apache .htaccess<br/>Clean Routes + 403 Vault"]
  B --> C["PHP REST API Layer<br/>auth · state · chat · med-check · scan"]
  C --> D["Security & Safety Gate<br/>Dual PII Redaction · Lethal-Pair & Emergency Rules"]
  D --> E[("MySQL / MariaDB<br/>14 Normalized InnoDB Tables")]
  D --> F["Groq LPU API<br/>openai/gpt-oss-120b → 20b Fallback"]
```

---

## Project Structure

```text
caresync-ai/
├── index.php                       # Dynamic PHP front-controller & SSR session bootstrap
├── .htaccess                       # Portable clean URLs + 403 protection for private dirs
├── .env.example                    # Environment variable template (copy to .env)
├── views/partials/                 # Reusable PHP layout partials (sidebar, header)
├── assets/
│   ├── styles/main.css             # Dark/light design system + rich AI chat typography
│   ├── images/                     # Brand icons & favicons
│   └── js/                         # Vanilla ES modules (app, store, api, privacy, i18n, pages/*)
├── backend/
│   ├── config/                     # database.php, bootstrap.php, env.php (PHP 7.4+ polyfills)
│   ├── services/                   # StateService.php, SeedService.php, GroqService.php
│   └── api/                        # auth, state, chat, med-check, scan, medications, records, vitals, export, health
├── database/
│   ├── caresync_ai.sql             # Full schema + 3 demo accounts (for local XAMPP/MySQL)
│   └── profreehost_import.sql      # Shared-hosting import (without CREATE DATABASE / USE)
└── uploads/                        # 403-locked private prescription upload vault
```

---

## Quick Start

### 1. Local Development (XAMPP / Apache + MySQL + PHP)
1. Clone this repository into your web root (e.g., `C:\xampp\htdocs\caresync-ai`).
2. Copy `.env.example` to `.env` and add your Groq API key:
   ```env
   groq_key=gsk_your_real_groq_key
   GROQ_MODEL=openai/gpt-oss-120b
   ```
3. Start Apache & MySQL, then import `database/caresync_ai.sql`:
   ```bash
   mysql -u root --default-character-set=utf8mb4 < database/caresync_ai.sql
   ```
4. Open `http://localhost/caresync-ai/` in your browser.

### 2. Shared Hosting Deployment (ProFreeHost / cPanel)
1. Import `database/profreehost_import.sql` into your pre-created database via phpMyAdmin.
2. Upload project files to `htdocs/` (or `public_html/`) and create `.env` on the server with your `groq_key` and `CARESYNC_DB_*` credentials.
3. Clean URLs and domain/protocol detection work automatically at any root or subfolder.

### Seeded Demo Accounts (Password: `123456`)

| Patient | Email | Phone | Seeded Focus |
| :--- | :--- | :--- | :--- |
| **Mohatamim** | `mohatamimhauq7@gmail.com` | `01518749114` | Hypertension & glucose tracking (12 vitals, 6 labs, 4 meds) |
| **Ayesha Rahman** | `ayesha.rahman@caresync.ai` | `01712345678` | Thyroid & wellness tracking (6 vitals, 4 labs, 2 meds) |
| **Rafiq Hasan** | `rafiq.hasan@caresync.ai` | `01898765432` | Cardiovascular prevention (6 vitals, 4 labs, 2 meds) |

*(Or register any brand-new account on `/signup` for a clean-slate profile.)*

---

## Team BlueDot — DUET, Gazipur

Built at **Dhaka University of Engineering & Technology, Gazipur (DUET)** for **International AI Builders Congress 2026**:

- **Md. Rafiuzzaman Rafi** — Team Lead & Product/UX Designer
- **Mohatamim Haque** — AI/ML Engineer & Full-Stack Developer
- **Avijit Mondal** — AI/ML Engineer
- **Nishan Das** — Product/UX Designer & Domain Expert

---

## Clinical Disclaimer

CareSync AI is an educational health-organization companion and does **not** diagnose medical conditions or replace licensed clinical care. Always consult a qualified physician or pharmacist before starting, stopping, or adjusting any medication.
