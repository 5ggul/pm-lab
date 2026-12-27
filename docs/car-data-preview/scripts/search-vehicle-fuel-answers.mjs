import fs from 'node:fs';

const distanceKm = 20000;
const start = '<!-- SEARCH:VEHICLE-FUEL:START -->';
const end = '<!-- SEARCH:VEHICLE-FUEL:END -->';
const number = new Intl.NumberFormat('ko-KR');
const heroPattern = /<section\b[^>]*class="[^"]*\b(dossier-hero|pm-hero)\b[^"]*"[^>]*>[\s\S]*?<\/section>/;
const sorentoPattern = /<section\b[^>]*\bid="hybrid-efficiency"[^>]*>[\s\S]*?<\/section>/;
const readData = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const loaded = {};

function calcEfficiency(data, family, generation, powertrain, model) {
  const matches = data?.rows?.filter(row => row.family_id === family
    && row.generation_label === generation && row.powertrain === powertrain
    && row.raw_model === model) ?? [];
  const efficiencies = new Set(matches.map(row => row.efficiency_unit === 'km/L' ? row.combined_efficiency : null));
  return efficiencies.size === 1 ? efficiencies.values().next().value : undefined;
}

function reviewedEfficiency(data, id, fuel, label) {
  const row = data.variants?.find(row => row.id === id && row.fuel === fuel && row.label === label);
  if (!Array.isArray(row?.combined) || row.combined.length !== 2) return undefined;
  const [min, max] = row.combined;
  return min === max ? min : undefined;
}

function sorentoEfficiency(data, seats) {
  return data?.variants?.find(row => row.model_year === 2026 && row.powertrain === '1.6 하이브리드'
    && row.fuel_type === 'hybrid' && row.drive === '2WD' && row.wheel_inch === 17
    && row.seats === seats && row.builtin_cam === false)?.fuel_economy_combined;
}

function measure(efficiency) {
  const liters = Math.round(distanceKm / efficiency);
  return `<strong>${efficiency.toFixed(1)} km/L</strong> · 약 <strong>${number.format(liters)} L</strong>`;
}

const measuredEfficiencyLink = '<a href="../../../tools/fuel-efficiency/">주유 기록으로 내 차 연비 계산하기</a>';

function renderAnswer({heading, conditions, readings}, heroClass) {
  const summary = `${conditions} · 공식 복합연비로 계산한 연 20,000 km 예상 사용량입니다.`;
  const items = readings.map(([label, efficiency]) => `<li>${label} ${measure(efficiency)}</li>`).join('');
  const content = `<h2 id="model-fuel-answer-title">${heading}</h2><p>${summary}</p><ul>${items}</ul><div class="search-editorial-links">${measuredEfficiencyLink}</div>`;
  const isPopular = heroClass === 'pm-hero';
  const sectionClass = isPopular ? 'pm-panel' : 'dossier-section';
  const inner = isPopular ? content : `<div class="dossier-shell">${content}</div>`;
  return `<section class="${sectionClass} search-editorial-context" id="model-fuel-answer" aria-labelledby="model-fuel-answer-title">${inner}</section>`;
}

function renderSorento({conditions, readings}) {
  const values = readings.map(([label, efficiency]) => `${label} ${measure(efficiency)}`).join(' / ');
  return `<div class="search-editorial-context" id="model-fuel-answer"><p><strong>인승별 연간 휘발유 사용량</strong><br>${conditions} · 공식 복합연비로 계산한 연 20,000 km 예상 사용량입니다.<br>${values}</p><div class="search-editorial-links">${measuredEfficiencyLink}</div></div>`;
}

const answers = {
  'cars/kia/ray-tam-pe2/index.html': data => ({
    heading: '레이 14인치·15인치 연료 사용량',
    conditions: '2026년형 1.0 가솔린 5인승 · 4단 자동 · 빌트인캠 미적용',
    readings: [14, 15].map(wheel => [
      `${wheel}인치`,
      calcEfficiency(data.kea, 'kia-ray', 'TAM PE2', 'gasoline', `레이(TAM PE2) 1.0MPI 4AT 5인 ${wheel}인치 빌트인캠 없음 (26MY)`),
    ]),
  }),
  'cars/kia/sorento-mq4/index.html': data => ({
    conditions: '2026년형 1.6 하이브리드 · 2WD · 17인치 · 빌트인캠 미적용',
    readings: ['5', '6/7'].map(seats => [`${seats}인승`, sorentoEfficiency(data.sorento, seats)]),
    withinSorento: true,
  }),
  'cars/kia/carnival-ka4/index.html': data => {
    const model = data.reviewed?.models?.find(model => model.id === 'carnival-ka4' && model.model_year === 2027);
    return {
      heading: '카니발 9인승 가솔린·하이브리드 연료 사용량',
      conditions: '2027년형 9인승 · 18인치 · 빌트인캠 미적용',
      readings: [
        ['3.5 가솔린', model && reviewedEfficiency(model, 'carnival-ka4-3', 'gasoline', '3.5 가솔린 9인승 18인치 타이어')],
        ['1.6 터보 하이브리드', model && reviewedEfficiency(model, 'carnival-ka4-7', 'hybrid', '1.6 터보 하이브리드 9인승 18인치 타이어')],
      ],
    };
  },
  'cars/kia/seltos-sp3/index.html': data => ({
    heading: '셀토스 16인치 가솔린·하이브리드 연료 사용량',
    conditions: 'SP3 · 2WD · 16인치 · 빌트인캠 미적용',
    readings: [
      ['1.6 터보 가솔린 · 8단 자동', calcEfficiency(data.kea, 'kia-seltos', 'SP3', 'gasoline', '셀토스(SP3) 1.6T-GDI 2WD 8AT 16인치 빌트인캠 Off')],
      ['1.6 하이브리드 · 6단 DCT', calcEfficiency(data.kea, 'kia-seltos', 'SP3', 'hybrid', '셀토스(SP3) HEV 1.6GDI 2WD 6DCT 16인치 빌트인캠 Off')],
    ],
  }),
  'cars/hyundai/tucson-nx4/index.html': data => {
    const model = data.reviewed?.models?.find(model => model.id === 'tucson-nx4');
    const readings = [17, 18, 19].map((wheel, index) => [
      `${wheel}인치`,
      model && reviewedEfficiency(model, `tucson-nx4-${8 + index}`, 'hybrid', `1.6 하이브리드 · 2WD · ${wheel}인치`),
    ]);
    const [first, second, third] = readings;
    return {
      heading: '투싼 하이브리드 휠별 연료 사용량',
      conditions: 'NX4 1.6 하이브리드 · 2WD · 빌트인캠 미적용',
      readings: first[1] === second[1] ? [['17·18인치', first[1]], third] : readings,
    };
  },
};

const defaultData = {
  get kea() {
    return loaded.kea ??= readData('../data/generated/all-car-calc-index.json');
  },
  get reviewed() {
    return loaded.reviewed ??= readData('../data/popular-models-reviewed.json');
  },
  get sorento() {
    return loaded.sorento ??= readData('../data/vehicles/kia/sorento-mq4.json');
  },
};

export function applySearchVehicleFuelAnswer(html, route, data = defaultData) {
  if (!Object.hasOwn(answers, route)) return html;
  html = html.replace(/<!-- SEARCH:VEHICLE-FUEL:START -->[\s\S]*?<!-- SEARCH:VEHICLE-FUEL:END -->/, '');
  const answer = answers[route](data);
  if (!answer.readings.every(([, efficiency]) => Number.isFinite(efficiency) && efficiency > 0)) return html;
  if (answer.withinSorento) {
    const block = start + renderSorento(answer) + end;
    return html.replace(sorentoPattern, section => section.replace(/(<p><a href="#variantButtons">)/, block + '$1'));
  }
  return html.replace(heroPattern, (hero, heroClass) => hero + start + renderAnswer(answer, heroClass) + end);
}
