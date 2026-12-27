import assert from 'node:assert/strict';
import test from 'node:test';
import {renderCarTaxCapacityExamples, renderCarTaxRefundGuide} from './car-tax-payment-content.mjs';

test('each new-car example links to the matching calculator inputs and shows both parts of its annual total', () => {
  const html = renderCarTaxCapacityExamples(2026);
  const rows = Array.from(html.matchAll(/<tr>\s*<th scope="row">([\s\S]*?)<\/tr>/g), match => match[1]);
  const expected = [
    [998, 103792, 79840, 23952],
    [1598, 290836, 223720, 67116],
    [1999, 519740, 399800, 119940],
    [2497, 649220, 499400, 149820],
    [2999, 779740, 599800, 179940],
    [3470, 902200, 694000, 208200],
  ];
  assert.equal(rows.length, expected.length);
  rows.forEach((row, index) => {
    const [cc, total, auto, education] = expected[index];
    const href = row.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
    const url = new URL(href, 'https://peekmycar.com/tools/car-tax/');
    assert.equal(url.pathname, '/tools/car-tax/');
    assert.equal(url.hash, '#simpleCostForm');
    assert.deepEqual(Object.fromEntries(url.searchParams), {taxFuel: 'engine', cc: String(cc), registration: '2026-01'});
    const cells = Array.from(row.matchAll(/<td>(?:<strong>)?([\d,]+)원/g), match => Number(match[1].replaceAll(',', '')));
    assert.deepEqual(cells, [total, auto, education]);
    assert.equal(auto + education, total);
  });
});

test('the statutory year used in the caption and input links follows the catalog', () => {
  const html = renderCarTaxCapacityExamples(2027);
  assert.match(html, /<caption>2027년 비영업용 승용차/);
  assert.equal((html.match(/registration=2027-01/g) || []).length, 6);
  assert.doesNotMatch(html, /2026/);
});

test('the refund guide distinguishes the tax cutoff for a sale and a deregistration', () => {
  const html = renderCarTaxRefundGuide();
  const cases = Array.from(html.matchAll(/<details>([\s\S]*?)<\/details>/g), match => match[1]);
  assert.equal(cases.length, 3);
  assert.match(cases[0], /7월 9일까지/);
  assert.match(cases[0], /납부승계/);
  assert.match(cases[1], /7월 10일까지/);
  assert.match(cases[1], /7월 11일부터/);
  assert.match(cases[2], /납부내역/);
  assert.match(html, /href="https:\/\/www\.wetax\.go\.kr\/"/);
  assert.match(html, /href="https:\/\/news\.seoul\.go\.kr\/gov\/archives\/200212"/);
});
