# SmartSociety — AI-Assisted Residential Community Management System

SmartSociety is a full-stack MERN (MongoDB, Express.js, React + Vite, Node.js) platform connecting residential society **Residents**, **Service Providers / Vendors**, and **Society Management (Admins)** with server-side **Google Gemini AI** automation.

## Key Features
- **3 Role-Based Portals**: Distinct workspaces for Residents, Vendors, and Society Management enforced by JWT authentication and backend RBAC middleware.
- **Service Marketplace & Booking**: Search and multi-criteria filter (category, price, rating, availability), conflict-checked time-slot bookings, status workflow (`Pending` -> `Accepted` -> `In Progress` -> `Completed`), and post-completion 1–5 star reviews.
- **Complaint Management**: Structured submissions with optional photo evidence (Cloudinary or local/data-URI fallback), department assignment, status tracking, and deterministic emergency safety flags.
- **5 AI Capabilities (Server-Side Google Gemini)**:
  1. Smart Service Classification (`POST /api/ai/classify-service`)
  2. Complaint Triage with deterministic safety override (`POST /api/ai/triage-complaint`)
  3. Weighted Vendor Recommendation Engine (`POST /api/ai/recommend-vendors`)
  4. Complaint Pattern Summary (`POST /api/ai/complaint-summary`)
  5. Safe Natural-Language Management Queries (`POST /api/ai/management-query`)
- **Community Directories**: Medical Doctors, Educational Tutors, and Gyms & Fitness Classes.
- **Live Analytics**: Recharts visualizations backed by real MongoDB aggregations.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your secrets:
   - `GEMINI_API_KEY`: Google Gemini API key (server-side only).
   - `MONGODB_URI`: MongoDB Atlas connection string (optional in development — automatically falls back to an in-memory MongoDB instance with seed data when omitted).
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Optional Cloudinary credentials for image uploads.

3. **Run in development (port 3000)**
   ```bash
   npm run dev
   ```

4. **Run unit tests**
   ```bash
   npx --yes tsx --test backend/utils/validationRules.test.ts
   ```

5. **Build for production**
   ```bash
   npm run build
   npm start
   ```

## Seeded Demo Accounts (Oakridge Residences)
- **Resident**: `resident@smartsociety.edu` / `SmartSociety@2026`
- **Vendor**: `vendor@smartsociety.edu` / `SmartSociety@2026`
- **Admin**: `admin@smartsociety.edu` / `SmartSociety@2026`

## REST API Overview
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/profile`
- **Residents & Units**: `GET/POST/PUT/DELETE /api/residents`, `GET/POST/PUT/DELETE /api/units`
- **Vendors & Categories**: `GET/POST/PUT/DELETE /api/categories`, `GET/POST/PUT /api/vendors`, `PATCH /api/vendors/:id/status`, `GET/PUT /api/vendors/me/profile`, `PATCH /api/vendors/me/availability`
- **Bookings & Reviews**: `GET/POST /api/bookings`, `PATCH /api/bookings/:id/status`, `POST /api/reviews`, `GET /api/reviews/vendor/:vendorId`, `GET /api/reviews/me`
- **Complaints & Departments**: `GET/POST /api/complaints`, `PATCH /api/complaints/:id`, `GET/POST/PUT/DELETE /api/departments`
- **Directories**: `GET/POST/PUT/DELETE /api/doctors`, `/api/tutors`, `/api/gyms`
- **Analytics**: `GET /api/analytics/resident`, `GET /api/analytics/vendor`, `GET /api/analytics/admin`
- **AI**: `POST /api/ai/classify-service`, `/api/ai/triage-complaint`, `/api/ai/recommend-vendors`, `/api/ai/complaint-summary`, `/api/ai/management-query`

## Deployment
- **Database**: Create a cluster on MongoDB Atlas and set `MONGODB_URI`.
- **Backend (Render)**: Deploy as a Node Web Service with `npm run build && npm start` and set `MONGODB_URI`, `GEMINI_API_KEY`, `JWT_SECRET`, and `APP_URL`.
- **Frontend (Vercel)**: Build `dist/` via `npm run build` or deploy the unified Express + Vite app.
