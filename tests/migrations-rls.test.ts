import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const schemaSql = readFileSync(
  join(process.cwd(), 'supabase/migrations/20261218000001_initial_schema.sql'),
  'utf8'
);
const rlsSql = readFileSync(
  join(process.cwd(), 'supabase/migrations/20261218000002_rls_and_storage.sql'),
  'utf8'
);

const ALL_TABLES = [
  'profiles',
  'ngos',
  'ngo_documents',
  'campaigns',
  'donations',
  'item_requests',
  'item_donations',
  'payments',
  'impact_reports',
  'notifications',
  'reviews',
  'complaints',
  'donation_status_history',
  'admin_audit_logs',
];

describe('SQL Migrations & RLS Security Verification', () => {
  it('defines all 14 required tables', () => {
    for (const table of ALL_TABLES) {
      expect(schemaSql).toContain(`CREATE TABLE public.${table}`);
    }
  });

  it('enables Row Level Security on all 14 tables', () => {
    for (const table of ALL_TABLES) {
      expect(rlsSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it('blocks ADMIN self-registration in handle_new_user trigger', () => {
    expect(schemaSql).toContain("IF requested_role = 'NGO' THEN");
    expect(schemaSql).toContain("assigned_role := 'DONOR';");
    expect(schemaSql).toContain('CREATE TRIGGER on_auth_user_created');
  });

  it('restricts process_verified_payment RPC to service_role only', () => {
    expect(rlsSql).toContain(
      'REVOKE ALL ON FUNCTION public.process_verified_payment(TEXT, TEXT, BOOLEAN, JSONB)'
    );
    expect(rlsSql).toContain(
      'GRANT EXECUTE ON FUNCTION public.process_verified_payment(TEXT, TEXT, BOOLEAN, JSONB)\n  TO service_role;'
    );
  });

  it('configures all 5 storage buckets and keeps ngo-documents private', () => {
    expect(rlsSql).toContain("('ngo-documents', 'ngo-documents', FALSE");
    expect(rlsSql).toContain("('campaign-images', 'campaign-images', TRUE");
    expect(rlsSql).toContain("('ngo-logos', 'ngo-logos', TRUE");
    expect(rlsSql).toContain("('impact-report-images', 'impact-report-images', TRUE");
    expect(rlsSql).toContain("('user-avatars', 'user-avatars', TRUE");
  });
});
