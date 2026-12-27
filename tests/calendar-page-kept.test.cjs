// Calendar: changing month, or retrying a failed load, stays on the same page of listings.
// Real page, calendar read, permissions read and links. Replaced: the GraphQL transport, Next, icons, layout components
// and form controls. No DB, network or browser, and any write fails the test.
// Run: node --test tests/calendar-page-kept.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const CALENDAR = '/dashboard/platform/calendar';
const OPERATIONS = 'features/platform/operations/components/';
/** Any named component stands in as a plain tag. */
const tags = new Proxy({}, { get: (_, name) => (name === '__esModule' ? undefined : name) });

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
/** Every element in document order, including those handed over as an `action`. */
const nodes = (node) => (Array.isArray(node) ? node.flatMap(nodes)
  : !node?.props ? []
  : [node, ...nodes(typeof node.props.action === 'object' ? node.props.action : null), ...nodes(node.props.children)]);
const text = (node) => (Array.isArray(node) ? node.map(text).join('') : node?.props ? text(node.props.children) : typeof node === 'string' ? node : '');

const LISTINGS = Array.from({ length: 250 }, (_, index) => ({ id: `l${index}`, title: `Listing ${index}`, status: 'published', hostOrganization: { id: 'host' }, property: { name: 'Property', timezone: 'UTC' } }));

function calendar(listings = LISTINGS, blocks = []) {
  const server = { down: false, asked: null };
  const load = loader({
    'lucide-react': tags, 'next/link': { __esModule: true, default: 'a' },
    'next/cache': { revalidatePath: () => assert.fail('no write expected') }, 'next/navigation': { redirect: () => assert.fail('no write expected') },
    'components/ui/button': tags,
    ...Object.fromEntries(['PlatformUI', 'ListSection', 'SubmitButton', 'FormControls'].map((name) => [OPERATIONS + name, tags])),
    'features/dashboard/components/ViewerTime': tags,
    'features/platform/calendar/components/CalendarBlockForm': tags, 'features/platform/calendar/components/CalendarHoldBar': tags,
    'features/dashboard/lib/keystoneClient': { keystoneClient: async (document, variables) => {
      const operation = /^\s*query (\w+)/.exec(document)?.[1];
      if (operation === 'PlatformCapabilities') return { success: true, data: { authenticatedItem: { isActive: true, role: { canManageCalendar: true, canReadListings: true, canReadProperties: true, canReadReservations: true } } } };
      if (operation === 'HostCalendarBlocks') return { success: true, data: { calendarBlocks: blocks, calendarBlocksCount: blocks.length } };
      assert.equal(operation, 'HostCalendar', 'only calendar reads are expected');
      server.asked = variables;
      if (server.down) return { success: false, error: 'offline' };
      return { success: true, data: { listings: listings.slice(variables.rowSkip, variables.rowSkip + variables.rowTake), listingsCount: listings.length, blockable: LISTINGS, blockableCount: LISTINGS.length, holds: [], holdsCount: 500 } };
    } },
  });
  const { HostCalendarPage } = load('features/platform/calendar/screens/HostCalendarPage');
  const params = (href) => {
    const url = new URL(href, 'https://store.invalid');
    assert.equal(url.pathname, CALENDAR);
    return Object.fromEntries(url.searchParams);
  };
  async function open(href) {
    const all = nodes(await HostCalendarPage({ searchParams: Promise.resolve(params(href)) }));
    const links = (label) => all.filter((node) => node.type === 'a' && (label instanceof RegExp ? label.test(text(node)) : (node.props['aria-label'] || text(node)) === label)).map((node) => node.props.href);
    const picker = all.find((node) => node.type === 'form' && nodes(node).some((field) => field.props.id === 'calendar-month'));
    return {
      bars: all.filter((node) => node.type === 'CalendarHoldBar').map((node) => node.props),
      links, rows: all.filter((node) => node.type === 'p' && /^Listing \d+$/.test(text(node))).map(text),
      jump: (month) => `${CALENDAR}?${new URLSearchParams(nodes(picker).filter((node) => node.props.name).map((node) => [node.props.name, node.props.name === 'month' ? month : node.props.value]))}`,
    };
  }
  return { open, server, params };
}
test('hold details name the listing that placed the hold on both shared-unit rows', async () => {
  const unit = { id: 'suite' };
  const listings = LISTINGS.slice(0, 2).map((listing) => ({ ...listing, accommodationUnit: unit }));
  const hold = { id: 'hold', status: 'active', reason: 'owner_block', startDate: '2027-03-04', endDate: '2027-03-06', listing: listings[1] };
  const { bars } = await calendar(listings, [hold]).open(CALENDAR + '?month=2027-03');
  assert.equal(bars.length, 2);
  assert.match(bars[0].label, /via Listing 1/);
  assert.equal(bars[0].heading, 'Owner hold · via Listing 1');
  assert.equal(bars[1].heading, 'Owner hold · Listing 1');
  assert.ok(bars.every((bar) => bar.id === hold.id));
});

