import { buildStorefrontMetadata } from '@/features/storefront/lib/metadata';
import { LegalDocumentPage } from '@/features/storefront/screens/help/LegalDocumentPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return buildStorefrontMetadata({ title: 'Privacy policy', path: '/policies/privacy' }); }
export default function Page() { return <LegalDocumentPage kind="privacy" />; }
