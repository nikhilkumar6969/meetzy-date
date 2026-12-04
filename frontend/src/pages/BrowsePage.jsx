import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { JAGDALPUR_AREAS, LANGUAGES, MOCK_COMPANIONS, OCCASIONS } from '../data/mockData';
import { apiFetch } from '../lib/api';
import CompanionCard from '../components/CompanionCard';
import BookingDialog from '../components/BookingDialog';

export default function BrowsePage() {
  const [searchParams] = useSearchParams();
  const [companions, setCompanions] = useState([]);
  const [occasion, setOccasion] = useState(() => searchParams.get('occasion') || 'All');
  const [area, setArea] = useState(() => searchParams.get('area') || 'All');
  const [ageRange, setAgeRange] = useState('All');
  const [interestFilter, setInterestFilter] = useState('');
  const [maxPrice, setMaxPrice] = useState(1000);
  const [minRating, setMinRating] = useState(0);
  const [language, setLanguage] = useState('All');
  const [availDate, setAvailDate] = useState('');
  const [searchText, setSearchText] = useState('');
  const [bookingTarget, setBookingTarget] = useState(null);

  useEffect(() => {
    apiFetch('/companions')
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) setCompanions(data);
      })
      .catch(() => {});
  }, []);

  const filtered = companions.filter((c) => {
    if (occasion !== 'All' && !(c.occasions || []).includes(occasion)) return false;
    if (area !== 'All') {
      const hayArea = `${c.area || ''} ${c.bio || ''}`.toLowerCase();
      if (!hayArea.includes(area.toLowerCase())) return false;
    }
    if (ageRange !== 'All') {
      const age = Number(c.age || 23);
      if (ageRange === '18-24' && (age < 18 || age > 24)) return false;
      if (ageRange === '25-30' && (age < 25 || age > 30)) return false;
      if (ageRange === '31+' && age < 31) return false;
    }
    if (interestFilter.trim()) {
      const qInt = interestFilter.toLowerCase();
      const hayInt = `${(c.interests || []).join(' ')} ${c.bio || ''}`.toLowerCase();
      if (!hayInt.includes(qInt)) return false;
    }
    if (c.hourly_rate_inr > maxPrice) return false;
    if (c.rating_avg < minRating) return false;
    if (language !== 'All' && !(c.languages || []).includes(language)) return false;
    if (availDate && !(c.availability_dates || []).includes(availDate)) return false;
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      const hay = `${c.display_name} ${c.city} ${c.area || ''} ${c.bio} ${(c.occasions || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const resetFilters = () => {
    setOccasion('All');
    setArea('All');
    setAgeRange('All');
    setInterestFilter('');
    setMaxPrice(1000);
    setMinRating(0);
    setLanguage('All');
    setAvailDate('');
    setSearchText('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-6">
        <h1 className="font-display font-extrabold text-3xl sm:text-5xl m-0 text-[var(--ink)]">
          Browse verified companions in <span className="text-[#E85D8F]">Jagdalpur</span>
        </h1>
        <p className="text-[var(--muted)] mt-2 mb-0">
          Exclusively serving Jagdalpur, Bastar · Every profile is 18+ government ID &amp; selfie verified.
        </p>
      </div>

      <search>
        <form
          onSubmit={(e) => e.preventDefault()}
          className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 mb-8 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-lg m-0 flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-[#E85D8F]" aria-hidden="true" />
              <span>Filter by occasion, Jagdalpur area, budget &amp; date</span>
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              className="text-sm font-semibold text-[#E85D8F] hover:text-[#CF4779] underline cursor-pointer"
            >
              Reset all
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="flt-search" className="block text-xs font-bold mb-1">
                Keyword search
              </label>
              <div className="relative">
                <input
                  id="flt-search"
                  type="search"
                  placeholder="Name, Dalpat Sagar, chai, Bastar..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label htmlFor="flt-occ" className="block text-xs font-bold mb-1">
                Occasion
              </label>
              <select id="flt-occ" value={occasion} onChange={(e) => setOccasion(e.target.value)}>
                <option value="All">All occasions</option>
                {OCCASIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="flt-area" className="block text-xs font-bold mb-1">
                Jagdalpur Area
              </label>
              <select id="flt-area" value={area} onChange={(e) => setArea(e.target.value)}>
                <option value="All">All Jagdalpur areas</option>
                {JAGDALPUR_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="flt-lang" className="block text-xs font-bold mb-1">
                Language
              </label>
              <select id="flt-lang" value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="All">Any language</option>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="flt-rating" className="block text-xs font-bold mb-1">
                Minimum rating
              </label>
              <select
                id="flt-rating"
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
              >
                <option value={0}>Any rating</option>
                <option value={4.5}>4.5★ &amp; above</option>
                <option value={4.8}>4.8★ &amp; above</option>
                <option value={4.9}>4.9★ &amp; above</option>
              </select>
            </div>

            <div>
              <label htmlFor="flt-date" className="block text-xs font-bold mb-1">
                Available on date
              </label>
              <input
                id="flt-date"
                type="date"
                value={availDate}
                onChange={(e) => setAvailDate(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="flt-age" className="block text-xs font-bold mb-1">
                Age group (18+)
              </label>
              <select id="flt-age" value={ageRange} onChange={(e) => setAgeRange(e.target.value)}>
                <option value="All">All verified adults (18+)</option>
                <option value="18-24">18 – 24 yrs</option>
                <option value="25-30">25 – 30 yrs</option>
                <option value="31+">31+ yrs</option>
              </select>
            </div>

            <div>
              <label htmlFor="flt-interest" className="block text-xs font-bold mb-1">
                Interest / Preference
              </label>
              <input
                id="flt-interest"
                type="text"
                placeholder="e.g. Cinema, Chai, Books..."
                value={interestFilter}
                onChange={(e) => setInterestFilter(e.target.value)}
              />
            </div>
          </div>

          <div className="pt-1">
            <label htmlFor="flt-price" className="block text-xs font-bold mb-1">
              Max hourly price: <strong>₹{maxPrice}/hr</strong>
            </label>
            <input
              id="flt-price"
              type="range"
              min={250}
              max={1200}
              step={50}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full max-w-md"
            />
          </div>
        </form>
      </search>

      <div className="flex items-center justify-between mb-4 text-sm text-[var(--muted)]" role="status">
        <span>
          Showing <strong>{filtered.length}</strong> verified {filtered.length === 1 ? 'companion' : 'companions'}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-10 text-center space-y-3 shadow-xs">
          <Search className="w-8 h-8 mx-auto text-[#E85D8F]" aria-hidden="true" />
          <p className="font-display font-bold text-xl m-0">No companions match these filters</p>
          <p className="text-sm text-[var(--muted)] m-0">
            Try clearing the availability date or expanding your area / budget range.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="btn-rose px-5 py-2.5 text-sm cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((c) => (
            <CompanionCard
              key={c.id}
              companion={c}
              onQuickBook={(item) => setBookingTarget(item)}
            />
          ))}
        </div>
      )}

      <BookingDialog
        companion={bookingTarget}
        initialOccasion={occasion !== 'All' ? occasion : undefined}
        open={Boolean(bookingTarget)}
        onClose={() => setBookingTarget(null)}
      />
    </div>
  );
}
