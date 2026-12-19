(() => {
  const at = (hour, minute) => Date.UTC(2026, 11, 19, hour - 8, minute);
  const STATUS_TEXT = { confirmed: '已確認', completed: '完成', cancelled: '已取消', scheduled: '待確認', arrived: '到店' };

  const appointment = (customerName, [hour, minute], code, extra = {}) => ({
    customerName,
    patientNumber: '26000001',
    customer: { birthday: { year: 1990, month: 3, day: 5 } },
    start: { year: 2026, month: 12, day: 19, hour, minute },
    end: { year: 2026, month: 12, day: 19, hour: hour + 1, minute },
    completionTimestamp: null,
    status: { codes: [{ codeValue: code }] },
    statusText: STATUS_TEXT[code],
    consultant: '測試諮詢師',
    note: '測試療程',
    target: null,
    beautician: null,
    ...extra,
  });

  globalThis.FIXTURES = [
    appointment('測試甲', [14, 0], 'completed', { completionTimestamp: at(13, 45), target: { name: '冷凍Elite' }, beautician: '測試美容師' }),
    appointment('測試乙', [9, 5], 'completed', { completionTimestamp: at(9, 8), customer: { birthday: { year: 1985, month: 10, day: 15 } } }),
    appointment('測試丙', [16, 30], 'cancelled'),
    appointment('測試丁', [11, 0], 'cancelled'),
    appointment('測試戊', [15, 0], 'arrived', { completionTimestamp: at(0, 3), customer: { birthday: null } }),
    appointment('測試己', [17, 0], 'scheduled', { note: '第一行\n<b>第二行</b>' }),
    appointment('測試庚', [18, 0], 'confirmed', { patientNumber: null, consultant: null, note: null }),
  ];
})();
