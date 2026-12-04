import { Link } from 'react-router-dom';
import { BadgeCheck, Clock, MapPin, Star } from 'lucide-react';
import { formatINR } from '../lib/safety';

const AVATAR_BG = {
  lilac: 'bg-[#FCE8EE] text-[#241329]',
  butter: 'bg-[#FBF3E4] text-[#241329]',
  mint: 'bg-[#F4A6B8]/35 text-[#241329]',
  peach: 'bg-gradient-primary text-white',
};

export default function CompanionCard({ companion, onQuickBook }) {
  const avatarTone = AVATAR_BG[companion.avatar_color] || 'bg-[#FCE8EE] text-[#241329]';

  return (
    <article className="card bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 flex flex-col gap-3.5 shadow-[0_6px_24px_-12px_rgba(36,19,41,0.16)] hover:shadow-[0_14px_32px_-12px_rgba(232,93,143,0.28)] transition-all">
      <div className="flex items-center gap-3.5">
        <div
          className={`w-14 h-14 rounded-2xl ${avatarTone} grid place-items-center font-display font-extrabold text-2xl shrink-0 border border-[#EADDE3]`}
          aria-hidden="true"
        >
          {companion.display_name?.[0] || 'M'}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display font-bold text-xl leading-tight truncate text-[var(--ink)]">
            <Link to={`/companions/${companion.id}`} className="no-underline hover:text-[#E85D8F] transition-colors">
              {companion.display_name}
            </Link>
          </h3>
          <div className="text-sm text-[var(--muted)] flex items-center gap-2 flex-wrap mt-0.5">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#E85D8F]" aria-hidden="true" />
              {companion.city}{companion.area ? ` · ${companion.area}` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
              <Star className="w-3.5 h-3.5 fill-[#D6AD72] text-[#D6AD72]" aria-hidden="true" />
              {Number(companion.rating_avg).toFixed(1)} ({companion.review_count})
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {companion.id_verified && (
          <span className="inline-flex items-center gap-1 bg-[#D6AD72] text-[#241329] rounded-full px-2.5 py-0.5 text-xs font-bold">
            <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
            ID Verified
          </span>
        )}
        <span className="inline-flex items-center gap-1 bg-[var(--surface-alt)] text-[var(--muted)] rounded-full px-2.5 py-0.5 text-xs font-medium">
          <Clock className="w-3 h-3" aria-hidden="true" />
          Replies ~{companion.response_time_mins || 15}m
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5" aria-label="Occasions">
        {(companion.occasions || []).map((occ) => (
          <span
            key={occ}
            className="bg-[var(--surface-alt)] text-[var(--ink)] border border-[var(--line)] rounded-lg px-2.5 py-1 text-xs font-medium"
          >
            {occ}
          </span>
        ))}
      </div>

      <p className="text-sm text-[var(--muted)] m-0 line-clamp-2">{companion.bio}</p>

      <div className="pt-3 mt-auto border-t border-[var(--line)] flex items-center justify-between gap-2">
        <div>
          <span className="font-display font-extrabold text-xl text-[var(--ink)]">
            {formatINR(companion.hourly_rate_inr)}
          </span>
          <span className="text-xs text-[var(--muted)]"> / hour</span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={`/companions/${companion.id}`}
            className="px-3.5 py-2 rounded-[12px] border border-[var(--line)] text-sm font-semibold text-[var(--ink)] no-underline hover:bg-[var(--surface-alt)] min-h-[42px] inline-flex items-center transition-colors"
          >
            Profile
          </Link>
          {onQuickBook && (
            <button
              type="button"
              onClick={() => onQuickBook(companion)}
              className="btn-rose px-4 py-2 text-sm cursor-pointer min-h-[42px]"
            >
              Book
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
