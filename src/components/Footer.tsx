import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShieldCheck } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-[#EBD5FF] bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl hope-gradient-btn">
                <Heart className="h-5 w-5 fill-white text-white" />
              </div>
              <span className="text-xl font-extrabold text-[#191322]">
                Hope<span className="text-[#7629D9]">Sphere</span>
              </span>
            </div>
            <p className="mt-3 max-w-md text-sm text-[#645A75]">
              Connecting compassionate donors with verified NGOs through transparent monetary
              and essential-item giving, real-time tracking, and impact reporting.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#FBF7FF] px-3 py-1.5 text-xs font-semibold text-[#4B168C]">
              <ShieldCheck className="h-4 w-4 text-[#7629D9]" />
              Verified NGOs · Secure Razorpay & Supabase RLS
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-[#191322]">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-[#645A75]">
              <li><Link to="/campaigns" className="hover:text-[#7629D9]">Explore Campaigns</Link></li>
              <li><Link to="/ngos" className="hover:text-[#7629D9]">Verified NGOs</Link></li>
              <li><Link to="/register" className="hover:text-[#7629D9]">Register as Donor</Link></li>
              <li><Link to="/register?role=NGO" className="hover:text-[#7629D9]">Partner as an NGO</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-[#191322]">Account</h4>
            <ul className="mt-3 space-y-2 text-sm text-[#645A75]">
              <li><Link to="/login" className="hover:text-[#7629D9]">Sign In</Link></li>
              <li><Link to="/forgot-password" className="hover:text-[#7629D9]">Forgot Password</Link></li>
              <li><a href="/#how-it-works" className="hover:text-[#7629D9]">How It Works</a></li>
              <li><a href="/#contact" className="hover:text-[#7629D9]">Report an Issue</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-[#F3E8FF] pt-6 text-center text-xs text-[#645A75]">
          © {new Date().getFullYear()} HopeSphere. Built for thoughtful, transparent giving.
        </div>
      </div>
    </footer>
  );
};
