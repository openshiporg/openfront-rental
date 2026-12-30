const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const test = require('node:test');
const OPERATIONS = 'features/platform/operations/components/';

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
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const tasks = 'features/platform/tasks/';
const route = 'app/dashboard/(admin)/platform/tasks/page';
const blank = () => null;
const link = { __esModule: true, default: ({ scroll, ...props }) => React.createElement('a', props) };
const calls = [];
let result, manager;
const load = loader({
  'next/link': link, 'next/form': { __esModule: true, default: 'form' },
  'lucide-react': new Proxy({}, { get: () => blank }),
  'components/ui/button': { Button: ({ children }) => children }, 'components/ui/input': { Input: 'input' },
  'features/dashboard/components/PageBreadcrumbs': { PageBreadcrumbs: blank },
  'features/dashboard/components/ViewerTime': { ViewerTime: blank },
  'features/keystone/utils/propertyTaskLifecycle': { propertyTaskChecklist: () => [] },
  'features/platform/lib/capabilities': { getPlatformCapabilities: async () => ({ known: true, canManageProperties: manager }) },
  [OPERATIONS + 'FormControls']: { Disclosure: ({ children }) => children },
  [OPERATIONS + 'SubmitButton']: {}, [tasks + 'components/TaskNoteForm']: {},
  [tasks + 'components/TaskCreateForm']: { TaskCreateForm: () => React.createElement('input', { name: 'draft' }) },
  [tasks + 'actions/tasks']: {
    getOperationsTasks: async input => { calls.push(input); return result; },
    getTaskFormOptions: async () => ({ data: { rules: [], properties: [{ id: 'p', hostOrganization: { id: 'h' } }] } }),
  },
});
const { TASK_PAGE_SIZE: size } = load(tasks + 'lib/taskBoard');
const page = load(route).default;
async function board(params, count, rows, manage = false) {
  manager = manage;
  const status = params.view;
  const history = Array.from({ length: rows }, (_, i) => ({ id: String(i), title: 'Hall turnover ' + ((Number(params.page || 1) - 1) * size + i + 1), status, taskType: 'turnover_cleaning' }));
  result = count === null ? { data: null, error: 'Read failed' } : { data: {
    history, open: [], done: [], lanes: {}, chips: {}, openCount: 0, doneCount: 0, total: count,
    counts: { all: count, unassigned: null, completed: 0, cancelled: 0, [status]: count },
  } };
  const before = calls.length;
  const node = await page({ searchParams: Promise.resolve(params) });
  assert.equal(calls.length, before + 1);
  assert.deepEqual(calls.at(-1), { view: status, q: params.q || '', type: params.type || 'all', page: Number(params.page || 1) });
  return node;
}
const text = async (...args) => renderToStaticMarkup(await board(...args)).replace(/<[^>]*>/g, '');
for (const view of ['completed', 'cancelled']) {
  test(view + ': a stale history page is not an empty search or a displayed range', async () => {
    for (const count of [size + 1, 2 * size, 1, size]) {
      const out = await text({ view, type: 'turnover', q: 'Hall', page: '3' }, count, 0);
      assert.match(out, /This page is no longer available/);
      assert.ok(out.includes('Page 3 is past the last page (' + Math.ceil(count / size) + ').'));
      assert.doesNotMatch(out, /No (completed|cancelled) tasks|Showing |Page 3 of/);
    }
    assert.match(await text({ view, page: '2' }, size, 0), /This page is no longer available/);
  });
}
test('unfiltered cancellation history uses its own page count', async () => {
  assert.match(await text({ view: 'cancelled', page: '4' }, 51, 0), /Page 4 is past the last page \(3\)\./);
});
test('real last page, zero matches, no history, and unavailable remain distinct', async () => {
  const p = { view: 'completed', type: 'turnover', q: 'Hall', page: '2' };
  const valid = await text(p, size + 1, 1);
  assert.match(valid, /Hall turnover 26/);
  assert.match(valid, /Showing 26–26 of 26/);
  assert.match(valid, /Page 2 of 2/);
  assert.match(await text(p, 0, 0), /No completed tasks match/);
  assert.match(await text({ view: 'cancelled' }, 0, 0), /No cancelled tasks/);
  assert.match(await text(p, null, 0), /Tasks are unavailable/);
  assert.match(await text(p, size, 1), /Hall turnover 26/);
  assert.doesNotMatch(await text(p, size, 1), /no longer available/);
  assert.doesNotMatch(await text(p, size + 1, 0), /no longer available/);
});

