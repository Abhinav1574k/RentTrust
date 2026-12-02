import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  Compass,
  Eye,
  FileCheck2,
  Handshake,
  Lock,
  MapPinned,
  MessageSquareLock,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PropertyCard } from '../components/PropertyCard';
import { PropertySearchBar } from '../components/PropertySearchBar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { SectionHeader } from '../components/ui/SectionHeader';
import { discoverPublicProperties } from '../services/api';

const VERIFICATION_STEPS = [
  {
    step: '01',
    title: 'Identity Onboarding',
    description:
      'Tenants and property owners complete a structured digital profile before interacting on the platform.',
    icon: UserCheck,
  },
  {
    step: '02',
    title: 'Document Submission',
    description:
      'Owners submit property ownership and utility evidence; tenants submit standard identity and rental readiness records.',
    icon: FileCheck2,
  },
  {
    step: '03',
    title: 'Verification Review',
    description:
      'Submitted evidence goes through a structured review workflow to reduce fraudulent listings and unnecessary physical checks.',
    icon: ClipboardCheck,
  },
  {
    step: '04',
    title: 'Verified Profile & Property Indicators',
    description:
      'Approved profiles and listings will carry clear verification badges so both parties know who they are dealing with.',
    icon: BadgeCheck,
  },
];

const HOW_IT_WORKS = [
  {
    step: 'Step 1',
    title: 'Discover',
    description:
      'Browse transparent rental listings by neighborhood, budget, and property type.',
    icon: Compass,
  },
  {
    step: 'Step 2',
    title: 'Verify',
    description:
      'Complete digital onboarding so owners and tenants can engage with higher confidence.',
    icon: ShieldCheck,
  },
  {
    step: 'Step 3',
    title: 'Connect',
    description:
      'Message genuine property owners directly without broker commissions or middlemen.',
    icon: Handshake,
  },
  {
    step: 'Step 4',
    title: 'Apply',
    description:
      'Schedule visits and submit your rental application through one organized workflow.',
    icon: Building2,
  },
];

