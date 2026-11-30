import Link from 'next/link';

import { StorefrontShell } from '../../components/StorefrontShell';
import { resolveStorefrontBrand } from '../../lib/brand';
import { getPublicMarketplaceSettings } from '../../lib/data/marketplace';

/** Version label of the standard documents below. Store Settings records it with each sign-up and booking. */
export const LEGAL_DOCUMENT_VERSION = '2026-11-30';

type Section = { id: string; title: string; body: string[] };
type Store = { name: string; email: string | null; address: string | null };

function termsSections(store: Store): Section[] {
  const s = store.name;
  return [
    { id: 'about', title: 'About these terms', body: [
      'These terms apply when you use this website to browse homes, create an account, request or book a stay, pay, sign a stay agreement, message the host or leave a review. The website and the homes listed on it are operated by ' + s + ' ("we", "us").',
      'By creating an account or booking a stay you accept these terms. If you book for other guests, you accept them on their behalf and are responsible for making sure they follow them.',
    ] },
    { id: 'booking', title: 'Bookings and the stay agreement', body: [
      'A booking is made when the website confirms it, or, for homes that take requests, when we approve the request. Until then nothing is reserved and nothing is charged.',
      'Each booking has its own stay agreement. It records the home, dates, number of guests, price, payment schedule, cancellation policy and house rules that applied when you booked. If anything on this page differs from your stay agreement, the stay agreement applies to that stay.',
      'You must be at least 18 years old to book, and the lead guest must be present for the stay. The number of guests and pets may not exceed what the booking allows.',
    ] },
    { id: 'price', title: 'Prices and payment', body: [
      'The quote shows the full price before you book: nightly rates, fees, taxes and any security deposit. Prices are in the currency shown on the quote.',
      'Card payments are processed by Stripe. We do not see or store your full card number. Where a home asks for a deposit or a later balance, the stay agreement shows the amounts and the dates they are due. If a payment due before arrival is not made, we may cancel the booking under its cancellation policy after telling you.',
    ] },
    { id: 'cancellation', title: 'Cancellations, changes and refunds', body: [
      'If you cancel, the cancellation policy in your stay agreement decides what is refunded. Refunds go back to the original payment method. Your bank may take several days to show them.',
      'If we must cancel a confirmed stay, for example because the home becomes unfit to stay in, we will tell you as soon as we can and refund everything you paid for that stay, or offer a comparable home if you prefer.',
      'Changes to dates or guests are a new request and depend on availability and the price on those dates.',
    ] },
    { id: 'stay', title: 'During your stay', body: [
      'Check-in and check-out times, entry instructions and house rules are on your trip page and in your stay agreement. Please follow them, respect the neighbours and leave the home in the condition you found it.',
      'You are responsible for damage caused during the stay by you or your guests, beyond normal wear. We will tell you what happened, show the cost and, where a deposit was taken, explain any amount we keep from it.',
      'We may end a stay early, without refund for the remaining nights, if the house rules or the law are seriously broken, or if there is a risk to people or the home.',
      'If something in the home is not as described or stops working, message us straight away so we can fix it. We cannot put right what we do not know about.',
    ] },
    { id: 'account', title: 'Your account', body: [
      'Keep your password private. You are responsible for activity on your account. Tell us at once if you think someone else has used it.',
      'Trip and agreement pages use private links. Anyone with a full link can see what that page shows, so do not share the links.',
    ] },
    { id: 'reviews', title: 'Messages and reviews', body: [
      'Reviews must be honest, about a real stay, and free of personal details, abuse or advertising. We may decline or remove a review that breaks these rules. We do not edit what a review says.',
    ] },
    { id: 'liability', title: 'Our responsibility', body: [
      'We take reasonable care to describe each home accurately and to keep this website working. Nothing in these terms limits liability that cannot be limited by law, including for death or personal injury caused by negligence, or fraud.',
      'Otherwise, we are not responsible for losses that were not foreseeable when you booked, or for events outside our reasonable control. Our total liability for a stay is limited to the amount you paid for that stay.',
    ] },
    { id: 'changes', title: 'Changes to these terms', body: [
      'We may update these terms. The version label at the top changes when we do. The version you accepted when booking continues to apply to that booking.',
    ] },
  ];
}

