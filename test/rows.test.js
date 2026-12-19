const test = require('node:test');
const assert = require('node:assert/strict');
require('../sheet/rows.js');
require('./fixtures.js');

const { COLUMNS, toRows, shiftDate, fetchAppointments } = globalThis.ControlSheet;
const rows = toRows(FIXTURES);
const find = (name) => rows.find((row) => row.name === name);

test('欄位順序照控場表', () => {
  assert.deepEqual(COLUMNS.map((column) => column.label), [
    '姓名', '病歷號', '生日', '預約時間', '報到時間', '出席狀況', '諮詢師',
    '療程 / 備註', '床位', '服務美容',
  ]);
});

test('照預約時間排，取消的放最下面', () => {
  assert.deepEqual(rows.map((row) => row.name), ['測試乙', '測試甲', '測試戊', '測試己', '測試庚', '測試丁', '測試丙']);
});

test('時間和生日的寫法', () => {
  assert.equal(find('測試乙').time, '09:05-10:05');
  assert.equal(find('測試乙').arrival, '09:08');
  assert.equal(find('測試乙').birthday, '1985/10/15');
  assert.equal(find('測試甲').birthday, '1990/3/5');
  assert.equal(find('測試戊').arrival, '00:03');
});

test('床位是預約中心表頭的名稱', () => {
  assert.equal(find('測試甲').room, '冷凍Elite');
});

test('病歷號照預約資料顯示', () => {
  assert.equal(find('測試甲').patientNumber, '26000001');
});

test('沒值的欄位留空', () => {
  const { patientNumber, consultant, note, arrival, room } = find('測試庚');
  assert.deepEqual([patientNumber, consultant, note, arrival, room], ['', '', '', '', '']);
  assert.equal(find('測試戊').birthday, '');
});

test('超過一頁會全部抓完，而且只查當天、含取消', async () => {
  const calls = [];
  const get = async (url, { params }) => {
    calls.push([url, params]);
    return { data: { content: [params.page], last: params.page === 2 } };
  };
  assert.deepEqual(await fetchAppointments(get, '2026-12-19'), [0, 1, 2]);
  assert.deepEqual(calls[0], ['/api/v1/appointment', { start: '2026-12-19', end: '2026-12-19', cancelled: true, page: 0, size: 100 }]);
});

test('換日會跨月跨年', () => {
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDate('2026-03-01', -1), '2026-02-28');
});