for (const view of ['completed', 'cancelled']) {
  test(view + ': inconsistent cards keep the original pager without a calculated range', async () => {
    for (const [page, count, rows] of [[2, 51, 1], [2, 26, 2], [2, 0, 1], [2, 25, 1], [3, 26, 1], [1, 51, 24], [1, 1, 2], [2, 51, 26]]) {
      const params = { view, type: 'turnover', q: 'Hall', page: String(page) };
      const html = renderToStaticMarkup(await board(params, count, rows));
      const section = html.match(/<section aria-label="(?:Completed|Cancelled) tasks"[\s\S]*?<\/section>/)?.[0];
      assert.ok(section);
      assert.doesNotMatch(section, /Showing |No tasks|no longer available/);
      assert.doesNotMatch(section.match(/<header[\s\S]*?<\/header>/)[0].replace(/<[^>]*>/g, ''), /\d/);
      assert.equal((section.match(/<article /g) || []).length, rows);
      assert.ok(section.includes('Hall turnover ' + ((page - 1) * size + rows)));
      if (count <= size) {
        assert.doesNotMatch(section, /<footer/);
      } else if (page <= Math.ceil(count / size)) {
        const expected = Math.min(size, count - (page - 1) * size);
        const valid = renderToStaticMarkup(await board(params, count, expected));
        const pager = markup => markup.match(/<nav aria-label="Pagination"[\s\S]*?<\/nav>/)?.[0];
        assert.ok(pager(valid));
        assert.equal(pager(section), pager(valid));
      } else {
        assert.match(section, /aria-label="Previous page"/);
        assert.doesNotMatch(section, /aria-label="Next page"/);
      }
    }
    for (const [page, count, rows] of [[1, 25, 25], [1, 26, 25], [2, 50, 25], [2, 28, 3], [3, 51, 1]]) {
      const out = await text({ view, page: String(page) }, count, rows);
      assert.ok(out.includes('history' + count));
      if (count > size) {
        assert.ok(out.includes('Showing ' + ((page - 1) * size + 1) + '–' + Math.min(page * size, count) + ' of ' + count));
      }
    }
  });

  test(view + ': an empty page with a positive count is not an empty history', async () => {
    const p = { view, type: 'turnover', q: 'Hall', page: '2' };
    const html = renderToStaticMarkup(await board(p, 51, 0));
    const footer = html.match(/<footer[\s\S]*?<\/footer>/)?.[0];
    assert.ok(footer);
    assert.match(html, /No tasks were returned for this page/);
    assert.doesNotMatch(html, /Showing |No (completed|cancelled) tasks|no longer available/);
    assert.match(footer, /Page 2 of 3/);
    assert.match(footer, /aria-label="Previous page"/);
    assert.match(footer, /aria-label="Next page"/);
    const first = '/dashboard/platform/tasks?view=' + view + '&amp;type=turnover&amp;q=Hall';
    assert.deepEqual([...footer.matchAll(/href="([^"]+)"/g)].map(m => m[1]), [first, first + '&amp;page=3']);
    for (const [page, count] of [['1', 1], ['1', 26], ['2', 26], ['3', 51]]) {
      const gap = await text({ view, page }, count, 0);
      assert.match(gap, /No tasks were returned for this page/);
      assert.doesNotMatch(gap, /Showing |No (completed|cancelled) tasks|no longer available/);
    }
    for (const [count, rows] of [[0, 0], [25, 0], [51, 25], [25, 1], [null, 0]]) {
      const other = await text(p, count, rows);
      assert.doesNotMatch(other, /No tasks were returned for this page/);
      if (rows) assert.match(other, /Hall turnover 26/);
      if (rows === 25) assert.match(other, /Showing 26–50 of 51/);
    }
  });

  test(view + ': preserve Previous on stale pages only where already paged', async () => {
    for (const count of [26, 50]) {
      const html = renderToStaticMarkup(await board({ view, type: 'turnover', q: 'Hall', page: '3' }, count, 0));
      const footer = html.match(/<footer[\s\S]*?<\/footer>/)?.[0];
      assert.ok(footer);
      assert.match(footer, /aria-label="Pagination"/);
      assert.match(footer, /aria-label="Previous page"/);
      assert.deepEqual([...footer.matchAll(/href="([^"]+)"/g)].map(m => m[1]), [
        '/dashboard/platform/tasks?view=' + view + '&amp;type=turnover&amp;q=Hall&amp;page=2',
      ]);
      assert.doesNotMatch(footer, /Showing |Page 3 of/);
    }
    assert.doesNotMatch(renderToStaticMarkup(await board({ view, page: '2' }, 25, 0)), /Previous page|Pagination/);
  });
}
