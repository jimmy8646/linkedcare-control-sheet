(() => {
  const COLUMNS = [
    { key: 'name', label: '姓名', width: 130 },
    { key: 'patientNumber', label: '病歷號', width: 92 },
    { key: 'birthday', label: '生日', width: 104 },
    { key: 'time', label: '預約時間', width: 108 },
    { key: 'arrival', label: '報到時間', width: 84 },
    { key: 'status', label: '出席狀況', width: 92 },
    { key: 'consultant', label: '諮詢師', width: 120 },
    { key: 'note', label: '療程 / 備註' },
    { key: 'room', label: '床位', width: 112 },
    { key: 'beautician', label: '服務美容', width: 120 },
  ];

  const pad = (n) => String(n).padStart(2, '0');

  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Taipei',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const hourMinute = ({ hour, minute }) => `${pad(hour)}:${pad(minute)}`;

  function toRow(appointment) {
    // 最外層的 birthday 時間戳記換算後有些會差一天，customer.birthday 的月、日才準
    const birthday = appointment.customer?.birthday;
    // 名字像「完成時間」，實際上是預約列表的「到院時間」
    const arrivedAt = appointment.completionTimestamp;

    return {
      name: appointment.customerName || '',
      patientNumber: appointment.patientNumber || '',
      birthday: birthday ? `${birthday.year}/${birthday.month}/${birthday.day}` : '',
      time: `${hourMinute(appointment.start)}-${hourMinute(appointment.end)}`,
      arrival: arrivedAt ? clock.format(arrivedAt) : '',
      status: appointment.statusText || '',
      consultant: appointment.consultant || '',
      note: appointment.note || '',
      // 診所把床位建成「醫生」來排，appointment.room 幾乎都是空的
      room: appointment.target?.name || '',
      beautician: appointment.beautician || '',
      state: appointment.status?.codes?.[0]?.codeValue || '',
    };
  }

  function toRows(appointments) {
    const cancelledLast = (row) => (row.state === 'cancelled' ? 1 : 0);
    return appointments
      .map(toRow)
      .sort((a, b) => cancelledLast(a) - cancelledLast(b) || a.time.localeCompare(b.time));
  }

  function toClipboardText(rows) {
    const quote = (value) => (/[\t\n\r"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
    // Google Sheet 會把 = 或 + 開頭的當公式、把 0 開頭的病歷號去掉 0，前面加 ' 才會照原樣當文字
    const asText = (value) => (/^[=+]|^0\d+$/.test(value) ? `'${value}` : value);
    const header = COLUMNS.map(({ label }) => label);
    const lines = rows.map((row) => COLUMNS.map(({ key }) => quote(asText(row[key]))));
    return [header, ...lines].map((cells) => cells.join('\t')).join('\n');
  }

  function shiftDate(date, days) {
    const shifted = new Date(`${date}T00:00:00Z`);
    shifted.setUTCDate(shifted.getUTCDate() + days);
    return shifted.toISOString().slice(0, 10);
  }

  async function fetchAppointments(get, date) {
    const appointments = [];
    for (let page = 0; ; page += 1) {
      const { data } = await get('/api/v1/appointment', {
        params: { start: date, end: date, cancelled: true, page, size: 100 },
      });
      appointments.push(...data.content);
      if (data.last) return appointments;
    }
  }

  globalThis.ControlSheet = { COLUMNS, toRows, toClipboardText, shiftDate, fetchAppointments };
})();