function privacySections(store: Store): Section[] {
  const s = store.name;
  return [
    { id: 'who', title: 'Who looks after your information', body: [
      s + ' runs this website and the homes on it, and is responsible for the personal information collected here. This policy explains what we collect, why, who we share it with and the choices you have.',
    ] },
    { id: 'collect', title: 'What we collect', body: [
      'Account details: your name, email address, phone number if you give it, and a protected form of your password.',
      'Booking details: the home, dates, guests, arrival notes you write, your stay agreement and your typed-name signature with the time it was signed.',
      'Payment details: the amounts, dates and status of payments and refunds. Card details are entered in the secure form of our payment processor, Stripe, and are not stored by this website.',
      'Messages and reviews you send through the website.',
      'Technical details needed to run the website securely, such as sign-in cookies, the time of requests and basic device and browser information.',
    ] },
    { id: 'use', title: 'Why we use it', body: [
      'To take and manage bookings, collect payments and issue refunds, which is needed to provide the stay you asked for.',
      'To send you booking confirmations, payment receipts, arrival details and replies to your messages.',
      'To keep the homes and the website safe, prevent fraud and meet our legal, tax and accounting duties.',
      'We do not sell your personal information and we do not use it for advertising by others.',
    ] },
    { id: 'share', title: 'Who we share it with', body: [
      'The people who look after your stay: our staff, the cleaning and maintenance team for the dates of your stay, and the owner of the home where the owner needs booking totals. They see only what they need.',
      'Service providers who process information for us: Stripe for payments, and the companies that host this website and deliver our email. They may use it only to provide their service to us.',
      'Authorities, where the law requires it, for example tourist tax or guest registration rules in the place where the home is.',
    ] },
    { id: 'keep', title: 'How long we keep it', body: [
      'Booking, payment and agreement records are kept for as long as tax and accounting rules require, usually several years after the stay. Account details are kept while your account is open. Messages are kept with the booking they belong to.',
    ] },
    { id: 'cookies', title: 'Cookies', body: [
      'We use cookies that are needed for the website to work, such as keeping you signed in and remembering your search during a booking. We do not use advertising cookies.',
    ] },
    { id: 'rights', title: 'Your choices and rights', body: [
      'You can see and update your account details on your account page. You can ask us for a copy of the information we hold about you, ask us to correct it, or ask us to delete it where we are not required to keep it. Depending on where you live, you may also have the right to object to some uses or to complain to a data protection authority.',
      'To make a request, contact us using the details below. We may need to confirm it is you before we act.',
    ] },
    { id: 'security', title: 'Security', body: [
      'We protect information with access controls for staff by role, encrypted connections and protected passwords. No system is perfectly secure; if a breach affects you, we will tell you as the law requires.',
    ] },
    { id: 'changes', title: 'Changes to this policy', body: [
      'We may update this policy. The version label at the top changes when we do, and the current version is always on this page.',
    ] },
  ];
}

export async function LegalDocumentPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const settings = await getPublicMarketplaceSettings();
  const brand = resolveStorefrontBrand(settings);
  const address = settings.status === 'published' ? settings.officeAddress?.trim() || null : null;
  const store: Store = { name: brand?.name || 'the host', email: brand?.email || null, address };
  const sections = kind === 'terms' ? termsSections(store) : privacySections(store);
  const title = kind === 'terms' ? 'Terms of use' : 'Privacy policy';
  const contact = { id: 'contact', title: 'Contact', body: [] as string[] };
  return <StorefrontShell activeNav="help"><main id="stay-main" className="stay-shell">
    <header className="stay-page-head">
      <p className="stay-overline">{store.name}</p>
      <h1>{title}</h1>
      <p>Version {LEGAL_DOCUMENT_VERSION}. {kind === 'terms' ? 'These terms apply to every booking made on this website.' : 'How we collect and use personal information on this website.'}</p>
    </header>
    <div className="stay-articles">
      {sections.map((section) => <section key={section.id} id={section.id} className="stay-article">
        <h2>{section.title}</h2>
        {section.body.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </section>)}
      <section id={contact.id} className="stay-article">
        <h2>{contact.title}</h2>
        <p>{store.email ? <>Email <a className="stay-text-link" href={'mailto:' + store.email}>{store.email}</a>{store.address ? <>, or write to {store.address}</> : null}.</> : <>Use <Link className="stay-text-link" href="/help#message-host">Message the host</Link>.</>}</p>
        <p><Link className="stay-text-link" href={kind === 'terms' ? '/policies/privacy' : '/policies/terms'}>{kind === 'terms' ? 'Privacy policy' : 'Terms of use'}</Link> · <Link className="stay-text-link" href="/policies">Booking and policies</Link></p>
      </section>
    </div>
  </main></StorefrontShell>;
}
