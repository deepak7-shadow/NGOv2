import { describe, expect, it } from 'vitest';
import {
  campaignSchema,
  complaintSchema,
  impactReportSchema,
  itemDonationSchema,
  monetaryDonationSchema,
  ngoProfileSchema,
  registerSchema,
} from '../src/lib/validation';

describe('Input Validation & Security Rules', () => {
  it('allows DONOR and NGO registration, and rejects ADMIN role', () => {
    const donor = registerSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.com',
      password: 'Password123',
      role: 'DONOR',
    });
    expect(donor.success).toBe(true);

    const ngo = registerSchema.safeParse({
      fullName: 'Priya Nair',
      email: 'priya@ngohope.org',
      password: 'Password123',
      role: 'NGO',
    });
    expect(ngo.success).toBe(true);

    const adminAttempt = registerSchema.safeParse({
      fullName: 'Attacker',
      email: 'evil@example.com',
      password: 'Password123',
      role: 'ADMIN',
    });
    expect(adminAttempt.success).toBe(false);
  });

  it('rejects weak passwords during registration', () => {
    const weak = registerSchema.safeParse({
      fullName: 'Test User',
      email: 'test@example.com',
      password: 'short',
    });
    expect(weak.success).toBe(false);
  });

  it('validates NGO profile fields and pincode format', () => {
    const valid = ngoProfileSchema.safeParse({
      organization_name: 'Hope Care Foundation',
      registration_number: 'REG-2026-001',
      contact_email: 'contact@hopecare.org',
      contact_phone: '9876543210',
      address: '123 MG Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
    });
    expect(valid.success).toBe(true);

    const badPin = ngoProfileSchema.safeParse({
      organization_name: 'Hope Care Foundation',
      registration_number: 'REG-2026-001',
      contact_email: 'contact@hopecare.org',
      contact_phone: '9876543210',
      address: '123 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: 'ABC',
    });
    expect(badPin.success).toBe(false);
  });

  it('validates campaign dates and target amount', () => {
    const valid = campaignSchema.safeParse({
      ngo_id: '11111111-1111-4111-8111-111111111111',
      title: 'Books for Rural Schools',
      description: 'Providing textbooks and notebooks to 500 students.',
      category: 'Education',
      target_amount: 100000,
      start_date: '2026-12-20',
      end_date: '2027-02-20',
    });
    expect(valid.success).toBe(true);

    const badDates = campaignSchema.safeParse({
      ngo_id: '11111111-1111-4111-8111-111111111111',
      title: 'Invalid Date Campaign',
      description: 'Providing textbooks and notebooks to 500 students.',
      category: 'Education',
      target_amount: 100000,
      start_date: '2027-02-20',
      end_date: '2026-12-20',
    });
    expect(badDates.success).toBe(false);
  });

  it('enforces monetary donation amount bounds', () => {
    expect(
      monetaryDonationSchema.safeParse({
        campaignId: '11111111-1111-4111-8111-111111111111',
        amount: 500,
      }).success
    ).toBe(true);

    expect(
      monetaryDonationSchema.safeParse({
        campaignId: '11111111-1111-4111-8111-111111111111',
        amount: 0,
      }).success
    ).toBe(false);

    expect(
      monetaryDonationSchema.safeParse({
        campaignId: '11111111-1111-4111-8111-111111111111',
        amount: -100,
      }).success
    ).toBe(false);
  });

  it('validates physical item donation inputs', () => {
    expect(
      itemDonationSchema.safeParse({
        item_request_id: '11111111-1111-4111-8111-111111111111',
        item_name: 'Winter Blankets',
        quantity: 10,
        item_condition: 'New',
        delivery_method: 'Pickup Requested',
      }).success
    ).toBe(true);

    expect(
      itemDonationSchema.safeParse({
        item_request_id: '11111111-1111-4111-8111-111111111111',
        item_name: 'Winter Blankets',
        quantity: 0,
        item_condition: 'New',
        delivery_method: 'Drop-off',
      }).success
    ).toBe(false);
  });

  it('validates impact reports and complaints', () => {
    expect(
      impactReportSchema.safeParse({
        ngo_id: '11111111-1111-4111-8111-111111111111',
        campaign_id: '22222222-2222-4222-8222-222222222222',
        title: 'Q1 Distribution Summary',
        description: 'Distributed 500 school kits across 5 village schools.',
        amount_utilized: 45000,
      }).success
    ).toBe(true);

    expect(
      complaintSchema.safeParse({
        subject: 'Delayed receipt',
        description: 'Did not receive receipt for my donation yet.',
      }).success
    ).toBe(true);
  });
});
