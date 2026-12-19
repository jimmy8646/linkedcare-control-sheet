const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '../extension/background.js'), 'utf8');
const RAW = 'https://raw.githubusercontent.com/jimmy8646/linkedcare-control-sheet';

function setup({ cached, respond, userScripts = true, execute }) {
  const state = { requests: [], executed: [], badges: [], titles: [], stored: cached };
  let listener;
  const chrome = {
    storage: { local: {
      get: async () => ({ bundle: state.stored }),
      set: async ({ bundle }) => { state.stored = bundle; },
    } },
    action: { setBadgeText: ({ text }) => state.badges.push(text), setTitle: ({ title }) => state.titles.push(title) },
    runtime: { getManifest: () => ({ name: '預約中心控場表' }), onMessage: { addListener: (callback) => { listener = callback; } } },
  };
  if (userScripts) chrome.userScripts = { execute: execute || (async (injection) => state.executed.push(injection)) };
  const fetch = async (url) => {
    state.requests.push(url);
    const body = respond(url);
    return { ok: body !== null, status: body === null ? 404 : 200, text: async () => body };
  };
  vm.runInNewContext(SOURCE, { chrome, fetch, AbortSignal, console: { warn() {}, error() {} } });
  state.open = () => new Promise((resolve) => {
    listener('run-control-sheet', { tab: { id: 7 }, documentId: 'doc' }, resolve);
  });
  state.codes = () => state.executed.map(({ js }) => Array.from(js, ({ code }) => code));
  return state;
}

const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);
const OTHER = 'c'.repeat(40);
const github = (sha) => (url) => (url.includes('/info/refs?')
  ? `001e# service=git-upload-pack\n00000167${OTHER} HEAD\0multi_ack\n0045${OTHER} refs/heads/main-old\n0040${sha} refs/heads/main\n0000`
  : `${sha}:${url.split('/').pop()}`);

test('有新版就抓 main 同一個 commit 的兩個檔案，依序執行並存起來', async () => {
  const state = setup({ cached: { sha: OLD, sources: ['a', 'b'] }, respond: github(NEW) });
  await state.open();
  assert.deepEqual(state.requests.slice(1), [`${RAW}/${NEW}/sheet/rows.js`, `${RAW}/${NEW}/sheet/overlay.js`]);
  assert.deepEqual(state.codes(), [[`${NEW}:rows.js`, `${NEW}:overlay.js`]]);
  assert.equal(state.stored.sha, NEW);
  assert.equal(state.executed[0].world, 'MAIN');
  assert.deepEqual(Array.from(state.executed[0].target.documentIds), ['doc']);
});

test('版本沒變就不重抓檔案', async () => {
  const state = setup({ cached: { sha: OLD, sources: ['a', 'b'] }, respond: github(OLD) });
  await state.open();
  assert.equal(state.requests.length, 1);
  assert.deepEqual(state.codes(), [['a', 'b']]);
});

test('GitHub 連不上，或新版缺檔案，就用上次的版本', async () => {
  const offline = () => { throw new Error('offline'); };
  const missingFile = (url) => (url.endsWith('overlay.js') ? null : github(NEW)(url));
  for (const respond of [offline, missingFile]) {
    const state = setup({ cached: { sha: OLD, sources: ['a', 'b'] }, respond });
    await state.open();
    assert.deepEqual(state.codes(), [['a', 'b']]);
    assert.equal(state.stored.sha, OLD);
  }
});

test('第一次就抓不到，或沒開「允許使用者指令碼」，圖示會出現驚嘆號', async () => {
  const offline = setup({ respond: () => { throw new Error('offline'); } });
  await offline.open();
  const blocked = setup({ respond: github(NEW), userScripts: false });
  await blocked.open();
  assert.deepEqual([offline.badges, offline.executed, blocked.badges, blocked.requests], [['!'], [], ['!'], []]);
});

test('前一個文件已經不在而失敗後，下一個文件執行成功，驚嘆號和標題會清掉', async () => {
  let attempts = 0;
  const execute = async () => { if (attempts++ === 0) throw new Error('document gone'); };
  const state = setup({ cached: { sha: OLD, sources: ['a', 'b'] }, respond: github(OLD), execute });
  await state.open();
  assert.deepEqual(state.badges, ['!']);
  await state.open();
  assert.deepEqual([state.badges.at(-1), state.titles.at(-1)], ['', '預約中心控場表']);
});
