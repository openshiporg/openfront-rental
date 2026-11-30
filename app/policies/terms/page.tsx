import { buildStorefrontMetadata } from '@/features/storefront/lib/metadata';
import { LegalDocumentPage } from '@/features/storefront/screens/help/LegalDocumentPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return buildStorefrontMetadata({ title: 'Terms of use', path: '/policies/terms' }); }
export default function Page() { return <LegalDocumentPage kind="terms" />; }
