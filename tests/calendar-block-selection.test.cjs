// Calendar, "Block nights": the listing shown in the form is always the one that would be blocked. A listing found by search
// stays shown and chosen when the operator changes month, clears the search or is refused, and is never swapped for another.
// Real page, calendar read, block form, dropdown and block action. React's hooks run in memory; the GraphQL transport, Next,
// layout, date picker and popover are stand-ins. No DB, network or browser, and no nights are blocked.
// Run: node --test tests/calendar-block-selection.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const OPERATIONS = 'features/platform/operations/components/';
const jsx = (type, props, key) => ({ type, props, key });
const tags = new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) });
const text = (n) => (Array.isArray(n) ? n.map(text).join('') : n?.props ? text(n.props.children) : typeof n === 'string' || typeof n === 'number' ? String(n) : '');

/** 300 listings sort before Seaview, so it is only offered after a search. */
const TITLES = [...Array.from({ length: 300 }, (_, i) => `Alder ${String(i).padStart(3, '0')}`), 'Seaview'];
const NO_CHOICE = 'Choose a listing';

function calendar(blockable) {
  const cells = new Map(), sent = [];
  let cell, tree, element, reply = () => ({ success: true, data: {} });
  // State belongs to a component's place in the tree and its key, as in React.
  const slot = (make) => { const { values } = cell; const i = cell.index++; return i in values ? values[i] : (values[i] = make()); };
  const React = {
    __esModule: true, Children: { forEach: (children, visit) => [children].flat(Infinity).forEach((child) => visit(child)) }, isValidElement: (n) => Boolean(n?.props),
    useState: (initial) => { const s = slot(() => ({ value: typeof initial === 'function' ? initial() : initial })); return [s.value, (next) => { s.value = typeof next === 'function' ? next(s.value) : next; }]; },
    useActionState: (action, initial) => { const s = slot(() => ({ value: initial })); return [s.value, async (data) => { s.value = await action(s.value, data); }, false]; },
    useMemo: (make) => { slot(() => null); return make(); }, useRef: (current) => slot(() => ({ current })), useId: () => 'id', useEffect() {},
  };
  const render = (n, place, live) => {
    if (Array.isArray(n)) return n.flatMap((child, i) => render(child, `${place}/${child?.key ?? i}`, live));
    if (!n?.props) return n == null || typeof n === 'boolean' ? [] : [n];
    if (typeof n.type === 'function') {
      const at = `${place}/${n.type.name}:${n.key ?? ''}`; live.add(at);
      if (!cells.has(at)) cells.set(at, { values: [] });
      cell = cells.get(at); cell.index = 0;
      return render(n.type(n.props), at, live);
    }
    return [{ type: n.type, props: { ...n.props, children: render(n.props.children, `${place}/${String(n.type)}:${n.key ?? ''}`, live) } }];
  };
  const draw = () => { const live = new Set(); tree = render(element, '', live); for (const at of cells.keys()) if (!live.has(at)) cells.delete(at); };
  const all = (n = tree) => (Array.isArray(n) ? n.flatMap((child) => all(child)) : n?.props ? [n, ...all(n.props.children)] : []);

  const ports = {
    react: React, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' }, 'lucide-react': tags, 'next/link': { __esModule: true, default: 'a' },
    'next/cache': { revalidatePath() {} }, 'next/navigation': { redirect() {} }, 'lib/utils': { cn: () => '' }, 'components/ui/input': { Input: 'input' },
    [`${OPERATIONS}PlatformUI`]: tags, [`${OPERATIONS}ListSection`]: tags, [`${OPERATIONS}SubmitButton`]: tags, [`${OPERATIONS}StayRangeField`]: tags,
    'features/platform/calendar/components/CalendarHoldBar': tags, 'features/dashboard/components/ViewerTime': tags,
    'features/dashboard/lib/keystoneClient': { keystoneClient: async (document, variables) => {
      if (/query PlatformCapabilities/.test(document)) return { success: true, data: { authenticatedItem: { isActive: true, role: { canManageCalendar: true, canReadListings: true, canReadProperties: true, canReadReservations: true } } } };
      if (/mutation CreateCalendarBlock/.test(document)) { sent.push(variables.data); return reply(); }
      assert.match(document, /query HostCalendar\(/);
      const wanted = variables.blockableWhere.title?.contains.toLowerCase() ?? '', found = TITLES.filter((title) => title.toLowerCase().includes(wanted));
      return { success: true, data: { listings: [], listingsCount: 0, holds: [], holdsCount: 0, blockableCount: found.length, blockable: blockable ?? found.slice(0, 300).map((title) => ({ id: title, title, status: title === 'Seaview' ? 'paused' : 'published', hostOrganization: { id: 'host' }, property: { name: 'Property', timezone: title === 'Seaview' ? 'Pacific/Kiritimati' : 'Pacific/Pago_Pago' } })) } };
    } },
  };
  const loaded = {};
  const load = (relative) => {
    const file = ['.ts', '.tsx'].map((end) => path.join(root, relative) + end).find((name) => fs.existsSync(name));
    assert.ok(file, `Missing ${relative}`);
    if (loaded[file]) return loaded[file];
    const { outputText, diagnostics } = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
    assert.equal(diagnostics.length, 0, `${relative} does not parse`);
    const exports = loaded[file] = {};
    Function('exports', 'require', outputText)(exports, (id) => {
      const key = id.startsWith('@/') ? id.slice(2) : id.startsWith('.') ? path.relative(root, path.resolve(path.dirname(file), id)).split(path.sep).join('/') : id;
      if (Object.hasOwn(ports, key)) return ports[key];
      if (key.startsWith('components/ui/')) return tags;
      assert.notEqual(key, id, `Unexpected import ${id}`);
      return load(key);
    });
    return exports;
  };
  const { HostCalendarPage } = load('features/platform/calendar/screens/HostCalendarPage');
  const form = () => { const found = all().find((n) => n.type === 'form' && typeof n.props.action === 'function' && all(n).some((field) => field.props.name === 'listingKey')); assert.ok(found, 'the block form is shown'); return found; };
  const field = (name) => all(form()).find((n) => n.type === 'input' && n.props.name === name);
  return {
    sent, answer: (next) => { reply = next; },
    /** A link to the same page: its data changes, the form stays mounted. */
    async go(href) { element = await HostCalendarPage({ searchParams: Promise.resolve(Object.fromEntries(new URL(href, 'https://store.invalid').searchParams)) }); draw(); },
    async follow(label) { const link = all().find((n) => n.type === 'a' && (n.props['aria-label'] === label || text(n) === label)); assert.ok(link, `${label} link`); await this.go(link.props.href); },
    /** What the operator sees in the listing field, and what the form would send for it. */
    listing: () => { const button = all(form()).find((n) => n.props.role === 'combobox'); return { shown: text(button), value: field('listingKey').props.value }; },
    async choose(title) {
      const option = () => all(form()).find((n) => n.type === 'button' && n.props.role === 'option' && text(n).startsWith(title));
      assert.ok(option(), `${title} is offered`); option().props.onClick(); draw();
    },
    offered: () => all(form()).filter((n) => n.props.role === 'option').map(text), earliest: () => all(form()).find((n) => n.type === 'StayRangeField').props.minDate,
    async block(startDate, endDate) { const data = new Map([['listingKey', field('listingKey').props.value], ['startDate', startDate], ['endDate', endDate], ['reason', 'owner_block'], ['notes', '']]); await form().props.action(data); draw(); },
    problem: () => all(form()).filter((n) => n.type === 'Callout').map(text).join(''),
  };
}
const SEARCH = '/dashboard/platform/calendar?month=2031-03&listingQ=Seaview';
const chosen = { shown: 'Seaview · Property · paused', value: 'Seaview:host' };

test('same-title listings show their property in the options and the chosen label', async () => {
  const studio = { title: 'Studio', status: 'published', hostOrganization: { id: 'host' } };
  const page = calendar([
    { ...studio, id: 'a', property: { name: 'Harbor House', timezone: 'UTC' } },
    { ...studio, id: 'b', property: { name: 'Mill Lane', timezone: 'UTC' } },
    { ...studio, id: 'c', title: 'Cabin', property: null, status: 'paused' },
  ]);
  await page.go('/dashboard/platform/calendar');
  assert.deepEqual(page.offered().filter((label) => label.startsWith('Studio')), ['Studio · Harbor House', 'Studio · Mill Lane']);
  await page.choose('Studio · Mill Lane');
  assert.deepEqual(page.listing(), { shown: 'Studio · Mill Lane', value: 'b:host' });
  await page.choose('Cabin');
  assert.deepEqual(page.listing(), { shown: 'Cabin · paused', value: 'c:host' });
});

for (const step of ['Next month', 'Previous month', 'Today', 'Clear search']) {
  test(`${step} keeps showing the listing that was found by search and would be blocked`, async () => {
    const page = calendar();
    await page.go(SEARCH);
    await page.choose('Seaview');
    const earliest = page.earliest();
    await page.follow(step);
    assert.deepEqual(page.listing(), chosen);
    assert.equal(page.earliest(), earliest);
  });
}

test('blocking after changing month blocks that listing, and the form then starts empty', async () => {
  const page = calendar();
  await page.go(SEARCH);
  await page.choose('Seaview');
  await page.follow('Next month');
  await page.block('2031-04-10', '2031-04-12');
  assert.deepEqual(page.sent.map((block) => [block.listing.connect.id, block.startDate]), [['Seaview', '2031-04-10']]);
  assert.deepEqual(page.listing(), { shown: NO_CHOICE, value: '' });
  assert.equal(page.offered().some((title) => title.startsWith('Seaview')), false);
});

test('refused dates keep the listing shown, and other dates then block the same one', async () => {
  const page = calendar();
  await page.go(SEARCH);
  await page.choose('Seaview');
  await page.follow('Next month');
  page.answer(() => ({ success: false, errors: [{ message: 'This overlaps an active reservation or calendar block' }] }));
  await page.block('2031-04-10', '2031-04-12');
  assert.match(page.problem(), /Those nights overlap/);
  assert.deepEqual(page.listing(), chosen);
  await page.follow('Next month');
  assert.deepEqual(page.listing(), chosen);
  page.answer(() => ({ success: true, data: {} }));
  await page.block('2031-04-20', '2031-04-22');
  assert.deepEqual(page.sent.map((block) => block.listing.connect.id), ['Seaview', 'Seaview']);
});

test('choosing a different listing after changing month replaces it completely', async () => {
  const page = calendar();
  await page.go(SEARCH);
  await page.choose('Seaview');
  await page.follow('Next month');
  await page.choose('Alder 007');
  assert.deepEqual(page.listing(), { shown: 'Alder 007 · Property', value: 'Alder 007:host' });
  assert.equal(page.offered().filter((title) => title.startsWith('Seaview')).length, 0);
});

test('with nothing chosen, changing month chooses nothing; a listed one stays listed once', async () => {
  const page = calendar();
  await page.go(SEARCH);
  await page.follow('Next month');
  assert.deepEqual(page.listing(), { shown: NO_CHOICE, value: '' });
  await page.choose('Alder 007');
  await page.follow('Next month');
  assert.equal(page.listing().shown, 'Alder 007 · Property');
  assert.equal(page.offered().filter((title) => title === 'Alder 007 · Property').length, 1);
});
