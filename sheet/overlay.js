(() => {
  const { COLUMNS, toRows, toClipboardText, shiftDate, fetchAppointments } = globalThis.ControlSheet;
  const APPOINTMENT_HASH = '#/app/ui-ng-x';

  const STYLE = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: "PingFang TC", "Microsoft JhengHei", sans-serif; }
    [hidden] { display: none !important; }
    button, input { height: 32px; padding: 0 12px; border: 1px solid #d9d9d9; border-radius: 4px; background: #fff; color: #333; font-size: 14px; }
    button { cursor: pointer; }
    button:hover { border-color: #9c74cf; color: #7a4fb5; }
    button:disabled { border-color: #d9d9d9; color: #bbb; cursor: default; }
    .copy { width: 88px; }
    .toggle { position: fixed; top: 14px; right: 400px; z-index: 2147483647; border-color: #9c74cf; color: #7a4fb5; font-weight: 600; }
    .panel { position: fixed; inset: 60px 0 0 84px; z-index: 2147483646; display: flex; flex-direction: column; background: #fff; }
    .bar { display: flex; align-items: center; gap: 8px; padding: 14px 20px; }
    .summary { margin-left: 8px; color: #666; font-size: 14px; }
    .message { padding: 24px 20px; color: #666; font-size: 14px; }
    .scroll { flex: 1; overflow: auto; padding: 0 20px 20px; }
    table { width: 100%; min-width: 1100px; max-width: 1400px; border-collapse: separate; border-spacing: 0; table-layout: fixed; color: #222; font-size: 14px; line-height: 20px; font-variant-numeric: tabular-nums; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #ececf0; text-align: left; vertical-align: top; white-space: pre-line; overflow-wrap: anywhere; }
    th { position: sticky; top: 0; background: #f6f5f9; color: #555; font-size: 13px; font-weight: 600; }
    td[data-key="name"] { font-weight: 600; }
    tbody tr:hover td { background: #faf8fd; }
    tr[data-state="arrived"] td { background: #f5effc; }
    tr[data-state="completed"] td { color: #777; }
    tr[data-state="cancelled"] td { color: #aaa; }
    tr[data-state="cancelled"] td[data-key="name"] { text-decoration: line-through; }
    .status { display: inline-block; padding: 0 8px; border-radius: 4px; background: #eee; color: #666; font-size: 13px; }
    tr[data-state="scheduled"] .status { background: #fff1d6; color: #8a5800; }
    tr[data-state="confirmed"] .status { background: #dcf5e6; color: #17693a; }
    tr[data-state="arrived"] .status { background: #9c74cf; color: #fff; }
    tr[data-state="completed"] .status { background: #e1f0fd; color: #1b6299; }
    tr[data-state="missed"] .status { background: #fde4e4; color: #a32a2a; }
  `;

  const element = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });

  // 直接用 fetch 會拿到 0 筆，頁面的 $http 才會帶上目前門店
  const get = (url, config) =>
    window.angular.element(document.body).injector().get('$http').get(url, config);

  const host = element('div', { id: 'control-sheet' });
  const root = host.attachShadow({ mode: 'open' });

  const toggle = element('button', { className: 'toggle', textContent: '控場表', hidden: true });
  const previous = element('button', { textContent: '‹', title: '前一天' });
  const dateInput = element('input', { type: 'date', min: '2020-01-01', max: '2099-12-31' });
  const next = element('button', { textContent: '›', title: '後一天' });
  const todayButton = element('button', { textContent: '今日' });
  const reload = element('button', { textContent: '重新整理' });
  const copy = element('button', { className: 'copy', textContent: '複製全部', disabled: true });
  const summary = element('span', { className: 'summary' });
  const message = element('div', { className: 'message', hidden: true });
  const body = element('tbody');
  const header = element('tr', {}, COLUMNS.map(({ label }) => element('th', { textContent: label })));
  const columns = element('colgroup', {}, COLUMNS.map(({ width }) => {
    const column = element('col');
    if (width) column.style.width = `${width}px`;
    return column;
  }));
  const scroll = element('div', { className: 'scroll' }, [
    element('table', {}, [columns, element('thead', {}, [header]), body]),
  ]);
  const panel = element('div', { className: 'panel', hidden: true }, [
    element('div', { className: 'bar' }, [previous, dateInput, next, todayButton, reload, copy, summary]),
    message,
    scroll,
  ]);
  root.append(element('style', { textContent: STYLE }), toggle, panel);
  document.body.append(host);

  let latestRequest = 0;
  let currentDate = today();
  let shownRows = [];

  function showMessage(text) {
    message.textContent = text;
    message.hidden = !text;
    scroll.hidden = Boolean(text);
  }

  function cell(row, key) {
    const node = element('td');
    node.dataset.key = key;
    node.append(key === 'status' ? element('span', { className: 'status', textContent: row.status }) : row[key]);
    return node;
  }

  function setRows(rows) {
    shownRows = rows;
    copy.disabled = !rows.length;
    copy.textContent = '複製全部';
  }

  function render(rows) {
    setRows(rows);
    body.replaceChildren(...rows.map((row) => {
      const line = element('tr', {}, COLUMNS.map(({ key }) => cell(row, key)));
      line.dataset.state = row.state;
      return line;
    }));
    const count = (state) => rows.filter((row) => row.state === state).length;
    summary.textContent = `共 ${rows.length} 筆，完成 ${count('completed')}，取消 ${count('cancelled')}`;
    showMessage(rows.length ? '' : '這天沒有預約');
  }

  async function load(date) {
    latestRequest += 1;
    const request = latestRequest;
    currentDate = date;
    if (dateInput.value !== date) dateInput.value = date;
    summary.textContent = '';
    setRows([]);
    showMessage('載入中…');
    try {
      const rows = toRows(await fetchAppointments(get, date));
      if (request === latestRequest) render(rows);
    } catch (error) {
      console.error('[控場表]', error);
      if (request === latestRequest) showMessage('讀不到預約資料，請確認還在登入狀態，再按「重新整理」。');
    }
  }

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(toClipboardText(shownRows));
      copy.textContent = '已複製';
    } catch (error) {
      console.error('[控場表]', error);
      copy.textContent = '複製失敗';
    }
    setTimeout(() => { copy.textContent = '複製全部'; }, 2000);
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.textContent = open ? '回預約中心' : '控場表';
    if (open) load(currentDate);
  }

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  previous.addEventListener('click', () => load(shiftDate(currentDate, -1)));
  next.addEventListener('click', () => load(shiftDate(currentDate, 1)));
  todayButton.addEventListener('click', () => load(today()));
  reload.addEventListener('click', () => load(currentDate));
  copy.addEventListener('click', copyAll);
  // 年份是逐位輸入，打到一半的值會觸發 change；不合法時不能載入，也不能改寫輸入框，否則會打斷輸入
  dateInput.addEventListener('change', () => {
    if (dateInput.value && dateInput.checkValidity()) load(dateInput.value);
  });

  function syncWithPage() {
    const onAppointmentPage = location.hash.split('?')[0] === APPOINTMENT_HASH;
    toggle.hidden = !onAppointmentPage;
    if (!onAppointmentPage && !panel.hidden) setOpen(false);
  }

  syncWithPage();
  // AngularJS 用 pushState 換頁，不會觸發 hashchange
  setInterval(syncWithPage, 300);
})();
