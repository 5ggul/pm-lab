import assert from 'node:assert/strict';import fs from 'node:fs';import {chromium} from 'playwright';import {newQaPage} from './qa-photo-fixture.mjs';import '../assets/cost-math.js';import '../assets/decision-math.js';
const base=process.env.CAR_PREVIEW_BASE||'http://127.0.0.1:4173/car-data-preview',root=new URL('../',import.meta.url),read=p=>JSON.parse(fs.readFileSync(new URL(p,root))),models=read('data/popular-models-reviewed.json').models,pairs=read('data/decision-comparisons.json').pairs;
const {data_as_of: recallSnapshotDate, notices} = read('data/recalls.json');
const hybridPairCount=3+pairs.filter(p=>p.a===p.b&&p.a!=='reviewed').length;
const a={cc:1598,combined:10},b={cc:1598,combined:20};assert.equal(CAR_DECISION_MATH.payback(a,b,10000,2000,3000000).years,3);assert.equal(CAR_DECISION_MATH.payback(a,a,10000,2000,3000000).years,null);assert.equal(CAR_DECISION_MATH.payback(b,a,10000,2000,3000000).years,null);assert.equal(CAR_DECISION_MATH.payback(a,b,0,2000,0).years,0);assert.equal(CAR_DECISION_MATH.payback(a,b,10000,0,3000000),null);assert.equal(CAR_DECISION_MATH.payback(a,b,-1,2000,3000000),null);assert.equal(CAR_DECISION_MATH.payback(a,b,10000,2000,NaN),null);
const ev={fuel:'electric',cc:null,combined:5};assert.equal(CAR_DECISION_MATH.annual(ev,20000,300).tax,130000);assert.equal(CAR_DECISION_MATH.annual(ev,20000,300).energy,1200000);
const koreaToday = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul', dateStyle:'short'}).format(new Date());
function assertIsoDate(value, label) {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/, label);
  const date = new Date(value + 'T00:00:00Z');
  assert(Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value, label);
}
assertIsoDate(recallSnapshotDate, 'Recall snapshot date');
assert(recallSnapshotDate <= koreaToday, 'Recall snapshot must not be dated in the future');
for (const notice of notices) {
  assertIsoDate(notice.published_on, notice.id + ' publication date');
  assertIsoDate(notice.recall_start, notice.id + ' correction start date');
  assertIsoDate(notice.reviewed_on, notice.id + ' reviewed date');
  assert.equal(notice.recall_start, notice.date, notice.id + ' legacy correction start');
  // Car Recall Center can enter a notice after correction has already begun.
  assert(notice.published_on <= notice.reviewed_on && notice.reviewed_on <= recallSnapshotDate, notice.id + ' public notice and snapshot chronology');
  assert.match(notice.source_sha256, /^[a-f0-9]{64}$/);
  assert(notice.production.length && notice.remedy);
  for (const period of notice.production) assert(period.from <= period.to);
}
assert.equal(notices.find(n=>n.official_id==='6372').published_on,'2026-08-27');
assert.equal(notices.find(n=>n.official_id==='6351').production[0].to,'2025-04-28');
const browser=await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{});try{
 for(const width of [375,390,430,1280]){const page=await newQaPage(browser,{viewport:{width,height:900}});for(const p of ['tools/hybrid-break-even/','recalls/',...pairs.map(p=>'compare/'+p.slug+'/'),...notices.map(n=>'recalls/'+n.slug+'/')]){await page.goto(base+'/'+p,{waitUntil:'networkidle'});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${width} ${p}`);assert.match(await page.locator('meta[name="robots"]').getAttribute('content'),/noindex/);assert.equal(await page.locator('h1').count(),1);}
  for(const m of models){await page.goto(base+'/'+m.path,{waitUntil:'networkidle'});assert(await page.locator('#calculate').evaluate(el=>el.compareDocumentPosition(document.getElementById('specs'))&Node.DOCUMENT_POSITION_FOLLOWING));const jump=page.getByRole('link',{name:'내 비용 계산 ↓'});assert((await jump.boundingBox()).y<900);await jump.click();await page.waitForFunction(()=>document.getElementById('pm-variant').getBoundingClientRect().y<650);await page.locator('#pm-variant').selectOption(m.variants.at(-1).id);assert.equal(await page.locator('#pm-selected').textContent(),m.variants.at(-1).label);}
  await page.close();
 }
 const page=await newQaPage(browser,{viewport:{width:390,height:900}});await page.goto(base+'/tools/hybrid-break-even/');assert.equal(await page.locator('#decision-pair option').count(),hybridPairCount);assert.equal(await page.locator('#decision-gap').inputValue(),'');assert.match(await page.locator('#decision-years').textContent(),/입력/);await page.locator('#decision-gap').fill('3000000');await page.locator('#decision-price').fill('2000');await page.locator('#decision-km').fill('10000');await page.waitForFunction(()=>{const q=new URLSearchParams(location.search);return q.get('gap')==='3000000'&&q.get('price')==='2000'&&q.get('km')==='10000'});await page.reload();assert.equal(await page.locator('#decision-gap').inputValue(),'3000000');assert.equal(await page.locator('#decision-price').inputValue(),'2000');assert.equal(await page.locator('#decision-km').inputValue(),'10000');
 for(const option of await page.locator('#decision-pair option').all()){const value=await option.getAttribute('value');await page.locator('#decision-pair').selectOption(value);assert.match(await page.locator('#decision-years').textContent(),/년/);assert((await page.locator('#decision-sources a').last().getAttribute('href')).includes(value));}
 await page.locator('#decision-pair').selectOption('tucson-gasoline-vs-hybrid');await page.locator('#decision-km').fill('0');assert.match(await page.locator('#decision-years').textContent(),/회수 불가/);await page.locator('#decision-gap').fill('-100');assert.match(await page.locator('#decision-years').textContent(),/추가 구매비 없음/);await page.locator('#decision-price').fill('0');assert.match(await page.locator('#decision-years').textContent(),/확인/);
 await page.goto(base+'/compare/ev3-vs-kona-electric/');assert.equal(await page.locator('#decision-price').inputValue(),'300');assert.match(await page.locator('label',{has:page.locator('#decision-price')}).textContent(),/원\/kWh/);assert((await page.getByText('130,000원',{exact:true}).count())>=2);assert.equal(await page.locator('text=km\/kWh').count()>0,true);assert((await page.getByText('1회 충전 주행거리',{exact:true}).count())>=2);
 await page.goto(base+'/recalls/?q=그랜저%20GN7');assert(await page.locator('.decision-recall:visible').count()>0);await page.locator('#recall-q').fill('존재하지않는차');assert(await page.locator('#recall-empty').isVisible());await page.goto(base+'/recalls/?id=ev6-pe-gt-bms-20260831');await page.waitForURL('**/recalls/ev6-gt-bms-20260831/');assert.equal(await page.locator('input[name="recallId"]').inputValue(),'6372');assert.equal(await page.locator('form[action*="detail.do"]').getAttribute('method'),'post');
 const nojs=await newQaPage(browser,{javaScriptEnabled:false});for(const n of notices){await nojs.goto(base+'/recalls/'+n.slug+'/');assert.equal(await nojs.locator('tbody tr').count(),n.production.length);assert.equal(await nojs.locator('.recall-details').getAttribute('open'),null);assert(!(await nojs.getByText(n.remedy,{exact:true}).isVisible()));await nojs.locator('.recall-details summary').click();assert(await nojs.getByText(n.remedy,{exact:true}).isVisible());assert(await nojs.locator('tbody tr').first().isVisible())}for(const p of pairs){await nojs.goto(base+'/compare/'+p.slug+'/');assert.equal(await nojs.locator('[data-decision-side]').count(),2);assert.match(await nojs.locator('#decision-a').textContent(),/원/)}
 fs.mkdirSync('output/playwright',{recursive:true});await page.goto(base+'/cars/kia/sportage-nq5/');await page.screenshot({path:'output/playwright/decision-mobile-model.png',fullPage:true});await page.goto(base+'/tools/hybrid-break-even/?pair=tucson-gasoline-vs-hybrid&km=20000&price=1859.25&gap=3000000');await page.screenshot({path:'output/playwright/decision-mobile-hybrid.png',fullPage:true});
 console.log(`PASS decision flows: mobile calculator access for ${models.length} models; ${pairs.length} comparison pages; ${hybridPairCount} hybrid pairs, share URLs and zero/negative cases; ${notices.length} official static recalls and legacy routes.`);
}finally{await browser.close()}
