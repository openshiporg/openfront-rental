'use server';

import { keystoneClient } from '@/features/dashboard/lib/keystoneClient';
import { OPERATIONAL_PROPERTY_SELECTION, operationalLocalToday } from '@/features/platform/operations/lib/operationalProperty';
import { zonedTodayIso } from '@/features/keystone/utils/stayBookingRules';
import { getPlatformCapabilities } from '@/features/platform/lib/capabilities';

const STAY = `id confirmationCode status paymentStatus testMode fixtureOrigin checkInDate checkOutDate totalAmountCents amountPaidCents currencyCode guest { name } listing { title property { name timezone } } ${OPERATIONAL_PROPERTY_SELECTION}`;
const PREVIEW = 25;
const REFUND_TOTAL_LIMIT = 500;
const CONVERSATION_PREVIEW = 50;
const OPEN_TASK_STATUSES = ['queued', 'assigned', 'in_progress', 'blocked'];
const LIVE_PROPERTY = '{ status: { in: ["onboarding", "active", "paused"] } }';

/** Stays whose date field is today at the property they're allocated to (the reservation queue uses the same predicate). */
const localToday = operationalLocalToday;

/**
 * One read for the merchant home. Lists are bounded previews; every count is the full
 * matching count, and refund totals are kept per currency.
 */
export async function getTodayOverview() {
  const now = new Date();
  const capabilities = await getPlatformCapabilities();
  // Roles that work the homes but not the bookings (housekeeping) get today's task list.
  if (capabilities.known && !capabilities.canReadReservations) return getTaskDay(now);
  const zoned = capabilities.canReadProperties && capabilities.canReadListings;
  // Pages this role can open: Today links only to those.
  const links = { payments: capabilities.canReadPayments, inbox: capabilities.canReadMessages, tasks: capabilities.canReadProperties };
  const response = await keystoneClient<any>(`
    query TodayOverview($arrivalDay: ReservationWhereInput!, $departureDay: ReservationWhereInput!, $dueBy: DateTime!, $openTasks: [String!]!) {
      firstZone: properties(where: ${LIVE_PROPERTY}, orderBy: [{ timezone: asc }], take: 1) { timezone }
      lastZone: properties(where: ${LIVE_PROPERTY}, orderBy: [{ timezone: desc }], take: 1) { timezone }
      arrivals: reservations(where: { AND: [$arrivalDay, { status: { equals: "confirmed" } }] }, orderBy: [{ confirmationCode: asc }], take: ${PREVIEW}) { ${STAY} }
      arrivalsCount: reservationsCount(where: { AND: [$arrivalDay, { status: { equals: "confirmed" } }] })
      departures: reservations(where: { AND: [$departureDay, { status: { equals: "in_stay" } }] }, orderBy: [{ confirmationCode: asc }], take: ${PREVIEW}) { ${STAY} }
      departuresCount: reservationsCount(where: { AND: [$departureDay, { status: { equals: "in_stay" } }] })
      inHouse: reservations(where: { status: { equals: "in_stay" } }, orderBy: [{ checkOutDate: asc }, { id: asc }], take: ${PREVIEW}) { ${STAY} }
      inHouseCount: reservationsCount(where: { status: { equals: "in_stay" } })
      requests: reservations(where: { status: { equals: "pending" } }, orderBy: [{ checkInDate: asc }, { id: asc }], take: ${PREVIEW}) { ${STAY} }
      requestsCount: reservationsCount(where: { status: { equals: "pending" } })
      unpaid: reservations(where: { status: { in: ["confirmed", "in_stay"] }, paymentStatus: { in: ["unpaid", "partial"] } }, orderBy: [{ checkInDate: asc }, { id: asc }], take: ${PREVIEW}) { ${STAY} }
      unpaidCount: reservationsCount(where: { status: { in: ["confirmed", "in_stay"] }, paymentStatus: { in: ["unpaid", "partial"] } })
      refunds(where: { status: { in: ["pending", "processing", "failed"] } }, orderBy: [{ createdAt: asc }, { id: asc }], take: ${PREVIEW}) {
        id refundNumber status amountCents currencyCode payment { id } reservation { id confirmationCode guest { name } }
      }
      refundsCount(where: { status: { in: ["pending", "processing", "failed"] } })
      refundAmounts: refunds(where: { status: { in: ["pending", "processing", "failed"] } }, orderBy: [{ id: asc }], take: ${REFUND_TOTAL_LIMIT}) { amountCents currencyCode }
      tasks: propertyTasks(where: { status: { in: $openTasks }, dueAt: { lte: $dueBy } }, orderBy: [{ dueAt: asc }, { id: asc }], take: ${PREVIEW}) {
        id title status dueAt property { name timezone } assignee { name }
      }
      tasksCount: propertyTasksCount(where: { status: { in: $openTasks }, dueAt: { lte: $dueBy } })
      conversations(where: { status: { equals: "open" } }, orderBy: [{ lastMessageAt: desc }, { id: asc }], take: ${CONVERSATION_PREVIEW}) {
        id subject lastMessageAt guest { name } messages(orderBy: [{ createdAt: desc }], take: 1) { direction status }
      }
      conversationsCount(where: { status: { equals: "open" } })
    }
  `, {
    arrivalDay: localToday('checkInDate', now, zoned),
    departureDay: localToday('checkOutDate', now, zoned),
    dueBy: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    openTasks: OPEN_TASK_STATUSES,
  });
  if (!response.success) return { kind: 'full' as const, links, today: null, timeZone: null, data: null, error: 'Today’s overview couldn’t be loaded.' };
  const data = response.data;
  // One shared zone (first and last by name agree) gives the page a single date to show.
  const first = data.firstZone?.[0]?.timezone;
  const timeZone = first && first === data.lastZone?.[0]?.timezone ? String(first) : null;
  return {
    kind: 'full' as const,
    links,
    today: timeZone ? zonedTodayIso(timeZone, now) : null,
    timeZone,
    data: {
      ...data,
      refundTotalsComplete: (data.refundAmounts || []).length >= (data.refundsCount || 0),
      conversationsComplete: (data.conversations || []).length >= (data.conversationsCount || 0),
    },
    error: null,
  };
}

