import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Flag,
  Heart,
  HeartHandshake,
  Leaf,
  Lock,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Umbrella,
  Users,
  Utensils,
} from 'lucide-react';
import { RazorpayCheckoutButton } from '../components/RazorpayCheckoutButton';
import { StatusBadge } from '../components/StatusBadge';
import { useCampaigns } from '../hooks/useCampaigns';
import { getSupabaseClient } from '../lib/supabase';
import { engagementService } from '../services/engagement.service';
import type { CampaignCategory } from '../types/database';

const QUICK_CAUSES: { label: string; category: CampaignCategory; icon: React.ReactNode }[] = [
  { label: 'Education', category: 'Education', icon: <BookOpen className="h-4 w-4" /> },
  { label: 'Healthcare', category: 'Healthcare', icon: <Stethoscope className="h-4 w-4" /> },
  { label: 'Food', category: 'Food and Hunger', icon: <Utensils className="h-4 w-4" /> },
  { label: 'Child Welfare', category: 'Child Welfare', icon: <Users className="h-4 w-4" /> },
  { label: 'Environment', category: 'Environment', icon: <Leaf className="h-4 w-4" /> },
  { label: 'Disaster Relief', category: 'Disaster Relief', icon: <Umbrella className="h-4 w-4" /> },
];

const PRESET_AMOUNTS = [100, 250, 500, 1000];

const IMPACT_COPY: Record<number, string> = {
  100: 'can provide essential notebooks and stationery for a student.',
  250: 'can provide nutritious meals for a child for a week.',
  500: 'can help support learning materials for a child.',
  1000: 'can fund a basic health checkup and medicine kit for a family.',
};

