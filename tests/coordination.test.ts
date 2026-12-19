import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rankAlternativeRequirements } from '../src/lib/coordinationScoring';
import type { NgoRequirement } from '../src/types/coordination';

const coordSql = readFileSync(
  join(process.cwd(), 'supabase/migrations/20261219000003_community_coordination.sql'),
  'utf8'
);

const makeReq = (overrides: Partial<NgoRequirement>): NgoRequirement => ({
  id: 'req-0',
  ngo_id: 'ngo-0',
  campaign_id: null,
  title: 'Winter Blankets Drive',
  resource_name: 'Blankets',
  category: 'Blankets',
  description: 'Warm blankets for families',
  required_quantity: 500,
  committed_quantity: 300,
  received_quantity: 200,
  distributed_quantity: 0,
  urgency: 'Medium',
  location: 'Bengaluru, Karnataka',
  required_by: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
  image_url: null,
  status: 'Active',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ngos: {
    id: 'ngo-0',
    organization_name: 'Hope Foundation',
    city: 'Bengaluru',
    state: 'Karnataka',
    verification_status: 'Verified',
  },
  ...overrides,
});

describe('Community Need Coordination Engine', () => {
  it('defines all 5 coordination tables with RLS enabled', () => {
    const tables = [
      'ngo_requirements',
      'requirement_contributions',
      'redistribution_requests',
      'fulfilment_evidence',
      'coordination_alerts',
    ];
    for (const table of tables) {
      expect(coordSql).toContain(`CREATE TABLE public.${table}`);
      expect(coordSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it('restricts coordination RPCs to service_role and creates private fulfilment-evidence bucket', () => {
    expect(coordSql).toContain('REVOKE ALL ON FUNCTION public.submit_requirement_contribution');
    expect(coordSql).toContain('REVOKE ALL ON FUNCTION public.update_contribution_fulfilment');
    expect(coordSql).toMatch(/'fulfilment-evidence',\s*'fulfilment-evidence',\s*FALSE/);
  });

  it('ranks alternative NGO requirements using weighted 35/25/20/10/10 scoring', () => {
    const source = makeReq({ id: 'src', resource_name: 'Blankets', location: 'Bengaluru, Karnataka' });

    const highMatch = makeReq({
      id: 'cand-a',
      resource_name: 'Blankets',
      urgency: 'High',
      location: 'Bengaluru, Karnataka',
      required_quantity: 200,
      committed_quantity: 50, // 150 needed
      ngos: {
        id: 'ngo-a',
        organization_name: 'NGO A',
        city: 'Bengaluru',
        state: 'Karnataka',
        verification_status: 'Verified',
      },
    });

    const lowerMatch = makeReq({
      id: 'cand-b',
      resource_name: 'Warm Clothes',
      category: 'Clothes',
      urgency: 'Low',
      location: 'Delhi, Delhi',
      required_quantity: 100,
      committed_quantity: 0,
      required_by: new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10),
      ngos: {
        id: 'ngo-b',
        organization_name: 'NGO B',
        city: 'Delhi',
        state: 'Delhi',
        verification_status: 'Verified',
      },
    });

    const ranked = rankAlternativeRequirements(source, [lowerMatch, highMatch], 200);
    expect(ranked).toHaveLength(2);
    expect(ranked[0].requirement.id).toBe('cand-a');
    expect(ranked[0].match_score).toBeGreaterThan(ranked[1].match_score);
    expect(ranked[0].recommended_quantity).toBe(150);
    expect(ranked[0].explanation).toContain('NGO A');
  });
});
