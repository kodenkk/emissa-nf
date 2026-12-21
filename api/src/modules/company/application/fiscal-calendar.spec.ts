import { calendar, codes, forecasts } from './fiscal-calendar';
afterEach(() => jest.restoreAllMocks());
it('adjusts month end and payroll dates in opposite directions including February Carnival', () => {
  expect(forecasts('2026-02').find((d) => d.kind === 'inss')?.date).toBe(
    '2026-02-18',
  );
  expect(forecasts('2026-12').map((d) => d.date)).toEqual([
    '2026-12-15',
    '2026-12-18',
    '2026-12-30',
  ]);
  expect(forecasts('2027-05').some((d) => d.kind === 'dirpf')).toBe(false);
});
it('matches official labels and rejects unrelated DARFs', () => {
  expect([
    ...codes(
      '<tr><td>0190</td><td>Carnê Leão</td></tr><tr>1007 Contribuinte individual</tr><tr>0211 Imposto no ajuste anual</tr><tr>DIRPF - Declaração de Ajuste Anual</tr>',
    ),
  ]).toEqual(['carne', 'inss', 'quota', 'dirpf']);
  expect(
    codes('0190 texto sem descrição</tr>1082 DCTFWeb Geral Mensal').size,
  ).toBe(0);
});
it('uses published dates instead of projections and coalesces requests', async () => {
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(
      async (url) =>
        new Response(
          (typeof url === 'string' ? url : '').endsWith('/2026')
            ? '<a href="/agenda-tributaria/2026/Novembro">'
            : (typeof url === 'string' ? url : '').endsWith('Novembro')
              ? '<a href="/dia-27-11-2026">'
              : '<tr>0190 Carnê Leão</tr>',
          { headers: { 'content-type': 'text/html' } },
        ),
    );
  const [first, second] = await Promise.all([
    calendar('2026-11'),
    calendar('2026-11'),
  ]);
  expect(first).toBe(second);
  expect(first.items.find((i) => i.kind === 'carne')).toMatchObject({
    date: '2026-11-27',
    official: true,
  });
  expect(fetcher).toHaveBeenCalledTimes(3);
});
it('keeps a forecast offline and rejects invalid date inputs', async () => {
  jest.spyOn(globalThis, 'fetch').mockRejectedValue(Error('offline'));
  const result = await calendar('2026-09');
  expect(result).toMatchObject({ partial: true, checkedAt: null });
  expect(result.items.every((i) => !i.official)).toBe(true);
  expect(() => calendar('2026-13')).toThrow();
});
