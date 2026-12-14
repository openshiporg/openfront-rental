import { FeaturedHomes } from '../../components/FeaturedHomes';
import { getStorefrontLocale } from '../../lib/data/storefront-locale';
import { formatMoney } from '../../lib/format';
import { effectiveBaseRate } from '../../lib/stay-estimate';
import Link from 'next/link';
import { Suspense } from 'react';

import { SearchForm } from '../../components/SearchForm';
import { HomeAvailability } from '../../components/HomeAvailability';
import { addDaysIso, globalEarliestCheckInIso } from '../../lib/dates';
import { StayImage as Image } from '../../components/StayImage';
import { StorefrontShell } from '../../components/StorefrontShell';
import { resolveStorefrontBrand } from '../../lib/brand';
import { getPublicMarketplaceSettings } from '../../lib/data/marketplace';
import { collectionCovers, searchPublicStays, type PublicStay } from '../../lib/data/stays';
import { checkHomeStaysAction } from '../../lib/data/stay-availability';

/** Availability and totals for the opening dates, checked on the server and streamed in after the hero. */
async function CheckedHomeAvailability({ stays, initialDay }: { stays: PublicStay[]; initialDay: string }) {
  const evidence = await checkHomeStaysAction({ stays: stays.map(stay => ({ id: stay.id, slug: stay.slug, title: stay.title })), checkIn: initialDay, checkOut: addDaysIso(initialDay, 3), adults: 2 }).catch(() => undefined);
  return <HomeAvailability stays={stays} initialDay={initialDay} initialEvidence={evidence} />;
}

export async function StorefrontLandingPage() {
  const locale = await getStorefrontLocale();
  const brand = resolveStorefrontBrand(await getPublicMarketplaceSettings());
  if (!brand) return <StorefrontShell><></></StorefrontShell>;
  const { results, error } = await searchPublicStays({ adults: 1 });
  const openingDay = addDaysIso(globalEarliestCheckInIso(), 7);
  // Complete collection counts and covers from the server, not the first page of homes.
  const { collections } = await collectionCovers({ adults: 1 });

  return <StorefrontShell activeNav="home"><main id="stay-main">
    <section className="stay-cover" aria-labelledby="home-title">
      <div className="stay-shell stay-cover-title">
        <p className="stay-overline">{brand.tagline || 'Independent homes, directly hosted'}</p>
        <h1 id="home-title">{brand.homepageHeadline}</h1>
      </div>
      <div className="stay-shell stay-cover-search"><SearchForm variant="hero" /></div>
      {results.length ? <FeaturedHomes homes={results.slice(0, 5).map(stay => {
        const photo = stay.media?.[0];
        const rate = effectiveBaseRate(stay);
        return {
          slug: stay.slug, title: stay.title, location: stay.property?.location?.publicLocationLabel,
          photo: photo?.url || stay.thumbnail, alt: photo?.altText,
          nightly: rate ? formatMoney(locale, rate.cents, rate.currencyCode) : null,
        };
      })} /> : null}
    </section>

    {results.length ? null : <section className="stay-shell stay-section" aria-labelledby="featured-stays">
      <header className="stay-section-head">
        <div>
          <p className="stay-overline">A place of your own</p>
          <h2 id="featured-stays">Homes worth <em>the journey</em></h2>
        </div>
        <div>
          <p>See the rooms, read the house notes, and check your dates against each night’s real rate.</p>
          <Link className="stay-text-link" href="/search">Browse every home</Link>
        </div>
      </header>
      {error
        ? <div className="stay-alert stay-alert-warn" role="alert"><div><h3>We couldn’t load the homes.</h3><p>Try again in a moment. <Link href="/search">Retry search</Link></p></div></div>
        : <div className="stay-empty"><h3>No homes are published yet.</h3><p>Come back soon, or contact us about your plans.</p><Link className="stay-text-link" href="/help">Contact & help</Link></div>}
    </section>}

    {collections.length ? (
      <section className="stay-shell stay-section" aria-labelledby="home-collections">
        <header className="stay-section-head">
          <div>
            <h2 id="home-collections">Where to next?</h2>
          </div>
          <Link className="stay-text-link" href="/collections">All collections</Link>
        </header>
        <div className="stay-collection-strip">
          {collections.slice(0, 4).map(collection => {
            const photo = collection.cover?.media?.[0]?.url || collection.cover?.thumbnail;
            return (
              <Link key={collection.slug} href={`/collections/${encodeURIComponent(collection.slug)}`} className="stay-collection-chip">
                {photo ? <Image src={photo} alt="" fill sizes="(max-width: 760px) 100vw, 25vw" /> : null}
                <span className="stay-collection-chip-copy"><strong>{collection.name}</strong><span>{collection.count} {collection.count === 1 ? 'home' : 'homes'}</span></span>
              </Link>
            );
          })}
        </div>
      </section>
    ) : null}

    {results.length ? <Suspense fallback={<HomeAvailability stays={results} initialDay={openingDay} pending />}><CheckedHomeAvailability stays={results} initialDay={openingDay} /></Suspense> : null}

    <section className="stay-promise" aria-labelledby="how-it-works">
      <div className="stay-shell stay-promise-grid">
        <div>
          <p className="stay-overline">From first look to front door</p>
          <h2 id="how-it-works">Booking directly</h2>
          {brand.description ? <p>{brand.description}</p> : null}
          <Link className="stay-text-link" href="/help">How booking works</Link>
        </div>
        <ol className="stay-promise-steps">
          <li><h3>Find your fit</h3><p>Compare rooms, amenities, and house rules side by side.</p></li>
          <li><h3>Know the full price</h3><p>Pick dates on a calendar that shows each night’s rate, then review fees, taxes, and any deposit.</p></li>
          <li><h3>Keep your trip close</h3><p>One private link holds your booking, agreement, payments, and next steps.</p></li>
        </ol>
      </div>
    </section>
  </main></StorefrontShell>;
}
export default StorefrontLandingPage;