const TASK_FIELDS = 'id title status taskType priority dueAt property { name timezone } listing { title } assignee { id name }';

/**
 * Today for roles that read properties and tasks but not reservations: work that is late or
 * due within a day, what's in progress, and what's blocked. Counts are full; lists are previews.
 */
async function getTaskDay(now: Date) {
  const response = await keystoneClient<any>(`
    query TodayTasks($dueBy: DateTime!, $now: DateTime!, $open: [String!]!) {
      firstZone: properties(where: ${LIVE_PROPERTY}, orderBy: [{ timezone: asc }], take: 1) { timezone }
      lastZone: properties(where: ${LIVE_PROPERTY}, orderBy: [{ timezone: desc }], take: 1) { timezone }
      due: propertyTasks(where: { status: { in: $open }, dueAt: { gte: $now, lte: $dueBy } }, orderBy: [{ dueAt: asc }, { id: asc }], take: ${PREVIEW}) { ${TASK_FIELDS} }
      dueCount: propertyTasksCount(where: { status: { in: $open }, dueAt: { gte: $now, lte: $dueBy } })
      late: propertyTasks(where: { status: { in: $open }, dueAt: { lt: $now } }, orderBy: [{ dueAt: asc }, { id: asc }], take: ${PREVIEW}) { ${TASK_FIELDS} }
      lateCount: propertyTasksCount(where: { status: { in: $open }, dueAt: { lt: $now } })
      inProgress: propertyTasks(where: { status: { equals: "in_progress" } }, orderBy: [{ dueAt: asc }, { id: asc }], take: ${PREVIEW}) { ${TASK_FIELDS} }
      inProgressCount: propertyTasksCount(where: { status: { equals: "in_progress" } })
      blocked: propertyTasks(where: { status: { equals: "blocked" } }, orderBy: [{ dueAt: asc }, { id: asc }], take: ${PREVIEW}) { ${TASK_FIELDS} }
      blockedCount: propertyTasksCount(where: { status: { equals: "blocked" } })
    }
  `, { dueBy: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(), now: now.toISOString(), open: OPEN_TASK_STATUSES });
  if (!response.success) return { kind: 'tasks' as const, today: null, timeZone: null, data: null, error: 'Today’s work couldn’t be loaded.' };
  const data = response.data;
  const first = data.firstZone?.[0]?.timezone;
  const timeZone = first && first === data.lastZone?.[0]?.timezone ? String(first) : null;
  return { kind: 'tasks' as const, today: timeZone ? zonedTodayIso(timeZone, now) : null, timeZone, data: { ...data, now: now.toISOString() }, error: null };
}
