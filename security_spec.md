# Security Specification: Serene Health Clinic Booking System

## 1. Data Invariants
1. **Doctor Directory Isolation**: Only Clinic (Reception Staff) accounts can create, update, or remove `/doctors/{doctorId}` records. Active doctors contain no patient PII and are publicly readable.
2. **Slot Capacity & Duplicate Booking Prevention**: Every slot enforces `max_members >= 1` and `0 <= booked_count <= max_members`. Booking increments `booked_count` by 1 atomically alongside creating a confirmed, ₹300-paid `/appointments/{appointmentId}` and a `/slots/{slotId}/members/{patientId}` lock so the same patient cannot book the same slot twice.
3. **Mandatory ₹300 Payment & Refund Sync**: Every new confirmed appointment must record `amount_paid == 300`, `payment_status == 'paid'`, and a valid `payment_id`. Cancelling a confirmed appointment atomically transitions `status` to `'cancelled'`, `payment_status` to `'refunded'`, decrements `booked_count` by 1, and removes the patient's slot member lock.
4. **Appointment Ownership & PII Isolation**: Patients can only read (`get` and `list`) appointments where `resource.data.patient_id == request.auth.uid`. Clinic Staff can read and manage all clinic appointments and payment records.
5. **Role Separation (Patient vs Clinic Staff)**: Existing `'patient'` accounts cannot elevate their `/users/{uid}.role` to `'staff'` or write into `/staff/{uid}` after profile creation.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Booking / Read**: Anonymous visitor attempts `create` or `list` on `/appointments` -> `PERMISSION_DENIED`.
2. **Cross-Patient Appointment Read**: Patient A attempts `get` on Patient B's `/appointments/{id}` -> `PERMISSION_DENIED`.
3. **Cross-Patient Appointment Create (Identity Spoofing)**: Patient A sets `patient_id: "patient_b"` when creating an appointment -> `PERMISSION_DENIED`.
4. **Duplicate Slot Booking**: Patient A attempts to book the same `slot_id` a second time while `/slots/{slotId}/members/{patientA}` exists -> `PERMISSION_DENIED`.
5. **Over-Capacity Booking**: Patient attempts to book a slot where `booked_count >= max_members` -> `PERMISSION_DENIED`.
6. **Zero-Fee / Unpaid Booking Bypass**: Patient submits an appointment with `amount_paid: 0` or `payment_status: "refunded"` on create -> `PERMISSION_DENIED`.
7. **Self-Role Escalation**: Existing Patient updates `/users/{uid}` to `role: "staff"` or writes `/staff/{uid}` -> `PERMISSION_DENIED`.
8. **Shadow Field Injection**: Client sends `{ ...validAppointment, discountBypass: true }` -> `PERMISSION_DENIED`.
9. **Non-Atomic Slot Counter Tampering**: Patient updates `/slots/{slotId}` `booked_count` without creating or cancelling a valid appointment in the same batch -> `PERMISSION_DENIED`.
10. **Cancelled Appointment Reactivation**: Patient updates a `'cancelled'` / `'refunded'` appointment back to `'confirmed'` / `'paid'` -> `PERMISSION_DENIED`.
11. **Unverified Admin Email Spoofing**: Unverified user matching bootstrapped staff email attempts doctor write -> `PERMISSION_DENIED`.
12. **Client Timestamp Spoofing**: Client sets `createdAt` to an arbitrary timestamp instead of `request.time` -> `PERMISSION_DENIED`.
