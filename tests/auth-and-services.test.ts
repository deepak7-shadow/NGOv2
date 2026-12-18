import { describe, expect, it } from 'vitest';
import { validateUploadFile } from '../src/lib/supabase';
import { getDashboardRouteForRole } from '../src/services/auth.service';

describe('Auth Routing & Upload Validation', () => {
  it('routes users to the correct role-based dashboard', () => {
    expect(getDashboardRouteForRole('DONOR')).toBe('/donor/dashboard');
    expect(getDashboardRouteForRole('NGO')).toBe('/ngo/dashboard');
    expect(getDashboardRouteForRole('ADMIN')).toBe('/admin/dashboard');
  });

  it('validates file MIME types and size limits', () => {
    const validFile = { type: 'image/png', size: 1024 * 500 } as File;
    expect(() =>
      validateUploadFile(validFile, ['image/png', 'image/jpeg'], 2 * 1024 * 1024)
    ).not.toThrow();

    const invalidType = { type: 'application/x-msdownload', size: 1024 } as File;
    expect(() =>
      validateUploadFile(invalidType, ['image/png', 'image/jpeg'], 2 * 1024 * 1024)
    ).toThrow(/Unsupported file type/);

    const oversized = { type: 'image/png', size: 10 * 1024 * 1024 } as File;
    expect(() =>
      validateUploadFile(oversized, ['image/png', 'image/jpeg'], 2 * 1024 * 1024)
    ).toThrow(/exceeds maximum limit/);
  });
});
