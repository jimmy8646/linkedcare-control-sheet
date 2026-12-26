(() => {
  const appointment = (customerName, [hour, minute], code, extra = {}) => ({
    customerName,
    patientNumber: '26000001',
    customer: { birthday: { year: 1990, month: 3, day: 5 } },
    start: { year: 2026, month: 12, day: 19, hour, minute },
    end: { year: 2026, month: 12, day: 19, hour: hour + 1, minute },
    status: { codes: [{ codeValue: code }] },
    consultant: '諮詢師-王小明',
    note: '測試療程',
    target: null,
    ...extra,
  });

  globalThis.FIXTURES = [
    appointment('測試甲', [14, 0], 'completed', { target: { name: '冷凍Elite' } }),
    appointment('測試乙', [9, 5], 'completed', { consultant: '諮詢陳小華', customer: { birthday: { year: 1985, month: 10, day: 15 } } }),
    appointment('測試丙', [16, 30], 'cancelled'),
    appointment('測試丁', [11, 0], 'cancelled'),
    appointment('測試戊', [15, 0], 'arrived', { customer: { birthday: null } }),
    appointment('測試己', [17, 0], 'scheduled', { note: '第一行\n<b>第二行</b>' }),
    appointment('測試庚', [18, 0], 'confirmed', { patientNumber: null, consultant: null, note: null }),
  ];
})();
