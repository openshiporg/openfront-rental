// Offline component probe: inspect the committed rows before running passive effects.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, imports) {
  const source = fs.readFileSync(path.resolve(__dirname, '../features/storefront', file), 'utf8');
  const { outputText, diagnostics } = ts.transpileModule(source, {
    fileName: file, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  assert.equal(diagnostics.length, 0);
  const out = {};
  Function('exports', 'require', 'setTimeout', 'clearTimeout', outputText)(out, name => {
    assert.ok(Object.hasOwn(imports, name), name);
    return imports[name];
  }, imports.setTimeout, imports.clearTimeout);
  return out;
}
const dates = load('lib/dates.ts', {});
const day = '2032-12-30';
const rows = { home: { calendar: { from: day, to: '2033-01-14', unavailable: [] }, price: { status: 'unavailable' }, next: '2033-01-04' } };

function page() {
  const props = { initialDay: day, initialEvidence: rows, stays: [{ id: 'home', slug: 'home', title: 'Home' }] };
  const states = [], calls = [];
  let cursor, effect, deps, cleanup, timer;
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in states)) states[i] = initial;
      return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }];
    },
    useEffect(fn, next) {
      if (!deps || next.some((v, i) => v !== deps[i])) effect = () => {
        cleanup?.(); deps = next; cleanup = fn();
      };
    },
  };
  const { HomeAvailability } = load('components/HomeAvailability.tsx', {
    react: hooks, 'react/jsx-runtime': require('react/jsx-runtime'), 'next/link': { default: 'a' },
    'lucide-react': { ChevronRight: 'icon' }, '@/components/ui/calendar': { Calendar: 'calendar' },
    './GuestPicker': { Stepper: 'stepper' }, './StayImage': {}, './StorefrontLocale': { useStorefrontLocale: () => 'en-US' },
    '../lib/data/stay-availability': { checkHomeStaysAction: input => new Promise(resolve => calls.push({ input, resolve })) },
    '../lib/dates': dates, '../lib/format': {},
    setTimeout: fn => { timer = fn; return fn; }, clearTimeout: () => { timer = undefined; },
  });
  function render() {
    cursor = 0; effect = undefined;
    const nodes = [];
    function walk(node) {
      if (Array.isArray(node)) return node.forEach(walk);
      if (node?.props) { nodes.push(node); walk(node.props.children); }
    }
    walk(HomeAvailability(props));
    const byType = type => nodes.find(node => node.type === type).props;
    const view = {
      guests: byType('stepper').onChange, select: byType('calendar').onSelect,
      busy: nodes.find(node => 'aria-busy' in node.props).props['aria-busy'],
      nights: nodes.filter(node => node.props.role === 'listitem').map(node => node.props.className),
      href: byType('a').href, text: nodes.map(node => node.props.children).filter(v => typeof v === 'string').join(' '),
    };
    effect?.();
    return view;
  }
  return { render, calls, run() { const fn = timer; timer = undefined; assert.ok(fn, 'expected a fresh availability check'); return fn(); } };
}

test('changing arrival immediately hides the old strip and next-free date', () => {
  const { render, calls } = page();
  const opening = render();
  assert.match(opening.nights[0], /is-free/);
  assert.match(opening.text, /Next free/);
  opening.select(undefined, new Date(2033, 0, 1, 12));
  const partial = render();
  assert.equal(partial.busy, false);
  assert.ok(partial.nights.every(n => n.includes('is-unknown')));
  assert.doesNotMatch(partial.text, /Next free/);
  assert.equal(partial.href, '/stays/home');
  assert.equal(calls.length, 0);
});

test('returning to the opening party rechecks; a late response cannot replace the new result', async () => {
  const { render, run, calls } = page();
  render().guests(3);
  const changed = render();
  assert.equal(changed.busy, true);
  assert.doesNotMatch(changed.text, /Next free/);
  const old = run();
  changed.guests(2);
  const back = render();
  assert.equal(back.busy, true);
  assert.doesNotMatch(back.text, /Next free/);
  const fresh = run();
  assert.deepEqual(calls.map(c => c.input.adults), [3, 2]);
  calls[1].resolve({ home: { ...rows.home, calendar: { ...rows.home.calendar, unavailable: [{ start: day, end: '2032-12-31' }] }, next: null } });
  await fresh;
  calls[0].resolve(rows);
  await old;
  const current = render();
  assert.match(current.nights[0], /is-booked/);
  assert.match(current.nights[1], /is-free/);
  assert.doesNotMatch(current.nights[3], /is-selected/);
  assert.match(current.href, /checkIn=2032-12-30&checkOut=2033-01-02&adults=2/);
});

test('a completed check missing a row does not leave that home checking forever', async () => {
  const { render, run, calls } = page();
  render().guests(4);
  render();
  const task = run();
  calls[0].resolve({});
  await task;
  const view = render();
  assert.equal(view.busy, false);
  assert.match(view.text, /Couldn’t check dates/);
});
