const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
require('../sheet/rows.js');
require('./fixtures.js');

const { shiftDate, toRows, toClipboardText } = globalThis.ControlSheet;

class Node {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.listeners = {};
    this.dataset = {};
    this.style = {};
    this.hidden = false;
    this.value = '';
    if (tag === 'input') this.min = this.max = '';
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  attachShadow() { return (this.shadowRoot = new Node('#shadow')); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type) { (this.listeners[type] || []).forEach((fn) => fn()); }
  click() { this.dispatch('click'); }
  checkValidity() {
    return /^\d{4}-\d{2}-\d{2}$/.test(this.value) && this.value >= this.min && this.value <= this.max;
  }
  find(match) {
    if (match(this)) return this;
    for (const child of this.children) {
      const found = child.find?.(match);
      if (found) return found;
    }
  }
}

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function mountOverlay(content = []) {
  const requested = [];
  const body = new Node('body');
  globalThis.document = { body, createElement: (tag) => new Node(tag) };
  globalThis.window = {
    angular: {
      element: () => ({
        injector: () => ({
          get: () => ({
            get: async (url, { params }) => {
              requested.push(params.start);
              return { data: { content, last: true } };
            },
          }),
        }),
      }),
    },
  };
  globalThis.location = { hash: '#/app/ui-ng-x' };
  const realSetInterval = globalThis.setInterval;
  globalThis.setInterval = () => 0;
  const overlayPath = path.resolve(__dirname, '../sheet/overlay.js');
  delete require.cache[overlayPath];
  require(overlayPath);
  globalThis.setInterval = realSetInterval;

  const root = body.children[0].shadowRoot;
  const byText = (text) => root.find((node) => node.textContent === text);
  const ui = {
    requested,
    toggle: byText('控場表'),
    previous: byText('‹'),
    next: byText('›'),
    reload: byText('重新整理'),
    copy: byText('複製全部'),
    input: root.find((node) => node.tag === 'input'),
  };
  ui.toggle.click();
  await tick();
  requested.length = 0;
  return ui;
}

test('日期框空值時，前一天、後一天、重新整理都用目前顯示的日期', async () => {
  const ui = await mountOverlay();
  const shown = today();

  ui.input.value = '';
  ui.previous.click();
  await tick();
  assert.deepEqual(ui.requested, [shiftDate(shown, -1)]);

  ui.input.value = '';
  ui.next.click();
  await tick();
  assert.equal(ui.requested.at(-1), shown);

  ui.input.value = '';
  ui.reload.click();
  await tick();
  assert.equal(ui.requested.at(-1), shown);
  assert.equal(ui.requested.length, 3);
});

test('年份打到一半（0002-12-20）不發請求也不改輸入框', async () => {
  const ui = await mountOverlay();

  ui.input.value = '0002-12-20';
  ui.input.dispatch('change');
  await tick();

  assert.deepEqual(ui.requested, []);
  assert.equal(ui.input.value, '0002-12-20');
});

test('有效日期只發一次請求', async () => {
  const ui = await mountOverlay();

  ui.input.value = '2027-11-05';
  ui.input.dispatch('change');
  await tick();

  assert.deepEqual(ui.requested, ['2027-11-05']);
  assert.equal(ui.input.value, '2027-11-05');
});

function stubClipboard(writeText) {
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText } }, configurable: true });
}

test('複製全部會把畫面上的每一筆放進剪貼簿', async () => {
  const copied = [];
  stubClipboard(async (text) => { copied.push(text); });
  const ui = await mountOverlay(FIXTURES);

  assert.equal(ui.copy.disabled, false);
  ui.copy.click();
  await tick();

  assert.deepEqual(copied, [toClipboardText(toRows(FIXTURES))]);
  assert.equal(ui.copy.textContent, '已複製');
});

test('剪貼簿寫不進去時顯示複製失敗', async (t) => {
  t.mock.method(console, 'error', () => {});
  stubClipboard(async () => { throw new Error('denied'); });
  const ui = await mountOverlay(FIXTURES);

  ui.copy.click();
  await tick();

  assert.equal(ui.copy.textContent, '複製失敗');
});

test('沒有預約或還在載入時不能複製', async () => {
  const empty = await mountOverlay([]);
  assert.equal(empty.copy.disabled, true);

  const ui = await mountOverlay(FIXTURES);
  ui.next.click();
  assert.equal(ui.copy.disabled, true);
  await tick();
  assert.equal(ui.copy.disabled, false);
});

test('複製後換日，新的一天不顯示已複製', async () => {
  stubClipboard(async () => {});
  const ui = await mountOverlay(FIXTURES);

  ui.copy.click();
  await tick();
  assert.equal(ui.copy.textContent, '已複製');

  ui.next.click();
  await tick();
  assert.equal(ui.copy.textContent, '複製全部');
});
