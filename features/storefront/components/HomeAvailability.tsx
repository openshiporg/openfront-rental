'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Calendar } from '@/components/ui/calendar';
import type { DateRange } from 'react-day-picker';
import { Stepper } from './GuestPicker';
import { StayImage } from './StayImage';
import { useStorefrontLocale } from './StorefrontLocale';
import { checkHomeStaysAction, type HomeStayEvidence } from '../lib/data/stay-availability';
import type { PublicStay, StayAvailability } from '../lib/data/stays';
import { addDaysIso, globalEarliestCheckInIso, nightsBetween, rangeLabel, shortDate } from '../lib/dates';
import { formatMoney } from '../lib/format';

type Evidence = HomeStayEvidence;
const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const asLocal = (day: string) => new Date(`${day}T12:00:00`);
function free(calendar: StayAvailability | null, day: string) {
  if (!calendar || day < calendar.from || day >= calendar.to) return null;
  return !calendar.unavailable.some(block => day >= block.start && day < block.end);
}

/** Presentation only: existing public calendar and canonical search pricing remain authoritative. */
export function HomeAvailability({ stays, initialDay, initialEvidence, pending = false }: { stays: PublicStay[]; initialDay: string; /** Checked on the server for the opening dates, so the rows arrive filled. */ initialEvidence?: Record<string, Evidence>; /** Shown while the server check is still streaming in. */ pending?: boolean }) {
  const locale = useStorefrontLocale();
  const [range, setRange] = useState<DateRange | undefined>({ from: asLocal(initialDay), to: asLocal(addDaysIso(initialDay, 3)) });
  const [guests, setGuests] = useState(2);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; stays: PublicStay[]; rows: Record<string, Evidence> } | null>(null);
  const from = range?.from ? localDay(range.from) : '';
  const to = range?.to ? localDay(range.to) : '';
  const complete = Boolean(from && to && to > from);
  const key = `${revision}|${from}|${to}|${guests}`;
  // The server snapshot is only for first paint, not a cache for a later return to those dates.
  const opening = revision === 0 && from === initialDay && to === addDaysIso(initialDay, 3) && guests === 2 ? initialEvidence : undefined;
  const rows = opening ?? (result?.key === key && result.stays === stays ? result.rows : null);
  const busy = complete && (pending || !rows);
  function invalidate() {
    setRevision(current => current + 1);
  }
  useEffect(() => {
    if (pending || !complete || opening) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const failed = Object.fromEntries(stays.map(stay => [stay.id, { calendar: null, price: { status: 'error' }, next: null } as Evidence]));
      const checked = await checkHomeStaysAction({ stays: stays.map(stay => ({ id: stay.id, slug: stay.slug, title: stay.title })), checkIn: from, checkOut: to, adults: guests }).catch(() => null);
      if (!cancelled) setResult({ key, stays, rows: checked || failed });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [from, to, guests, complete, stays, pending, opening, key]);
  const days = Array.from({ length: 14 }, (_, index) => addDaysIso(from || initialDay, index));
  return <section className="stay-shell stay-home-availability" aria-labelledby="home-date-title">
    <div className="stay-home-date-head">
      <div><p className="stay-overline">Availability</p><h2 id="home-date-title">Plan your stay</h2><p>Choose your dates to compare totals across homes.</p></div>
      <div className="stay-home-date-picker">
        <Calendar mode="range" selected={range} onSelect={(next, day) => {
          const selection = complete && day ? { from: day, to: undefined } : next;
          invalidate();
          setRange(selection);
        }} numberOfMonths={1} disabled={{ before: asLocal(globalEarliestCheckInIso()) }} defaultMonth={asLocal(initialDay)} min={1} />
        <Stepper label="Guests" hint="Adults" value={guests} min={1} max={16} onChange={count => { invalidate(); setGuests(count); }} />
      </div>
    </div>
    <div className="stay-home-list">
    <header className="stay-home-availability-head"><h3>{complete ? `Stays · ${rangeLabel(locale, from, to)}` : 'Choose check-in and checkout'}</h3><span>14-day availability · checkout day is not charged</span></header>
    <div aria-busy={busy}>
      {stays.map(stay => {
        const data = busy || !complete ? undefined : rows?.[stay.id]; const price = data?.price;
        const quote = price && (price.status === 'available' || price.status === 'not_bookable') ? price.quote : null;
        const image = stay.media?.[0]?.url || stay.thumbnail;
        return <article key={stay.id} className="stay-home-availability-row">
          <Link href={`/stays/${encodeURIComponent(stay.slug)}${complete ? `?checkIn=${from}&checkOut=${to}&adults=${guests}` : ''}`} className="stay-home-row-info">
            {image ? <StayImage src={image} alt={stay.media?.[0]?.altText || stay.title} width={480} height={360} sizes="(max-width: 760px) 90vw, 220px" /> : null}
            <div><h3>{stay.title}</h3><p>{stay.property?.location?.publicLocationLabel}</p><p>{stay.subtitle}</p><p>{stay.accommodation?.maximumGuests || stay.accommodation?.maxGuests || 'See home for'} guests · {stay.accommodation?.bedroomCount ?? 'See home for'} bedrooms</p></div>
          </Link>
          <div className="stay-home-strip" role="list" aria-label={`${stay.title}, nightly availability`}>
            {days.map(day => { const available = free(data?.calendar || null, day); const selected = complete && day >= from && day < to; return <div role="listitem" key={day} title={`${shortDate(locale, day)}: ${available === null ? 'not loaded' : available ? 'free' : 'booked'}`} className={`stay-home-day ${selected ? 'is-selected' : ''} ${available === false ? 'is-booked' : available === null ? 'is-unknown' : 'is-free'}`}><span>{Number(day.slice(8))}</span><i aria-hidden="true" /><span className="stay-visually-hidden">{available === null ? 'Not loaded' : available ? 'Free' : 'Booked'}</span></div>; })}
          </div>
          <div className="stay-home-row-price" aria-live="polite">
            {!complete ? <p>Choose your dates</p> : busy ? <p>Checking dates…</p> : quote ? <><strong>{formatMoney(locale, quote.totalAmountCents, quote.currencyCode)} total</strong><p>{formatMoney(locale, Math.round(quote.lodgingSubtotalCents / quote.numberOfNights), quote.currencyCode)} / night</p><p>Includes quoted fees & taxes</p>{price?.status === 'not_bookable' ? <p>{price.reason}</p> : null}</> : data && price?.status === 'unavailable' ? <><strong>{data.calendar && Array.from({ length: nightsBetween(from, to) }, (_, i) => free(data.calendar, addDaysIso(from, i))).some(value => value === false) ? 'Booked these dates' : 'Not available for this stay'}</strong><p>{data.next ? `Next free ${shortDate(locale, data.next)}` : 'Try other dates or guest counts'}</p></> : <p>Couldn’t check dates. Try again.</p>}
          </div>
          <Link href={`/stays/${encodeURIComponent(stay.slug)}${complete ? `?checkIn=${from}&checkOut=${to}&adults=${guests}` : ''}`} className="stay-icon-button" aria-label={`View ${stay.title}`}><ChevronRight size={18} /></Link>
        </article>;
      })}
    </div>
    <p className="stay-form-note">Totals include every cleaning fee, service fee and lodging tax configured for the home. Any refundable security deposit is shown separately at checkout. Availability is checked again before booking.</p>
    </div>
  </section>;
}
