// Calendar, "Block nights": finding a listing by title. A search that finds nothing must leave a way back, results must be
// visible, and searching or clearing must keep the operator's month, listing page and holds page.
// Real page, calendar read, permissions read, links and form controls. Replaced: the GraphQL transport, Next, icons,
// layout components and the hold form. No DB, network or browser, and any write fails the test.
// Run: node --test tests/calendar-listing-search.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const CALENDAR = '/dashboard/platform/calendar';
const OPERATIONS = 'features/platform/operations/components/';
/** Named components stand in as plain tags. */
const tags = (...names) => Object.fromEntries(names.map((name) => [name, name]));
const icons = new Proxy({}, { get: (_, name) => (name === '__esModule' ? undefined : 'icon') });
const neverCalled = (name) => () => { throw new Error(`${name} must not run`); };

function loader(ports) {
  const cache = new Map();
  const load = (relative) => {
    const file = ['', '.ts', '.tsx'].map((extension) => path.join(root, relative) + extension).find((name) => fs.existsSync(name) && fs.statSync(name).isFile());
    assert.ok(file, `Missing ${relative}`);
    if (cache.has(file)) return cache.get(file);
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
    const exports = {};
    cache.set(file, exports);
    Function('exports', 'require', outputText)(exports, (id) => {
      const local = id.startsWith('@/') ? id.slice(2) : id.startsWith('.') ? path.relative(root, path.resolve(path.dirname(file), id)) : null;
      const key = local ? local.split(path.sep).join('/') : id;
      if (Object.hasOwn(ports, key)) return ports[key];
      if (local) return load(local);
      assert.ok(['react', 'react/jsx-runtime', 'clsx', 'tailwind-merge'].includes(id), `Unexpected import ${id}`);
      return require(id);
    });
    return exports;
  };
  return load;
}
/** Every element in document order, with function components called. */
const nodes = (node) => (Array.isArray(node) ? node.flatMap(nodes)
  : !node?.props ? []
  : typeof node.type === 'function' ? nodes(node.type(node.props))
  : [node, ...nodes(node.props.children)]);
const text = (node) => (Array.isArray(node) ? node.map(text).join('')
  : node?.props ? text(typeof node.type === 'function' ? node.type(node.props) : node.props.children)
  : typeof node === 'string' || typeof node === 'number' ? String(node) : '');

const MANY = Array.from({ length: 350 }, (_, index) => `Listing ${String(index).padStart(3, '0')}`);

function calendar({ titles = MANY, canManageCalendar = true, readFails = false } = {}) {
  let asked;
  const load = loader({
    'lucide-react': icons,
    'next/link': { __esModule: true, default: 'a' },
    'next/cache': { revalidatePath: neverCalled('revalidatePath') },
    'next/navigation': { redirect: neverCalled('redirect') },
    'components/ui/button': tags('Button'),
    'components/ui/input': { Input: 'input' },
    'features/dashboard/components/ViewerTime': tags('ViewerTime'),
    [`${OPERATIONS}PlatformUI`]: tags('Callout', 'EmptyState', 'LinkRows', 'PageBody', 'PageHeader', 'Pill', 'PlatformPage', 'Section', 'StatTiles', 'StatusBadge', 'Timeline', 'TwoColumn'),
    [`${OPERATIONS}ListSection`]: tags('Pager'),
    [`${OPERATIONS}SubmitButton`]: tags('ConfirmSubmitButton'),
    [`${OPERATIONS}PopoverControls`]: tags('PopoverSelect', 'PopoverTemporalInput'),
    'features/platform/calendar/components/CalendarBlockForm': tags('CalendarBlockForm'),
    'features/platform/calendar/components/CalendarHoldBar': tags('CalendarHoldBar'),
    'features/dashboard/lib/keystoneClient': { keystoneClient: async (document, variables) => {
      const operation = /^\s*query (\w+)/.exec(document)?.[1];
      if (operation === 'PlatformCapabilities') return { success: true, data: { authenticatedItem: { isActive: true, role: { canManageCalendar, canReadListings: true, canReadProperties: true, canReadReservations: true } } } };
      assert.equal(operation, 'HostCalendar', 'only calendar reads are expected');
      if (readFails) return { success: false, error: 'offline' };
      asked = variables;
      const wanted = variables.blockableWhere.title?.contains.toLowerCase() ?? '';
      const found = titles.filter((title) => title.toLowerCase().includes(wanted));
      return { success: true, data: {
        listings: [], listingsCount: 250, holds: [], holdsCount: 500,
        blockable: found.slice(0, 300).map((title) => ({ id: title, title, status: 'draft', hostOrganization: { id: 'host' }, property: { name: 'Property', timezone: 'UTC' } })),
        blockableCount: found.length,
      } };
    } },
  });
  const { HostCalendarPage } = load('features/platform/calendar/screens/HostCalendarPage');
  return async function open(params = {}) {
    const all = nodes(await HostCalendarPage({ searchParams: Promise.resolve(params) }));
    const panel = all.find((node) => node.type === 'details' && /Block nights/.test(text(node)));
    const inside = panel ? nodes(panel) : [];
    const form = inside.find((node) => node.type === 'form' && nodes(node).some((field) => field.props.name === 'listingQ'));
    const clear = inside.find((node) => node.type === 'a' && text(node) === 'Clear search');
    return {
      asked, text: all.filter((node) => typeof node.type === 'string').slice(0, 1).map(text).join(''),
      panel: panel && { open: panel.props.open === true, text: text(panel) },
      offered: inside.find((node) => node.type === 'CalendarBlockForm')?.props.listings.map((listing) => listing.title) ?? null,
      search: form && nodes(form).find((node) => node.props.name === 'listingQ').props.defaultValue,
      /** The address fields the browser would send for this form with `title` typed in. */
      find: (title) => {
        assert.ok(form, 'the listing search is on the page');
        assert.equal(form.props.action, CALENDAR);
        const fields = nodes(form).filter((node) => node.type === 'input' && node.props.name);
        return { ...Object.fromEntries(fields.map((node) => [node.props.name, node.props.value ?? node.props.defaultValue ?? ''])), listingQ: title };
      },
      clear: clear && (() => {
        const url = new URL(clear.props.href, 'https://store.invalid');
        assert.equal(url.pathname, CALENDAR);
        return Object.fromEntries(url.searchParams);
      })(),
    };
  };
}
const NONE_TO_HOLD = /No draft, published, or paused listings/;

