'use client';

import { ArrowUpRight, Luggage, Menu, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { signOutGuestAction } from '../lib/data/account-actions';
import { storefrontNav } from '../lib/navigation';

export function StorefrontNavigation({ active, brandName, brandMark, tagline, guestName }: { active: string; brandName: string; brandMark?: ReactNode; tagline?: string; guestName?: string | null }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheet.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
      if (event.key === 'Tab' && sheet.current) {
        const items = Array.from(sheet.current.querySelectorAll<HTMLElement>('a, button'));
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <>
      <nav className="stay-desktop-nav" aria-label="Primary navigation">
        {storefrontNav.filter(item => item.key !== 'trips' && item.key !== 'account').map(item => (
          <Link key={item.key} href={item.href} aria-current={active === item.key ? 'page' : undefined}>{item.label}</Link>
        ))}
      </nav>
      <Link className="stay-nav-account" href="/account" aria-current={active === 'account' ? 'page' : undefined}><UserRound size={16} aria-hidden="true" />Account</Link>
      <Link href="/trips" className="stay-nav-trip" aria-current={active === 'trips' ? 'page' : undefined} aria-label="Your trip"><Luggage size={16} aria-hidden="true" /><span className="stay-nav-trip-full">Your trip</span><span className="stay-nav-trip-short" aria-hidden="true">Trip</span></Link>
      <button ref={trigger} type="button" className="stay-menu-toggle" aria-expanded={open} aria-controls="stay-mobile-navigation" onClick={() => setOpen(true)}>
        <Menu size={20} aria-hidden="true" /><span className="stay-visually-hidden">Open menu</span>
      </button>
      <div ref={sheet} id="stay-mobile-navigation" className="stay-sheet" hidden={!open} role="dialog" aria-modal="true" aria-label="Menu">
        <div className="stay-sheet-head">
          <span className="stay-wordmark">{brandMark}{brandName}</span>
          <button type="button" className="stay-icon-button" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X size={20} aria-hidden="true" /><span className="stay-visually-hidden">Close menu</span></button>
        </div>
        <nav aria-label="Mobile navigation" className="stay-sheet-nav">
          <Link href="/" onClick={() => setOpen(false)} aria-current={active === 'home' ? 'page' : undefined}>Home<ArrowUpRight size={20} aria-hidden="true" /></Link>
          {storefrontNav.map(item => (
            <Link key={item.key} href={item.href} aria-current={active === item.key ? 'page' : undefined} onClick={() => setOpen(false)}>{item.label}<ArrowUpRight size={20} aria-hidden="true" /></Link>
          ))}
          <Link href="/policies" onClick={() => setOpen(false)}>Booking & policies<ArrowUpRight size={20} aria-hidden="true" /></Link>
        </nav>
        {guestName
          ? <form action={signOutGuestAction} className="stay-sheet-account"><p>Signed in as <strong>{guestName}</strong></p><button type="submit" className="stay-button stay-button-quiet">Sign out</button></form>
          : tagline ? <p className="stay-sheet-note">{tagline}</p> : null}
      </div>
    </>
  );
}
