import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateInspectionWindow, createInspectionCalendar, getInspectionTiming} from '../assets/car-inspection.js';

test('subtracts 90 days and adds 31 days across calendar boundaries', () => {
  const inputs = [
    ['2026-12-05', '2026-09-06', '2027-01-05'],
    ['2024-02-29', '2023-12-01', '2024-03-31'],
    ['2025-03-01', '2024-12-01', '2025-04-01'],
    ['2026-03-08', '2025-12-08', '2026-04-08'],
    ['1900-01-01', '1899-10-03', '1900-02-01'],
    ['9998-12-31', '9998-10-02', '9999-01-31']
  ];
  for (const [expiry, start, end] of inputs) {
    assert.deepEqual(calculateInspectionWindow(expiry), {start, end});
  }
});

test('rejects impossible and out-of-range dates without Date overflow normalization', () => {
  for (const invalid of [null, undefined, 20261205, '', '2026-12-5', ' 2026-12-05', '2026-12-05\n', '2026-12-05T00:00:00Z', '2025-02-29', '1900-02-29', '2026-04-31', '2026-01-00', '2026-13-01', '1899-12-31', '9999-01-01', '10000-01-01']) {
    assert.equal(calculateInspectionWindow(invalid), null, String(invalid));
    assert.equal(createInspectionCalendar(invalid), null, String(invalid));
  }
  assert.equal(calculateInspectionWindow('2000-02-29').end, '2000-03-31');
});

test('reports the opening, remaining days and deadline against the Korean civil date', () => {
  const expiry = '2026-03-01'; // Window opens 2025-12-01 and ends 2026-04-01.
  for (const [instant, expected] of [
    ['2025-11-30T14:59:59.999Z', '검사 기간이 시작되기까지 1일 남았습니다.'],
    ['2025-11-30T15:00:00.000Z', '검사 기간입니다. 마감일까지 121일 남았습니다.'],
    ['2026-03-31T14:59:59.999Z', '검사 기간입니다. 마감일까지 1일 남았습니다.'],
    ['2026-03-31T15:00:00.000Z', '오늘이 검사받을 수 있는 마지막 날입니다.'],
    ['2026-04-01T14:59:59.999Z', '오늘이 검사받을 수 있는 마지막 날입니다.']
  ]) {
    const result = getInspectionTiming(expiry, new Date(instant));
    assert.equal(result.timing, expected);
    assert.equal(result.penaltyNote, '');
  }
});

test('overdue guidance uses days after the end of the window and is conditional on not inspecting', () => {
  const expiry = '2026-03-01';
  const end = Date.parse('2026-04-01T00:00:00+09:00');
  for (const [days, amount] of [[1,/4만 원입니다/], [30,/4만 원입니다/],
    [31,/2만 원이 더해지는 구간/], [114,/2만 원이 더해지는 구간/], [115,/60만 원 구간/]]) {
    const result = getInspectionTiming(expiry, new Date(end + days * 86_400_000));
    assert.equal(result.timing, `일반 검사 마감일이 ${days}일 지났습니다.`);
    assert.match(result.penaltyNote, /^아직 검사받지 않았다면/);
    assert.match(result.penaltyNote, amount);
  }
});

test('historical deadlines do not receive a current penalty or a backdated opening date', () => {
  const instant = new Date('2026-03-01T00:00:00Z');
  for (const expiry of ['2022-04-14', '2024-12-31', '2026-02-30', '']) {
    assert.equal(getInspectionTiming(expiry, instant), null);
  }
  assert.equal(getInspectionTiming('2025-01-01', instant).start, null);
  assert.equal(getInspectionTiming('2025-01-01', instant).end, '2025-02-01');
  assert.equal(getInspectionTiming('2025-04-01', instant).start, '2025-01-01');
});

test('creates one all-day calendar event at the deadline and a one-week reminder', () => {
  const content = createInspectionCalendar('2026-12-05', new Date('2026-11-05T01:23:45.678Z'));
  const lines = content.split('\r\n');
  assert.equal(lines.at(-1), '');
  assert.deepEqual(lines.filter(line => line.startsWith('DT')), [
    'DTSTAMP:20261105T012345Z',
    'DTSTART;VALUE=DATE:20270105',
    'DTEND;VALUE=DATE:20270106'
  ]);
  assert.deepEqual(lines.slice(lines.indexOf('BEGIN:VALARM'), lines.indexOf('END:VALARM') + 1), [
    'BEGIN:VALARM',
    'TRIGGER:-P7D',
    'ACTION:DISPLAY',
    'DESCRIPTION:자동차 검사 마감 7일 전',
    'END:VALARM'
  ]);
  assert(lines.every(line => Buffer.byteLength(line, 'utf8') <= 75), 'calendar lines, including Korean text, do not require folding');
});

test('keeps the calendar UID stable per deadline and the exclusive end correct at month boundaries', () => {
  const calendar = (expiry, stamp) => createInspectionCalendar(expiry, new Date(stamp));
  const uid = content => content.match(/^UID:(.+)\r$/m)[1];
  const first = calendar('2024-02-29', '2023-12-01T00:00:00Z');
  const second = calendar('2024-02-29', '2024-01-12T09:00:00Z');
  assert.equal(uid(first), uid(second));
  assert.notEqual(uid(first), uid(calendar('2024-03-01', '2024-01-12T09:00:00Z')));
  assert.match(first, /DTSTART;VALUE=DATE:20240331\r\nDTEND;VALUE=DATE:20240401/);
});