const WHY_RENTTRUST = [
  {
    title: 'Verified Onboarding',
    description:
      'Designed from the ground up around digital tenant and owner verification to build mutual accountability.',
    icon: ShieldCheck,
  },
  {
    title: 'Direct Owner Connection',
    description:
      'Speak directly with verified property owners—eliminating intermediary dependence and opaque fees.',
    icon: Handshake,
  },
  {
    title: 'Transparent Property Information',
    description:
      'Clear rent, area, availability, and evidence status presented upfront with no hidden surprises.',
    icon: Eye,
  },
  {
    title: 'Location-Based Discovery',
    description:
      'Find homes in the exact neighborhoods that fit your commute, lifestyle, and monthly budget.',
    icon: MapPinned,
  },
  {
    title: 'Secure Communication Workflow',
    description:
      'Structured messaging, visit scheduling, and application tracking kept safely within one platform.',
    icon: MessageSquareLock,
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const [locationQuery, setLocationQuery] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [rentRange, setRentRange] = useState('all');
  const [featuredProperties, setFeaturedProperties] = useState([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    discoverPublicProperties({ page: 1, page_size: 6, sort_by: 'newest' }, controller.signal)
      .then((res) => setFeaturedProperties(res?.items || []))
      .catch(() => setFeaturedProperties([]))
      .finally(() => setFeaturedLoading(false));

    return () => controller.abort();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (locationQuery.trim()) params.set('q', locationQuery.trim());
    if (propertyType) params.set('property_type', propertyType);
    if (rentRange !== 'all') params.set('budget', rentRange);
    navigate(`/properties${params.toString() ? `?${params.toString()}` : ''}`);
  };

  return (
    <div>
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E3E7E3] bg-[#FAF9F6]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-22 lg:px-8 lg:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <Badge tone="emerald" className="mb-6">
              <ShieldCheck className="h-3.5 w-3.5 text-[#133A2E]" />
              Designed for Verified, Direct Owner-Tenant Rentals
            </Badge>

            <h1 className="font-['Plus_Jakarta_Sans'] text-3xl font-extrabold tracking-tight text-[#1C2421] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.12]">
              Find Your Next Home. Connect Directly.{' '}
              <span className="text-[#133A2E]">Rent with Confidence.</span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#525D59] sm:text-lg">
              Discover rental properties and connect directly with owners through a platform
              designed around digital verification, transparency and trust.
            </p>
          </div>

          {/* Search Interface */}
          <div className="mx-auto mt-10 max-w-5xl">
            <PropertySearchBar
              locationQuery={locationQuery}
              onLocationChange={setLocationQuery}
              propertyType={propertyType}
              onPropertyTypeChange={setPropertyType}
              rentRange={rentRange}
              onRentRangeChange={setRentRange}
              onSubmit={handleSearchSubmit}
            />
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#5D6965]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#236B62]" />
                Zero broker middlemen
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileCheck2 className="h-3.5 w-3.5 text-[#236B62]" />
                Digital verification workflow active
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5 text-[#236B62]" />
                Live published MongoDB listings
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Trust & Verification Section */}
      <section id="trust-verification" className="border-b border-[#E3E7E3] bg-white py-18 sm:py-22">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <SectionHeader
              eyebrow="Core Identity"
              title="Built Around Digital Verification &amp; Onboarding"
              description="RentTrust is not just another listing board. Our multi-step verification workflow is designed to review supporting identity and property evidence before visits or keys change hands—reducing unnecessary intermediary friction without claiming government certification."
            />
            <Badge tone="gold" className="self-start lg:self-auto">
              Multi-Step Digital Verification
            </Badge>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {VERIFICATION_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <Card
                  key={item.step}
                  className="flex flex-col justify-between p-6 bg-[#FAF9F6] border-[#E3E7E3]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#133A2E] text-[#E6D5B4]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-['Plus_Jakarta_Sans'] text-xs font-bold tracking-wider text-[#236B62]">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="mt-5 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#525D59]">
                      {item.description}
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Featured Properties */}
      <section id="explore" className="border-b border-[#E3E7E3] bg-[#F6F7F5] py-18 sm:py-22">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeader
              eyebrow="Live Marketplace"
              title="Featured Rental Homes"
              description="Explore published rental listings with genuine RentTrust owner and property verification indicators."
            />
            <Link to="/properties" className="self-start sm:self-auto">
              <Button variant="secondary">
                Explore Marketplace
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          {featuredLoading ? (
            <div className="mt-10 rounded-2xl border border-[#E4E7E3] bg-white p-10 text-center text-sm text-[#525D59]">
              Loading published rental homes...
            </div>
          ) : featuredProperties.length > 0 ? (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featuredProperties.map((property) => (
                <PropertyCard
                  key={property.property_id}
                  property={property}
                  showFavoriteButton={false}
                />
              ))}
            </div>
          ) : (
            <div className="mt-10 rounded-2xl border border-[#E4E7E3] bg-white p-10 text-center">
              <p className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                No published rental listings yet
              </p>
              <p className="mt-1.5 text-sm text-[#525D59] max-w-lg mx-auto">
                Only listings whose owner identity and property evidence have been verified and
                published appear here. Check the marketplace or list a verified property.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <Link to="/properties">
                  <Button variant="secondary">Open Marketplace</Button>
                </Link>
                <Link to="/register?role=owner">
                  <Button variant="primary">List as Verified Owner</Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. How RentTrust Works */}
      <section id="how-it-works" className="border-b border-[#E3E7E3] bg-white py-18 sm:py-22">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Simple Workflow"
            title="How RentTrust Works"
            description="A clear, four-step journey from discovering a home to submitting a verified rental application."
            align="center"
          />

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="relative rounded-2xl border border-[#E4E7E3] bg-[#FAF9F6] p-6"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7F0EC] text-[#133A2E]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#236B62]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#525D59]">
                    {item.description}
                  </p>
                  {idx < HOW_IT_WORKS.length - 1 && (
                    <ArrowRight className="hidden lg:block absolute -right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#93A39C]" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Why RentTrust */}
      <section className="border-b border-[#E3E7E3] bg-[#F6F7F5] py-18 sm:py-22">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Why Choose RentTrust"
            title="Designed for Clarity, Safety &amp; Directness"
            description="Every workflow is structured to give renters and property owners confidence at each stage."
          />

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {WHY_RENTTRUST.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <Card key={benefit.title} className="p-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#133A2E]/8 text-[#133A2E]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                    {benefit.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#525D59]">
                    {benefit.description}
                  </p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Call To Action */}
      <section className="bg-[#FAF9F6] py-18 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#133A2E] px-6 py-12 text-white shadow-lg sm:px-12 lg:flex lg:items-center lg:justify-between lg:py-14">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E6D5B4]">
                Get Started
              </p>
              <h2 className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight sm:text-3xl">
                Ready for a more transparent rental experience?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#C9D6D0] sm:text-base">
                Explore preview listings as a tenant or prepare your owner profile ahead of our
                digital verification rollout.
              </p>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:mt-0">
              <Link to="/properties">
                <Button variant="accent" size="lg" className="w-full sm:w-auto">
                  Find a Property
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/register?role=owner">
                <Button
                  variant="secondary"
                  size="lg"
                  className="w-full sm:w-auto bg-white/10 text-white border-white/25 hover:bg-white/20"
                >
                  List a Property
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

