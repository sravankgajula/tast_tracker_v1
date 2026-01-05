# Task Tracker (Firebase Auth + Firestore) — Next.js (App Router)

This repo gives you:
- Firebase Auth (Email/Password)
- Firestore database (tasks, comments, history)
- Role rules:
  - **Owner** (requesterEmail) can edit/delete task fields
  - **Assignee** can change status + add comments
  - Both can view task + timeline
- Dashboard: stats, search, filters, kanban, create task, full-screen edit overlay
- Task detail page: actions + edit/delete (owner) + comments + history
- CSV export endpoint (server-side) using Firebase Admin

Designed to deploy on **Firebase App Hosting**.

## Quick Start (Local)
1) Install Node.js LTS (>= 20)
2) `npm install`
3) Create `.env.local` (see `.env.example`)
4) `npm run dev`

## Deploy (Firebase App Hosting)
See `docs/DEPLOY_APP_HOSTING.md`

## Firestore setup / "tables"
Firestore is NoSQL — you create **collections** (not tables). See `docs/FIRESTORE_SETUP.md`.
