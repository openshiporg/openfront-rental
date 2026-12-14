'use client';

import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { StayImage } from './StayImage';

type Home = { nightly: string | null; slug: string; title: string; location?: string | null; photo?: string | null; alt?: string | null };

/** Manual pagination keeps the scene still while guests use the search controls. */
export function FeaturedHomes({ homes }: { homes: Home[] }) {
  const [index, setIndex] = useState(0);
  const home = homes[index] || homes[0];
  if (!home) return null;
  const step = (by: number) => setIndex(i => (i + by + homes.length) % homes.length);
  return <div className="stay-scene" role="group" aria-label="Featured homes">
    {home.photo ? <StayImage key={home.slug} src={home.photo} alt={home.alt || home.title} fill priority sizes="100vw" /> : null}
    <div className="stay-shell stay-scene-foot">
      <div aria-live="polite" aria-atomic="true">
        <Link href={`/stays/${encodeURIComponent(home.slug)}`}>
          <span>{home.location || 'Featured home'}{home.nightly ? ` · ${home.nightly} / night` : ''}</span>
          <strong>{home.title} <ArrowUpRight size={20} aria-hidden="true" /></strong>
        </Link>
      </div>
      {homes.length > 1 ? <div className="stay-scene-controls">
        <button type="button" onClick={() => step(-1)} aria-label="Previous home"><ArrowLeft size={18} /></button>
        <span>{index + 1} / {homes.length}</span>
        <button type="button" onClick={() => step(1)} aria-label="Next home"><ArrowRight size={18} /></button>
      </div> : null}
    </div>
  </div>;
}