test('a mistyped title says nothing matched and can be corrected in place', async () => {
  const open = calendar();
  const missed = await open({ month: '2027-03', listingQ: 'Lsting' });
  assert.match(missed.panel.text, /No listings match “Lsting”/);
  assert.doesNotMatch(missed.panel.text, NONE_TO_HOLD);
  assert.equal(missed.search, 'Lsting');
  assert.equal(missed.offered, null);
  assert.deepEqual((await open(missed.find('Listing 007'))).offered, ['Listing 007']);
});

test('a search reaches a listing past the first 300 and shows it without reopening the panel', async () => {
  const open = calendar();
  const start = await open({ month: '2027-03' });
  assert.equal(start.panel.open, false);
  assert.equal(start.offered.includes('Listing 349'), false);
  const found = await open(start.find('listing 349'));
  assert.deepEqual(found.offered, ['Listing 349']);
  assert.equal(found.panel.open, true);
});

test('searching and clearing keep the month, the listing page and the holds page', async () => {
  const open = calendar();
  const place = { month: '2027-03', page: '3', holds: '2' };
  const found = await open((await open(place)).find('Listing 00'));
  assert.deepEqual([found.asked.rowSkip, found.asked.holdSkip], [200, 200]);
  assert.deepEqual(found.find('x'), { ...place, listingQ: 'x' });
  assert.deepEqual(found.clear, place);
});

test('clearing a search offers every listing again on the ordinary page', async () => {
  const open = calendar();
  const { clear } = await open({ month: '2027-03', listingQ: 'zzz' });
  assert.deepEqual(clear, { month: '2027-03' });
  const cleared = await open(clear);
  assert.equal(cleared.asked.blockableWhere.title, undefined);
  assert.equal(cleared.offered.length, 300);
  assert.match(cleared.panel.text, /300 of 350 listings/);
  assert.equal(cleared.search, '');
  assert.equal(cleared.clear, undefined);
  assert.equal(cleared.panel.open, false);
});

test('a short list needs no search, and a store with nothing to hold says so', async () => {
  const short = await calendar({ titles: ['Alpha loft', 'Beach hut'] })({ month: '2027-03' });
  assert.deepEqual(short.offered, ['Alpha loft', 'Beach hut']);
  assert.equal(short.search, undefined);
  const empty = await calendar({ titles: [] })({ month: '2027-03' });
  assert.match(empty.panel.text, NONE_TO_HOLD);
  assert.equal(empty.search, undefined);
});

test('a failed read is not reported as no match, and a view-only role gets no search', async () => {
  const failed = await calendar({ readFails: true })({ month: '2027-03', listingQ: 'Listing' });
  assert.match(failed.panel.text, /Listings are unavailable/);
  assert.doesNotMatch(failed.panel.text, /No listings match/);
  const viewOnly = await calendar({ canManageCalendar: false })({ month: '2027-03', listingQ: 'zzz' });
  assert.equal(viewOnly.panel, undefined);
  assert.match(viewOnly.text, /can see the calendar but not hold or release nights/);
});
