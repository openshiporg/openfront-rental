
## Notifications
NEVER build outbox/texting/email notification machinery or cron/worker services. External events = Openfront Commerce webhooks (features/webhooks) only.
NEVER add `setInterval`/`setTimeout` loops, `instrumentation.ts` jobs or background pollers. Time-based state is computed on read, advanced idempotently on the request that touches it, or advanced by a staff button. Calendar subscription links are re-read on the Channels page load (a few stale ones per load) and by the staff "Refresh calendar links" button.

## Where things live
- Data models: `features/keystone/models/*.ts` (one file per list). Permissions: `features/keystone/access.ts` (role flags on `Role`, host scoping by `HostMembership`).
- Workflows are custom GraphQL mutations in `features/keystone/mutations/` (registered in `mutations/index.ts`); shared rules in `features/keystone/utils/`.
  - Book: `quoteStay` -> `createStayReservation` (guest and staff). Pay by card: `guestStayPayment.ts` (Stripe adapter in `features/integrations/payment`). Staff-recorded payment: `initiateStayPayment.ts`.
  - Stay states (confirm, check in, check out, cancel, no-show, reopen): `transitionStayReservation.ts`. Refunds: `stayRefundOperations.ts`, `stayFinancialOperations.ts`. Balances: `utils/paymentReconciliation.ts`.
  - Owner statements and payouts: `ownerStatements.ts`. Reports: `hostReporting.ts`. Tasks: `propertyTasks.ts`, `utils/reservationTaskAutomation.ts`. Calendar links: `calendarExchange.ts`.
- Staff pages: `features/platform/<area>/{screens,actions}` (server actions call the mutations); menu and page permissions in `features/platform/lib/navigation.ts`. Guest site: `features/storefront/`.
- Every stay is a booked stay and every settled payment counts. Do not add a test, demo or trial kind of stay or payment. Rows created by setup carry `fixtureOrigin` and stay out of money and occupancy.

## Adding a feature
- New field or list: edit the model, then `npm run migrate:gen` against a development database (non-interactive shells: `prisma migrate diff --from-url <dev db> --to-schema-datamodel schema.prisma --script` into a new `migrations/<timestamp>_<name>/migration.sql`, then `npm run migrate`). Commit `schema.prisma`, `schema.graphql` and the migration.
- New action: add a mutation file, register it in `mutations/index.ts`, check access with `assertHostOrganizationAccess`, call it from a server action under `features/platform/<area>/actions`.
- New payment or channel provider: add an adapter under `features/integrations/`; do not branch on provider codes in mutations.
- Checks: `npx tsc --noEmit`, `node --import tsx --test tests/*.test.ts tests/*.test.cjs`, `npm run test:security`, `npm run build`.
