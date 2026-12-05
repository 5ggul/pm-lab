import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateInspectionWindow, createInspectionCalendar} from '../assets/car-inspection.js';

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
