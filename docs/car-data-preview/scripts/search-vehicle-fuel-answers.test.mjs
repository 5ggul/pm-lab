import assert from 'node:assert/strict';
import test from 'node:test';
import {applySearchVehicleFuelAnswer} from './search-vehicle-fuel-answers.mjs';

const hero = '<main><section class="dossier-shell dossier-hero">차량 상세</section></main>';
const reviewedHero = '<main><section class="pm-hero">차량 상세</section></main>';
const sorentoSection = '<main><section class="db-section" id="hybrid-efficiency"><p>대표 사양</p><p><a href="#variantButtons">전체 사양</a></p></section></main>';

function rayRow(wheel, efficiency, unit = 'km/L') {
  return {
    family_id: 'kia-ray', generation_label: 'TAM PE2', powertrain: 'gasoline',
    raw_model: `레이(TAM PE2) 1.0MPI 4AT 5인 ${wheel}인치 빌트인캠 없음 (26MY)`,
    efficiency_unit: unit, combined_efficiency: efficiency,
  };
}

function reviewedRow(id, fuel, label, efficiency) {
  return {id, fuel, label, combined: [efficiency, efficiency]};
}

const data = {
  kea: {rows: [
    rayRow(14, 12.9),
    rayRow(15, 12.6),
    {
      family_id: 'kia-seltos', generation_label: 'SP3', powertrain: 'gasoline',
      raw_model: '셀토스(SP3) 1.6T-GDI 2WD 8AT 16인치 빌트인캠 Off',
      efficiency_unit: 'km/L', combined_efficiency: 12.5,
    },
    {
      family_id: 'kia-seltos', generation_label: 'SP3', powertrain: 'hybrid',
      raw_model: '셀토스(SP3) HEV 1.6GDI 2WD 6DCT 16인치 빌트인캠 Off',
      efficiency_unit: 'km/L', combined_efficiency: 19.5,
    },
  ]},
  sorento: {variants: [['5', 15.7], ['6/7', 14.8]].map(([seats, efficiency]) => ({
    model_year: 2026, powertrain: '1.6 하이브리드', fuel_type: 'hybrid',
    drive: '2WD', wheel_inch: 17, seats, builtin_cam: false, fuel_economy_combined: efficiency,
  }))},
  reviewed: {models: [
    {id: 'carnival-ka4', model_year: 2027, variants: [
      reviewedRow('carnival-ka4-3', 'gasoline', '3.5 가솔린 9인승 18인치 타이어', 9),
      reviewedRow('carnival-ka4-7', 'hybrid', '1.6 터보 하이브리드 9인승 18인치 타이어', 14),
    ]},
    {id: 'tucson-nx4', variants: [17, 18, 19].map((wheel, index) =>
      reviewedRow(`tucson-nx4-${8 + index}`, 'hybrid', `1.6 하이브리드 · 2WD · ${wheel}인치`, [16.2, 16.2, 14.9][index]))},
  ]},
};

const pages = [
  ['cars/kia/ray-tam-pe2/index.html', hero, '2026년형 1.0 가솔린 5인승', [['12.9', '1,550'], ['12.6', '1,587']]],
  ['cars/kia/sorento-mq4/index.html', sorentoSection, '2026년형 1.6 하이브리드', [['15.7', '1,274'], ['14.8', '1,351']]],
  ['cars/kia/carnival-ka4/index.html', reviewedHero, '2027년형 9인승', [['9.0', '2,222'], ['14.0', '1,429']]],
  ['cars/kia/seltos-sp3/index.html', hero, 'SP3 · 2WD · 16인치', [['12.5', '1,600'], ['19.5', '1,026']]],
  ['cars/hyundai/tucson-nx4/index.html', reviewedHero, 'NX4 1.6 하이브리드', [['16.2', '1,235'], ['14.9', '1,342']]],
];

for (const [route, html, conditions, measures] of pages) {
  test(`${route} shows a single, source-backed 20,000 km answer`, () => {
    const rendered = applySearchVehicleFuelAnswer(html, route, data);
    const blocks = [...rendered.matchAll(/<!-- SEARCH:VEHICLE-FUEL:START -->([\s\S]*?)<!-- SEARCH:VEHICLE-FUEL:END -->/g)];
    assert.equal(blocks.length, 1);
    const [, block] = blocks[0];
    assert.ok(block.includes(conditions));
    assert.ok(block.includes('연 20,000 km'));
    const link = block.match(/<a href="([^"]+)">주유 기록으로 내 차 연비 계산하기<\/a>/);
    assert.ok(link, 'the measurement tool is reachable from the static specification answer');
    assert.equal(new URL(link[1], 'https://peekmycar.com/' + route).pathname, '/tools/fuel-efficiency/');
    for (const [efficiency, liters] of measures) {
      assert.ok(block.includes(`<strong>${efficiency} km/L</strong> · 약 <strong>${liters} L</strong>`));
    }
    assert.equal(applySearchVehicleFuelAnswer(rendered, route, data), rendered);
  });
}

test('missing, incompatible, or contradictory fuel rows remove the optional answer', () => {
  const [route, html] = pages[0];
  const existing = applySearchVehicleFuelAnswer(html, route, data);
  const rowSets = [
    [rayRow(14, 12.9)],
    [rayRow(14, 12.9), rayRow(15, 12.6, 'km/kWh')],
    [rayRow(14, 12.9), rayRow(15, 12.6), rayRow(15, 13.4)],
  ];
  for (const rows of rowSets) {
    assert.equal(applySearchVehicleFuelAnswer(existing, route, {kea: {rows}}), html);
  }
});
