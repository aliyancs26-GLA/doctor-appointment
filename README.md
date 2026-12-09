# Doctor Appointment Booking System

## Objective
Let patients view a small clinic's published availability and book or cancel a confirmed slot, while giving reception staff a dedicated console to manage doctors, slots, appointments, and payments.

**Working Website URL:** https://doctor-appointment-six-tau.vercel.app

---

## Tech Stack
- **Frontend:** React + TypeScript + Vite (built with Google AI Studio, deployed on Vercel)
- **Backend & Database:** Firebase Cloud Firestore & Firebase Authentication
- **AI Feature:** Live **Google Gemini API** (AI Visit & Specialty Assistant)

---

## Data Model & `doctors` Storage
All records are persisted in **Firebase Cloud Firestore** across three core collections:
- `doctors(id, name, specialty)` — Stores all clinic doctors; created/edited by Reception Staff and publicly readable for browsing.
- `slots(id, doctor_id, start_at, end_at, max_members)` — Stores published time slots with configurable member capacity (`max_members`) so slots remain bookable until full.
- `appointments(id, slot_id, patient_id, status, reason, amount_paid, payment_status, payment_id)` — Stores bookings (`confirmed` / `cancelled`) and ₹300 demo payment/refund status.

---

## Users & Role Permissions
- **Clinic Patients (Patient Sign In / Sign Up):** Can browse doctors and available slots, sign in to pay the ₹300 booking fee and confirm a slot, and view or cancel their own appointments in **My Appointments**. Guest/anonymous booking is disabled to prevent fake bookings.
- **Reception Staff (Clinic Sign In / Sign Up):** Exclusive access to **Clinic Console** to add/edit doctors, publish availability slots with member capacity, and view/manage all clinic appointments and ₹300 payment/refund records.
- **Security:** Enforced at both the UI level and via **Firebase Firestore Security Rules** (`firestore.rules`).

---

## AI-Assisted Feature & Payment Transparency
- **AI Assistant:** Powered by the **live Google Gemini API** to recommend specialties and help patients summarize their visit reason.
- **₹300 Booking Fee & Refund Policy:** Implemented via a **clearly labelled Demo / Simulated Payment Gateway** (UPI/Card) to prevent fake bookings without requiring paid merchant keys. Cancelling a confirmed appointment automatically updates `payment_status` to `refunded` and frees up 1 spot in the slot.

---

## Setup & Seed Instructions
1. Clone the repository and run `npm install` followed by `npm run dev` (or visit the live Vercel URL above).
2. Configure Firebase Authentication (Google + Email/Password enabled) and Cloud Firestore.
3. **Seed Data:** On first load, the app automatically seeds initial `doctors` and upcoming `slots` (with `max_members` capacity) into Firestore. You can also use the **Reset Sample Data** option inside the app to re-seed at any time.

---

## Six Completed Test Results

| # | Test Case | Steps Performed | Expected Result | Status |
|:---|:---|:---|:---|:---|
| 1 | Filter doctors & AI helper | Searched doctors by specialty on **Find Doctor** and tested the Gemini AI assistant | Matching doctors display; AI returns relevant guidance | **PASS** |
| 2 | View open slots & capacity | Selected a doctor and opened **Available Slots** | Only open slots with remaining capacity (`booked < max_members`) appear | **PASS** |
| 3 | Patient sign-in, ₹300 payment & booking | Signed in as Patient, entered reason, completed ₹300 demo payment | Booking saved to Firestore, confirmation shown, remaining spots decrease by 1 | **PASS** |
| 4 | Prevent duplicate / full-slot booking | Attempted booking same slot twice as same patient / booking when full | Duplicate or over-capacity booking is blocked with validation error | **PASS** |
| 5 | Cancel appointment & refund | Opened **My Appointments** and clicked **Cancel** | Status changes to `cancelled`, payment updates to `refunded`, slot reopens 1 spot | **PASS** |
| 6 | Clinic Console staff management | Signed in as Reception Staff, added a doctor/slot, checked appointments | Doctor/slot saved to Firestore; ₹300 Paid/Refunded records visible in Console | **PASS** |