const PLACE = `${CALENDAR}?month=2027-03&page=3`;

test('Previous, Next, Today and the month picker stay on the same page of listings', async () => {
  const { open, params } = calendar();
  const start = await open(PLACE);
  assert.deepEqual([start.rows.length, start.rows[0]], [50, 'Listing 200']);
  const moves = { '2027-02': start.links('Previous month')[0], '2027-04': start.links('Next month')[0], '2027-09': start.jump('2027-09'), today: start.links('Today')[0] };
  for (const [month, href] of Object.entries(moves)) {
    assert.deepEqual(params(href), month === 'today' ? { page: '3' } : { month, page: '3' });
    assert.deepEqual((await open(href)).rows, start.rows, month);
  }
});

test('Try again repeats the load that failed: month, listing page, holds page and listing search', async () => {
  const { open, server, params } = calendar();
  const place = `${PLACE}&holds=2&listingQ=Listing+2`;
  server.down = true;
  const failed = await open(place);
  const wanted = server.asked;
  const retries = failed.links('Try again');
  assert.equal(retries.length, 2);
  for (const href of retries) assert.deepEqual(params(href), params(place));
  server.down = false;
  assert.equal((await open(retries[0])).rows[0], 'Listing 200');
  assert.deepEqual({ ...server.asked, now: 0 }, { ...wanted, now: 0 });
});

test('changing month while the calendar is unavailable still keeps the page', async () => {
  const { open, server, params } = calendar();
  server.down = true;
  assert.deepEqual(params((await open(PLACE)).links('Next month')[0]), { month: '2027-04', page: '3' });
});

test('a month change starts holds at their first page and the block search afresh', async () => {
  const { open, params } = calendar();
  assert.deepEqual(params((await open(`${PLACE}&holds=2&listingQ=Listing`)).links('Next month')[0]), { month: '2027-04', page: '3' });
});

test('correcting an invalid month keeps the page, and a page past the end leads back to the last one', async () => {
  const { open, params } = calendar();
  const [correct] = (await open(`${CALENDAR}?month=2027-13&page=2`)).links(/^Use /);
  assert.equal(params(correct).page, '2');
  assert.equal(params((await open(`${CALENDAR}?month=2027-03&page=40`)).links('Next month')[0]).page, '3');
});

test('the first page keeps plain addresses', async () => {
  const { open, server } = calendar();
  const first = await open(`${CALENDAR}?month=2027-03`);
  assert.deepEqual([first.links('Next month')[0], first.links('Today')[0], first.jump('2027-05')], [`${CALENDAR}?month=2027-04`, CALENDAR, `${CALENDAR}?month=2027-05`]);
  server.down = true;
  assert.equal((await open(`${CALENDAR}?month=2027-03&page=-4`)).links('Try again')[0], `${CALENDAR}?month=2027-03`);
});
