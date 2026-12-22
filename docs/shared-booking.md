# FixRight shared booking — public request flow, automated booking disabled

The current estimate form and email workflow are preserved. The release adds a calendar-aware
request display to the form and bilingual chat: for now the chat checks a
single explicit date in YYYY-MM-DD format. The form still requests approval;
no browser can create a booking with a public token. Production is hard-locked
against automatic booking and live availability in this release. Both use a clear
manual-review fallback. Preview testing remains opt-in.

The trusted backend contract is POST /api/fixright-booking:
- availability: {"action":"availability","date":"2027-01-05"} returns only local
  time strings; availability is never a guarantee of reservation.
- book: Authorization: Bearer (server-only token), Content-Type: application/json.
  {"action":"book","request_id":"00000000-0000-4000-8000-000000000001",
  "date":"2027-01-05","time":"09:00","name":"Internal test","phone":"5550101234",
  "email":"","address":"Internal test address","service":"Internal test","description":""}
  A trusted caller must generate a fresh UUID per distinct customer request,
  retain it across retries, and store the original request independently
  (Netlify verified form or Retell's internal report). Never let a model invent
  or change the idempotency key. The return status is authoritative:
  confirmed only after the calendar write and DB state update are verified;
  unavailable (409) means ask for another preferred time; pending (503) means
  record a pending internal request and do not promise an appointment.
  Invalid requests are rejected. Never issue a new ID to retry an uncertain write.

All channels must serialize through the same PostgreSQL exclusion constraint.
The 60-minute intervals are half-open; 9:30 overlaps a 9:00 booking, but 10:00
does not. Slots start on the half hour, weekdays 9:00–16:00 Atlanta time.
The preview limits availability to a rolling 90-day window (proposed limit).
Google free/busy and database holds both count as occupied. Client names and
addresses are not returned by availability or stored in the reservation table.
A trusted system stores customer details in the private calendar upon booking.
Google Calendar manual edits are not atomic with PostgreSQL: while automated
reservations are enabled, staff should route changes through a single calendar
workflow; before directly changing existing appointments, pause reservations,
reconcile calendar and DB, then re-enable. A safe admin cancellation/rescheduling
and pending-report workflow must be implemented and tested before production.

## Setup and activation gate

1. Verify a dedicated FixRight Supabase project; do not use a debt or personal
   project. Apply booking-schema.sql only there after inspecting the database.
   Verify grants, RLS, and actual concurrent inserts across separate DB sessions.
2. Use a separate private **test** Google calendar and a verified test database
   for the Deploy Preview. Configure a Google OAuth client and offline refresh
   token with calendar.events and calendar.freebusy scopes under a business
   identity with access to the intended calendar. Do not expose credentials.
3. Configure these as server-only Netlify Functions variables, specifically for
   the preview context; no real customer data or production keys in previews:
   FIXRIGHT_BOOKING_CONTEXT=deploy-preview,
   FIXRIGHT_AVAILABILITY_ENABLED=true,
   FIXRIGHT_BOOKING_ENABLED=true,
   FIXRIGHT_BOOKING_TOKEN,
   FIXRIGHT_BOOKING_DIGEST_SECRET,
   FIXRIGHT_BOOKING_SUPABASE_URL,
   FIXRIGHT_BOOKING_SUPABASE_SECRET,
   FIXRIGHT_GOOGLE_CALENDAR_ID,
   FIXRIGHT_GOOGLE_CLIENT_ID,
   FIXRIGHT_GOOGLE_CLIENT_SECRET,
   FIXRIGHT_GOOGLE_REFRESH_TOKEN.
   Token and digest secret must be separately generated random values (32+
   characters). No values are included here. Supabase backend key must be
   secret/service_role; never use a public frontend variable. Turn on booking
   only after testing. Netlify environment changes need a new deploy; do not
   treat a flag change as an instantaneous stop until the deploy is active.
4. Wire the verified web submission, chat handoff and Luna's *draft* Retell
   custom functions to this shared service. Use only a server-side booking token
   and a stable request UUID. Do not expose the token to web clients. Remove or
   disable all direct-calendar booking paths on cutover. Validate reports,
   customer consent, retries, duplicate submissions and handling of pending
   requests. Existing production web submission remains a pending request.
5. Complete real end-to-end tests, including simultaneous web and telephone
   requests, failure after event creation, cancellations, manual busy periods,
   notification delivery, and a no-availability case. Test both English and Spanish.
6. Only after all tests pass and a cutover is approved, review a code change
   that explicitly permits production, then deploy production with
   separately scoped production credentials and retire the legacy iCloud
   automation (do not change it from this branch). Keep the existing manual
   estimate submission and phone system operational until then.

## Reconciliation

An uncertain or stranded holding row remains blocking until an authorized staff
member verifies the exact deterministic event ID in Google Calendar, without
repeating the insertion. If the event is present and matches the original
request and slot, mark confirmed. If the event is definitively absent, after
the original invocation is no longer running, release the hold and record
the request for review. Never release on timeouts or ambiguous API errors.
Do not manually remove confirmed database holds before the corresponding
calendar cancellation is verified. This draft has no automated reconciliation
or cancellation UI. No live booking should be enabled for customers yet.

## Tests

Run `node --test tests/booking.test.mjs`. Tests use isolated in-memory adapters;
they cover business-hour validation, DST, concurrency orchestration, overlap,
idempotency, timeouts, failure handling, privacy and the activation switch.
They do not replace testing the real SQL constraint, real OAuth credentials,
network functions, and Retell integration in a preview.