export const HomePage: React.FC = () => {
  const { campaigns, loading: campaignsLoading } = useCampaigns();
  const [frequency, setFrequency] = useState<'once' | 'monthly'>('once');
  const [selectedCause, setSelectedCause] = useState<CampaignCategory>('Education');
  const [selectedAmount, setSelectedAmount] = useState<number>(500);
  const [isCustomAmount, setIsCustomAmount] = useState(false);
  const [customAmountInput, setCustomAmountInput] = useState('500');

  const [stats, setStats] = useState({
    verifiedNgos: 0,
    activeCampaigns: 0,
    donationsMade: 0,
  });

  // Contact / complaint quick form
  const [contactSubject, setContactSubject] = useState('');
  const [contactDesc, setContactDesc] = useState('');
  const [contactMsg, setContactMsg] = useState<string | null>(null);
  const [contactErr, setContactErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const [{ count: ngoCount }, { count: campCount }, { count: donCount }] = await Promise.all([
          supabase.from('ngos').select('*', { count: 'exact', head: true }).eq('verification_status', 'Verified'),
          supabase.from('campaigns').select('*', { count: 'exact', head: true }).eq('status', 'Active'),
          supabase.from('donations').select('*', { count: 'exact', head: true }).eq('status', 'Successful'),
        ]);
        if (active) {
          setStats({
            verifiedNgos: ngoCount ?? 0,
            activeCampaigns: campCount ?? 0,
            donationsMade: donCount ?? 0,
          });
        }
      } catch {
        // Keep 0 counts when env is unconfigured
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const matchedCampaign =
    campaigns.find((c) => c.category === selectedCause && c.status === 'Active') ||
    campaigns.find((c) => c.status === 'Active');

  const effectiveAmount = isCustomAmount ? Number(customAmountInput) || 0 : selectedAmount;
  const impactText =
    IMPACT_COPY[effectiveAmount] || 'directly supports verified NGO relief and community programs.';

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactMsg(null);
    setContactErr(null);
    try {
      await engagementService.submitComplaint({
        subject: contactSubject,
        description: contactDesc,
      });
      setContactMsg('Your message/report has been submitted to our team.');
      setContactSubject('');
      setContactDesc('');
    } catch (err) {
      setContactErr(
        err instanceof Error ? err.message : 'Please login first to submit a support request.'
      );
    }
  };

  return (
    <div>
      {/* HERO SECTION (Matches Figma Screenshot) */}
      <section className="hope-hero-bg relative overflow-hidden border-b border-[#EBD5FF]/60 py-12 lg:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Left Hero Copy & Stats */}
          <div className="relative lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#EBD5FF] bg-white/90 px-4 py-1.5 text-[11px] font-bold tracking-wider text-[#7629D9] shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              GIVE HOPE. SHARE HAPPINESS. CHANGE LIVES.
            </div>

            <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight text-[#191322] sm:text-5xl lg:text-[56px]">
              Every Act of Kindness Creates a{' '}
              <span className="hope-gradient-text">Brighter Future.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#645A75] sm:text-lg">
              Be the reason someone smiles today. Discover trusted NGOs, support meaningful causes,
              and transform lives through the power of giving.
            </p>

            {/* Decorative floating heart matching Figma */}
            <div className="pointer-events-none absolute right-2 top-56 hidden h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#A855F7] to-[#7629D9] opacity-85 shadow-hope-glow lg:flex">
              <Heart className="h-7 w-7 fill-white text-white" />
            </div>

            {/* Hero CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/campaigns"
                className="inline-flex items-center gap-2 rounded-xl hope-gradient-btn px-6 py-3.5 text-sm font-bold text-white shadow-hope-glow transition"
              >
                Explore Campaigns
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/ngos"
                className="inline-flex items-center gap-2 rounded-xl border border-[#EBD5FF] bg-white px-6 py-3.5 text-sm font-bold text-[#191322] shadow-sm transition hover:bg-[#FBF7FF]"
              >
                <Users className="h-4 w-4 text-[#7629D9]" />
                Discover NGOs
              </Link>
            </div>

            {/* 4 Floating Stat Cards */}
            <div className="mt-10 grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="hope-glass flex items-center gap-4 rounded-2xl p-4 shadow-hope-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FBF7FF] text-[#7629D9]">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-lg font-extrabold text-[#191322]">
                    {stats.donationsMade > 0 ? stats.donationsMade * 4 : '—'}
                  </p>
                  <p className="text-xs font-medium text-[#645A75]">Lives Supported</p>
                </div>
              </div>

              <div className="hope-glass flex items-center gap-4 rounded-2xl p-4 shadow-hope-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FBF7FF] text-[#7629D9]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-lg font-extrabold text-[#191322]">{stats.verifiedNgos}</p>
                  <p className="text-xs font-medium text-[#645A75]">Verified NGOs</p>
                </div>
              </div>

              <div className="hope-glass flex items-center gap-4 rounded-2xl p-4 shadow-hope-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FBF7FF] text-[#7629D9]">
                  <Flag className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-lg font-extrabold text-[#191322]">{stats.activeCampaigns}</p>
                  <p className="text-xs font-medium text-[#645A75]">Active Campaigns</p>
                </div>
              </div>

              <div className="hope-glass flex items-center gap-4 rounded-2xl p-4 shadow-hope-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FBF7FF] text-[#7629D9]">
                  <Heart className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-lg font-extrabold text-[#191322]">{stats.donationsMade}</p>
                  <p className="text-xs font-medium text-[#645A75]">Donations Made</p>
                </div>
              </div>
            </div>

            <p className="mt-6 flex items-center gap-2 text-xs font-medium text-[#645A75]">
              <ShieldCheck className="h-4 w-4 text-[#7629D9]" />
              Built for thoughtful, transparent giving
            </p>
          </div>

          {/* Right Interactive Donation Card */}
          <div className="lg:col-span-5">
            <div className="rounded-[28px] border border-[#EBD5FF] bg-white p-5 shadow-hope sm:p-6">
              {/* Humanitarian Banner */}
              <div className="relative h-40 overflow-hidden rounded-2xl bg-gradient-to-br from-[#4B168C] via-[#7629D9] to-[#A855F7]">
                <img
                  src={
                    matchedCampaign?.image_url ||
                    'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=900&q=80'
                  }
                  alt="Smiling children supported by HopeSphere"
                  className="h-full w-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                  <Heart className="h-3.5 w-3.5 text-[#F5B8F4]" />
                  Small acts, brighter futures
                </div>
              </div>

              <h2 className="mt-4 text-xl font-extrabold text-[#191322]">Make a Difference Today</h2>
              <p className="text-xs text-[#645A75]">Support a cause close to your heart.</p>

              {/* Frequency Toggle */}
              <div className="mt-4 grid grid-cols-2 rounded-xl bg-[#F3E8FF]/70 p-1">
                <button
                  type="button"
                  onClick={() => setFrequency('once')}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    frequency === 'once'
                      ? 'bg-white text-[#191322] shadow-sm'
                      : 'text-[#645A75] hover:text-[#191322]'
                  }`}
                >
                  Give Once
                </button>
                <button
                  type="button"
                  onClick={() => setFrequency('monthly')}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    frequency === 'monthly'
                      ? 'bg-white text-[#191322] shadow-sm'
                      : 'text-[#645A75] hover:text-[#191322]'
                  }`}
                >
                  Give Monthly
                </button>
              </div>

              {/* Choose a Cause */}
              <div className="mt-4">
                <p className="text-xs font-bold text-[#191322]">Choose a cause</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {QUICK_CAUSES.map((c) => {
                    const active = selectedCause === c.category;
                    return (
                      <button
                        key={c.category}
                        type="button"
                        onClick={() => setSelectedCause(c.category)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-semibold transition ${
                          active
                            ? 'border-[#7629D9] bg-[#F3E8FF] text-[#4B168C]'
                            : 'border-[#EBD5FF] bg-white text-[#4B4458] hover:bg-[#FBF7FF]'
                        }`}
                      >
                        {c.icon}
                        <span className="truncate">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Select an Amount */}
              <div className="mt-4">
                <p className="text-xs font-bold text-[#191322]">Select an amount</p>
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {PRESET_AMOUNTS.map((amt) => {
                    const active = !isCustomAmount && selectedAmount === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setIsCustomAmount(false);
                          setSelectedAmount(amt);
                        }}
                        className={`rounded-xl border py-2 text-xs font-bold transition ${
                          active
                            ? 'border-[#7629D9] bg-[#7629D9] text-white shadow-sm'
                            : 'border-[#EBD5FF] bg-white text-[#191322] hover:bg-[#FBF7FF]'
                        }`}
                      >
                        ₹{amt.toLocaleString('en-IN')}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setIsCustomAmount(true)}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      isCustomAmount
                        ? 'border-[#7629D9] bg-[#7629D9] text-white shadow-sm'
                        : 'border-[#EBD5FF] bg-white text-[#191322] hover:bg-[#FBF7FF]'
                    }`}
                  >
                    Custom
                  </button>
                </div>

                {isCustomAmount && (
                  <input
                    type="number"
                    min={1}
                    value={customAmountInput}
                    onChange={(e) => setCustomAmountInput(e.target.value)}
                    placeholder="Enter amount in INR"
                    className="mt-2 w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm font-semibold text-[#191322] focus:border-[#7629D9] focus:outline-none"
                  />
                )}
              </div>

              {/* Impact Strip */}
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#FBF7FF] px-3 py-2.5 text-xs text-[#4B168C]">
                <Sparkles className="h-4 w-4 shrink-0 text-[#7629D9]" />
                <span>
                  <strong className="font-bold">₹{effectiveAmount.toLocaleString('en-IN')}</strong>{' '}
                  {impactText}
                </span>
              </div>

              {/* Donate CTA */}
              <div className="mt-4">
                {matchedCampaign ? (
                  <RazorpayCheckoutButton
                    campaignId={matchedCampaign.id}
                    campaignTitle={matchedCampaign.title}
                    amount={effectiveAmount}
                    donorMessage={
                      frequency === 'monthly'
                        ? `Recurring pledge (${selectedCause})`
                        : `Quick donation (${selectedCause})`
                    }
                  />
                ) : (
                  <Link
                    to="/campaigns"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl hope-gradient-btn px-5 py-3.5 text-sm font-bold text-white shadow-hope-glow"
                  >
                    <Heart className="h-4 w-4" />
                    Browse Active Campaigns
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#645A75]">
                <Lock className="h-3 w-3 text-[#7629D9]" />
                Secured by Razorpay · Verified server-side settlement
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED CAMPAIGNS */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD5FF] bg-white px-3 py-1 text-[11px] font-bold tracking-wider text-[#7629D9]">
              <Sparkles className="h-3.5 w-3.5" />
              MAKE AN IMPACT
            </div>
            <h2 className="mt-3 text-3xl font-extrabold text-[#191322]">Featured Campaigns</h2>
          </div>
          <Link
            to="/campaigns"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#7629D9] hover:underline"
          >
            View all campaigns
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {campaignsLoading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-80 animate-pulse rounded-3xl bg-[#F3E8FF]/60" />
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-10 text-center">
            <p className="text-sm font-medium text-[#645A75]">
              No active campaigns are published yet. Verified NGOs can create campaigns from their dashboard.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {campaigns.slice(0, 6).map((c) => {
              const pct = Math.min(100, Math.round((Number(c.amount_raised) / Number(c.target_amount)) * 100));
              return (
                <Link
                  key={c.id}
                  to={`/campaigns/${c.id}`}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-[#EBD5FF] bg-white shadow-hope-sm transition hover:-translate-y-1 hover:shadow-hope"
                >
                  <div className="relative h-48 bg-[#F3E8FF]">
                    <img
                      src={
                        c.image_url ||
                        'https://images.unsplash.com/photo-1532629345422-7515f3d16bb6?auto=format&fit=crop&w=800&q=80'
                      }
                      alt={c.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-[#4B168C]">
                      {c.category}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#7629D9]">
                        {c.ngos?.organization_name ?? 'Verified NGO'}
                      </span>
                      <StatusBadge status={c.status} />
                    </div>
                    <h3 className="mt-2 line-clamp-1 text-lg font-extrabold text-[#191322]">
                      {c.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs text-[#645A75]">{c.description}</p>

                    <div className="mt-auto pt-4">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3E8FF]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#7629D9] to-[#A855F7]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs font-bold">
                        <span className="text-[#191322]">
                          ₹{Number(c.amount_raised).toLocaleString('en-IN')} raised
                        </span>
                        <span className="text-[#645A75]">
                          of ₹{Number(c.target_amount).toLocaleString('en-IN')} ({pct}%)
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="border-y border-[#EBD5FF] bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <span className="rounded-full bg-[#F3E8FF] px-3.5 py-1 text-xs font-bold text-[#7629D9]">
              TRANSPARENT WORKFLOW
            </span>
            <h2 className="mt-3 text-3xl font-extrabold text-[#191322]">How HopeSphere Works</h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: <ShieldCheck className="h-6 w-6 text-[#7629D9]" />,
                title: '1. Verified NGOs Only',
                desc: 'Every NGO submits registration, 80G/12A, and bank documents to private storage for admin verification before publishing.',
              },
              {
                icon: <HeartHandshake className="h-6 w-6 text-[#7629D9]" />,
                title: '2. Money or Essential Items',
                desc: 'Contribute securely via Razorpay in INR or pledge clothes, books, food, and medicines to active NGO item requests.',
              },
              {
                icon: <CheckCircle2 className="h-6 w-6 text-[#7629D9]" />,
                title: '3. Track & View Impact',
                desc: 'Follow every donation status transition, download verified receipts, and read campaign impact reports.',
              },
            ].map((step) => (
              <div
                key={step.title}
                className="rounded-3xl border border-[#EBD5FF] bg-[#FBF7FF] p-6 shadow-hope-sm"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-sm">
                  {step.icon}
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-[#191322]">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#645A75]">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ABOUT US & CONTACT */}
      <section id="about-us" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope-sm">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#F3E8FF] px-3 py-1 text-xs font-bold text-[#7629D9]">
              <Building2 className="h-3.5 w-3.5" />
              ABOUT HOPESPHERE
            </div>
            <h2 className="mt-4 text-2xl font-extrabold text-[#191322]">
              Built for Trust, Accountability & Real-World Impact
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#645A75]">
              HopeSphere bridges the gap between generous donors and grassroots organizations. With
              server-verified Razorpay payments, strict PostgreSQL Row Level Security, and
              auditable impact reporting, every rupee and essential item reaches communities in need.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="rounded-xl hope-gradient-btn px-5 py-2.5 text-sm font-bold text-white shadow-hope-sm"
              >
                Join as a Donor
              </Link>
              <Link
                to="/register?role=NGO"
                className="rounded-xl border border-[#EBD5FF] bg-[#FBF7FF] px-5 py-2.5 text-sm font-bold text-[#4B168C]"
              >
                Register Your NGO
              </Link>
            </div>
          </div>

          <form
            id="contact"
            onSubmit={handleContactSubmit}
            className="rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope-sm"
          >
            <h3 className="text-xl font-extrabold text-[#191322]">Contact or Report a Concern</h3>
            <p className="mt-1 text-xs text-[#645A75]">
              Signed-in users can submit support inquiries or campaign complaints directly to admins.
            </p>
            <div className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={contactSubject}
                onChange={(e) => setContactSubject(e.target.value)}
                placeholder="Subject"
                className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
              />
              <textarea
                rows={3}
                required
                value={contactDesc}
                onChange={(e) => setContactDesc(e.target.value)}
                placeholder="Describe your question or concern..."
                className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl hope-gradient-btn px-5 py-2.5 text-sm font-bold text-white shadow-hope-sm"
              >
                Submit Message
              </button>
              {contactMsg && <p className="text-xs font-semibold text-emerald-700">{contactMsg}</p>}
              {contactErr && <p className="text-xs font-semibold text-rose-600">{contactErr}</p>}
            </div>
          </form>
        </div>
      </section>
    </div>
  );
};
