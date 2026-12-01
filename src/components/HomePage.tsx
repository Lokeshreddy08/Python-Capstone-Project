import { ArrowRight, Clock, MapPin, ShieldCheck, Mail, Phone } from 'lucide-react';
import { FoodImage } from './FoodImage';
import { formatRemainingTime } from '../lib/api';
import type { FoodDonation, PlatformStats } from '../types';
import type { PageView } from './Navbar';

interface HomePageProps {
  stats: PlatformStats | null;
  featuredDonations: FoodDonation[];
  onNavigate: (page: PageView, sectionId?: string) => void;
  onSelectDonation: (donation: FoodDonation) => void;
}

export function HomePage({
  stats,
  featuredDonations,
  onNavigate,
  onSelectDonation,
}: HomePageProps) {
  const heroImageUrl = '/src/assets/images/hero_food_redistribution_1795662731945.jpg';

  return (
    <div>
      {/* Hero Section: Asymmetric 2-Column Split */}
      <section className="bg-white border-b border-emerald-950/10">
        <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-semibold text-emerald-800 mb-3">
                Food Donation and Redistribution
              </p>
              <h1
                className="font-display font-bold tracking-tight text-[#0F2419] leading-[1.1] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
              >
                Turn surplus food into daily community nourishment.
              </h1>
              <p className="text-base sm:text-lg text-[#3B5246] leading-relaxed mb-8 max-w-xl">
                Connect restaurants, hotels, event caterers, and households directly with verified NGOs and volunteer couriers so fresh, wholesome meals reach people in need before they go to waste.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('donate')}
                  className="px-6 py-3 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2"
                >
                  <span>Donate Food</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('available')}
                  className="px-6 py-3 text-sm font-semibold text-emerald-900 bg-white border border-emerald-900/20 hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Find Food
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] lg:min-h-[420px] rounded-xl overflow-hidden border border-emerald-950/10 bg-emerald-50">
                <FoodImage
                  src={heroImageUrl}
                  alt="Kitchen staff and volunteers packing fresh meals and produce for community redistribution"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-Width 4-Column KPI Strip Below Hero */}
          <div className="mt-12 pt-8 border-t border-emerald-950/10 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-xs font-medium text-[#3B5246] mb-1">Total Meals Shared</p>
              <p className="text-3xl font-bold text-[#0F2419] font-mono-num">
                {stats ? stats.meals_served.toLocaleString() : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#3B5246] mb-1">Active Surplus Listings</p>
              <p className="text-3xl font-bold text-emerald-800 font-mono-num">
                {stats ? stats.active_listings.toLocaleString() : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#3B5246] mb-1">Registered Donors & NGOs</p>
              <p className="text-3xl font-bold text-[#0F2419] font-mono-num">
                {stats ? (stats.total_donors + stats.total_ngos).toLocaleString() : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#3B5246] mb-1">Completed Redistributions</p>
              <p className="text-3xl font-bold text-[#EA580C] font-mono-num">
                {stats ? stats.completed_donations.toLocaleString() : '—'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2419] tracking-tight mb-3">
            How redistribution works
          </h2>
          <p className="text-[#3B5246] text-base leading-relaxed">
            Every donation follows a transparent four-step chain from surplus reporting to verified community delivery.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              step: '01. List Surplus Food',
              detail:
                'Restaurants, caterers, and individuals submit food quantity, serving count, preparation time, safe consumption deadline, and pickup location.',
            },
            {
              step: '02. NGO Requests Allocation',
              detail:
                'Verified NGOs browse live, non-expired listings filtered by category and submit pickup requests for their community shelters.',
            },
            {
              step: '03. Volunteer Dispatch',
              detail:
                'Donors or admins approve requests, and volunteers claim open pickup routes with clear source and destination addresses.',
            },
            {
              step: '04. Tracked Delivery',
              detail:
                'Status progresses from Volunteer Assigned to Pickup in Progress, Delivered, and Completed with full audit history.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bg-white border border-emerald-950/10 rounded-xl p-6 flex flex-col justify-between"
            >
              <div>
                <h3 className="font-display text-lg font-semibold text-[#0F2419] mb-2.5">
                  {item.step}
                </h3>
                <p className="text-sm text-[#3B5246] leading-relaxed">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Live Surplus Listings */}
      <section className="bg-white border-y border-emerald-950/10">
        <div className="max-w-[1280px] mx-auto px-6 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2419] tracking-tight mb-2">
                Available surplus food right now
              </h2>
              <p className="text-[#3B5246] text-base">
                Expired items are automatically hidden to maintain strict food safety.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('available')}
              className="text-sm font-semibold text-emerald-800 hover:text-emerald-950 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>View all listings</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {featuredDonations.length === 0 ? (
            <div className="border border-emerald-950/10 rounded-xl p-10 text-center bg-[#F8FAF9]">
              <p className="text-base font-medium text-[#0F2419] mb-2">
                No active surplus listings right now.
              </p>
              <p className="text-sm text-[#3B5246] mb-5">
                Have surplus meals or groceries? Publish a donation in under two minutes.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('donate')}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg cursor-pointer"
              >
                Donate Food
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {featuredDonations.slice(0, 3).map((item) => {
                const timing = formatRemainingTime(item.expires_at);
                return (
                  <article
                    key={item.id}
                    className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden flex flex-col hover:border-emerald-700/40 transition-colors"
                  >
                    <div className="aspect-[4/3] bg-emerald-50 overflow-hidden">
                      <FoodImage
                        src={item.image_url}
                        alt={item.food_name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center gap-2 text-xs text-[#3B5246] mb-2">
                        <span className="font-medium text-emerald-800">{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{item.servings} servings</span>
                        <span aria-hidden="true">·</span>
                        <span className={timing.isUrgent ? 'text-[#EA580C] font-semibold inline-flex items-center gap-1' : 'inline-flex items-center gap-1'}>
                          <Clock className="w-3.5 h-3.5" />
                          {timing.label}
                        </span>
                      </div>

                      <h3 className="font-display text-lg font-semibold text-[#0F2419] mb-2 line-clamp-2">
                        {item.food_name}
                      </h3>
                      <p className="text-sm text-[#3B5246] line-clamp-2 mb-4 flex-1">
                        {item.description}
                      </p>

                      <div className="pt-4 border-t border-emerald-950/10 flex items-center justify-between gap-3">
                        <span className="text-xs text-[#3B5246] inline-flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                          <span className="truncate">{item.pickup_location}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectDonation(item)}
                          className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          View details
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Mission, Vision & Food Safety */}
      <section className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0F2419] mb-3">
                Our mission & vision
              </h2>
              <p className="text-sm sm:text-base text-[#3B5246] leading-relaxed mb-4">
                <strong>Mission:</strong> Eliminate preventable food waste across local hospitality, events, and retail kitchens by giving donors a dependable 2-minute channel to reach community shelters.
              </p>
              <p className="text-sm sm:text-base text-[#3B5246] leading-relaxed">
                <strong>Vision:</strong> A zero-waste neighborhood food network where every safe surplus meal is accounted for, transported safely, and delivered with dignity.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-emerald-950/10 rounded-xl p-6 sm:p-8">
            <div className="flex items-center gap-2.5 mb-4">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <h3 className="font-display text-lg font-semibold text-[#0F2419]">
                Food Safety & Hygiene Protocol
              </h3>
            </div>
            <ul className="space-y-3 text-sm text-[#3B5246]">
              <li>
                <strong className="text-[#0F2419]">Temperature Control:</strong> Hot cooked meals must be held above 63°C or chilled below 4°C prior to pickup.
              </li>
              <li>
                <strong className="text-[#0F2419]">Strict Expiry Windows:</strong> Every listing requires preparation and safe consumption timestamps; expired food is automatically hidden.
              </li>
              <li>
                <strong className="text-[#0F2419]">Sealed Packaging & Allergens:</strong> Food must be packed in clean food-grade containers with clear ingredient and allergen notes.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0F2419] text-emerald-50/90 border-t border-emerald-950">
        <div className="max-w-[1280px] mx-auto px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-10 border-b border-white/10">
            <div>
              <p className="font-display text-lg font-bold text-white mb-2">
                Lan Food Supplier
              </p>
              <p className="text-sm text-emerald-100/75 leading-relaxed max-w-xs">
                Food Donation and Redistribution Platform connecting surplus kitchens, verified NGOs, and community volunteers.
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold text-white mb-3">Platform Navigation</p>
              <div className="flex flex-col items-start gap-2 text-sm text-emerald-100/80">
                <button type="button" onClick={() => onNavigate('home')} className="hover:text-white cursor-pointer">
                  Home
                </button>
                <button type="button" onClick={() => onNavigate('available')} className="hover:text-white cursor-pointer">
                  Available Food
                </button>
                <button type="button" onClick={() => onNavigate('donate')} className="hover:text-white cursor-pointer">
                  Donate Food
                </button>
                <button type="button" onClick={() => onNavigate('auth')} className="hover:text-white cursor-pointer">
                  Sign In / Register
                </button>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold text-white mb-3">Contact & Coordination</p>
              <div className="space-y-2 text-sm text-emerald-100/80">
                <p className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-orange-400" />
                  <span>support@lanfoodsupplier.org</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-orange-400" />
                  <span className="font-mono-num">+1 (800) 555-0199</span>
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-orange-400" />
                  <span>120 Civic Redistribution Plaza, Suite 2B</span>
                </p>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-emerald-100/60">
            <p>© {new Date().getFullYear()} Food Donation and Redistribution. All rights reserved.</p>
            <p>Built for zero-waste community food redistribution.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
