import { z } from 'zod';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  email: z.string().trim().email('Valid email address is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  phone: z.string().trim().min(7).max(15).optional().or(z.literal('')),
  role: z.enum(['DONOR', 'NGO']).default('DONOR'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
});

export const ngoProfileSchema = z.object({
  organization_name: z.string().trim().min(2, 'Organization name is required'),
  registration_number: z.string().trim().min(3, 'Registration number is required'),
  description: z.string().trim().max(2000).optional(),
  contact_email: z.string().trim().email('Valid contact email is required'),
  contact_phone: z.string().trim().min(7, 'Valid contact phone is required').max(15),
  address: z.string().trim().min(5, 'Address is required'),
  city: z.string().trim().min(2, 'City is required'),
  state: z.string().trim().min(2, 'State is required'),
  pincode: z.string().trim().regex(/^[0-9]{5,10}$/, 'Pincode must be 5 to 10 digits'),
});

export const campaignSchema = z
  .object({
    ngo_id: z.string().uuid(),
    title: z.string().trim().min(3, 'Title must be at least 3 characters'),
    description: z.string().trim().min(10, 'Description must be at least 10 characters'),
    category: z.enum([
      'Education',
      'Healthcare',
      'Food and Hunger',
      'Child Welfare',
      'Environment',
      'Disaster Relief',
      'Animal Welfare',
      'Other',
    ]),
    target_amount: z.number().positive('Target amount must be greater than 0').max(100_000_000),
    start_date: z.string().min(1, 'Start date is required'),
    end_date: z.string().min(1, 'End date is required'),
    status: z.enum(['Draft', 'Pending Review', 'Active', 'Completed']).default('Draft'),
  })
  .refine((data) => new Date(data.end_date) >= new Date(data.start_date), {
    message: 'End date must be on or after start date',
    path: ['end_date'],
  });

export const monetaryDonationSchema = z.object({
  campaignId: z.string().uuid('Invalid campaign ID'),
  amount: z.number().min(1, 'Minimum donation is INR 1').max(10_000_000, 'Maximum single donation is INR 1,00,00,000'),
  donorMessage: z.string().trim().max(500).optional(),
});

export const itemDonationSchema = z.object({
  item_request_id: z.string().uuid('Invalid item request ID'),
  item_name: z.string().trim().min(2),
  quantity: z.number().int().positive('Quantity must be at least 1'),
  item_condition: z.enum(['New', 'Like New', 'Gently Used']),
  delivery_method: z.enum(['Drop-off', 'Pickup Requested', 'Courier']),
  notes: z.string().trim().max(500).optional(),
});

export const impactReportSchema = z.object({
  ngo_id: z.string().uuid(),
  campaign_id: z.string().uuid(),
  title: z.string().trim().min(3),
  description: z.string().trim().min(10),
  distribution_details: z.string().trim().max(2000).optional(),
  amount_utilized: z.number().min(0),
});

export const complaintSchema = z.object({
  campaign_id: z.string().uuid().optional().nullable(),
  subject: z.string().trim().min(3),
  description: z.string().trim().min(10),
});
