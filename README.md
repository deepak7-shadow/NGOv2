# HopeSphere — NGO Donation & Impact Platform

HopeSphere is a full-stack NGO donation platform connecting donors with verified NGOs and communities in need. It supports **monetary donations (Razorpay)**, **essential physical item donations**, **NGO document verification**, **campaign management**, **auditable donation tracking**, and **impact reporting**.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, TypeScript, Tailwind CSS, React Router, Lucide Icons
- **Backend & Database:** Supabase (PostgreSQL, Auth, Storage, Realtime, Edge Functions)
- **Payments:** Razorpay (Server-side Order Creation, HMAC-SHA256 Signature Verification & Webhooks)
- **Validation & Testing:** Zod, Vitest

---

## Key Features

### 1. Role-Based Access Control (`DONOR`, `NGO`, `ADMIN`)
- **Donors:** Register/login, explore verified NGOs & campaigns, donate money (INR via Razorpay) or essential items, track donation status timelines, download receipts, view impact reports, and manage profile/avatar.
- **NGOs:** Register organization profile, upload private verification documents (`ngo-documents` bucket), create/publish campaigns (enforced by DB trigger for `Verified` NGOs only), manage item requests & physical donation workflows, and publish impact reports.
- **Admins:** Verify/reject NGOs with private document inspection, review/suspend campaigns, manage users, monitor payments/donations, resolve complaints, verify impact reports, and inspect `admin_audit_logs`.
- **Security:** `ADMIN` self-registration is blocked at the database trigger level (`handle_new_user`), Row Level Security (RLS) is enabled on all 14 tables, and payment settlement (`process_verified_payment`) is restricted to `service_role`.

### 2. Project Structure

```text
├── index.html
├── package.json
├── tailwind.config.js
├── vite.config.ts
├── .env.example
├── src/
│   ├── components/         # Navbar, Footer, ProtectedRoute, NotificationBell, RazorpayCheckoutButton, TrackingModal
│   ├── hooks/              # useAuth, useCampaigns, useDonations, useNotifications, useAsyncState
│   ├── lib/                # supabase.ts client & Zod validation.ts schemas
│   ├── pages/              # HomePage, AuthPages, ExplorePages, DonorDashboard, NgoDashboard, AdminDashboard
│   ├── services/           # Modular Supabase & Edge Function API services
│   └── types/              # TypeScript database interfaces
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 20261218000001_initial_schema.sql
│   │   └── 20261218000002_rls_and_storage.sql
│   └── functions/
│       ├── _shared/        # CORS, Auth guards, Razorpay HMAC helpers
│       ├── create-razorpay-order/
│       ├── verify-razorpay-payment/
│       ├── razorpay-webhook/
│       ├── admin-actions/
│       └── ngo-workflow/
└── tests/                  # Vitest unit, security, and migration verification tests
```

---

## Local Setup & Deployment

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your credentials:
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_RAZORPAY_KEY_ID=rzp_test_your_key_id
VITE_APP_URL=http://localhost:5173
```

### 3. Push Database Migrations to Supabase
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

### 4. Configure Edge Function Secrets & Deploy
```bash
npx supabase secrets set \
  RAZORPAY_KEY_ID=rzp_test_xxx \
  RAZORPAY_KEY_SECRET=xxx \
  RAZORPAY_WEBHOOK_SECRET=xxx

npx supabase functions deploy create-razorpay-order
npx supabase functions deploy verify-razorpay-payment
npx supabase functions deploy razorpay-webhook --no-verify-jwt
npx supabase functions deploy admin-actions
npx supabase functions deploy ngo-workflow
```

### 5. Run Locally, Build & Test
```bash
# Start development server
npm run dev

# Typecheck and production build
npm run build

# Run test suite
npm test
```

---

## Security Notes
- Never commit `.env` or expose `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, or `RAZORPAY_WEBHOOK_SECRET` in frontend code.
- Campaign fundraising totals are updated exclusively via the atomic, idempotent `process_verified_payment` RPC after server-side Razorpay signature verification.
