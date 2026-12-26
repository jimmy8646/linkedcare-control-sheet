const test = require('node:test');
const assert = require('node:assert/strict');
require('../sheet/rows.js');
require('./fixtures.js');

const { COLUMNS, toRows, toClipboardText, shiftDate, fetchAppointments } = globalThis.ControlSheet;
const rows = toRows(FIXTURES);
const find = (name) => rows.find((row) => row.name === name);

test('欄位順序照控場表', () => {
  assert.deepEqual(COLUMNS.map((column) => column.label), [
    '姓名', '病歷號', '生日', '預約時間', '諮詢師', '療程 / 備註', '床位',
  ]);
});

test('照預約時間排，取消的放最下面', () => {
  assert.deepEqual(rows.map((row) => row.name), ['測試乙', '測試甲', '測試戊', '測試己', '測試庚', '測試丁', '測試丙']);
});

test('時間和生日的寫法', () => {
  assert.equal(find('測試乙').time, '09:05-10:05');
  assert.equal(find('測試乙').birthday, '1985/10/15');
  assert.equal(find('測試甲').birthday, '1990/3/5');
});

test('床位是預約中心表頭的名稱', () => {
  assert.equal(find('測試甲').room, '冷凍Elite');
});

test('諮詢師只留名字', () => {
  const consultant = (value) => toRows([{ ...FIXTURES[0], consultant: value }])[0].consultant;
  assert.equal(consultant('諮詢師-王小明'), '王小明');
  assert.equal(consultant('諮詢陳小華'), '陳小華');
  assert.equal(consultant('諮詢師王小明'), '王小明');
  assert.equal(consultant('王小明'), '王小明');
});

test('病歷號照預約資料顯示', () => {
  assert.equal(find('測試甲').patientNumber, '26000001');
});

test('沒值的欄位留空', () => {
  const { patientNumber, consultant, note, room } = find('測試庚');
  assert.deepEqual([patientNumber, consultant, note, room], ['', '', '', '']);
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

test('複製的內容第一列是欄位名稱，接著一筆一列、照畫面的欄位順序，有換行或引號的欄位包成一格', () => {
  assert.equal(
    toClipboardText([find('測試甲'), find('測試庚')]),
    '姓名\t病歷號\t生日\t預約時間\t諮詢師\t療程 / 備註\t床位\n'
      + '測試甲\t26000001\t1990/3/5\t14:00-15:00\t王小明\t測試療程\t冷凍Elite\n'
      + '測試庚\t\t1990/3/5\t18:00-19:00\t\t\t',
  );
  const copiedNote = (note) => toClipboardText([{ ...find('測試甲'), note }]).split('\t王小明\t')[1].split('\t冷凍Elite')[0];
  assert.equal(copiedNote('第一行\n第二行'), '"第一行\n第二行"');
  assert.equal(copiedNote('A\tB'), '"A\tB"');
  assert.equal(copiedNote('說"可以"'), '"說""可以"""');
});

test('會被 Google Sheet 改掉的值，複製時前面加單引號', () => {
  const copied = (values) => toClipboardText([{ ...find('測試甲'), ...values }]).split('\n')[1].split('\t');
  assert.equal(copied({ note: '+皮秒' })[5], "'+皮秒");
  assert.equal(copied({ note: '=1+1' })[5], "'=1+1");
  assert.equal(copied({ patientNumber: '00123450' })[1], "'00123450");
  assert.equal(copied({ time: '09:05-10:05' })[3], '09:05-10:05');
});

test('換日會跨月跨年', () => {
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDate('2026-03-01', -1), '2026-02-28');
});
