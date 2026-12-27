import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
import '../assets/metric-charts.js';
const base=process.env.CAR_PREVIEW_BASE||'http://127.0.0.1:4173/car-data-preview';
const root=new URL('../',import.meta.url),read=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
const photos=read('data/vehicle-image-sources.json').records,calc=read('data/generated/all-car-calc-index.json').rows;
for(const value of [null,-1,Infinity])assert.equal(CAR_METRIC_CHARTS.bars({title:'x',rows:[{label:'A',values:[value]},{label:'B',values:[1]}]}),'');
const zero=CAR_METRIC_CHARTS.bars({title:'x',rows:[{label:'A',values:[0]},{label:'B',values:[0]}]});assert(zero.includes('연간 비용이 같습니다')&&!zero.includes('NaN'));
const crossing=CAR_METRIC_CHARTS.bars({title:'x',stacked:true,rows:[{label:'A',values:[100,200]},{label:'B',values:[150,100]}]});assert(crossing.includes('data-metric-max="350"')&&crossing.includes('data-change="50"')&&crossing.includes('data-change="-100"'));
assert(!/갈립니다|두 차이를 봅니다|가운데 막대/.test(crossing));
assert(crossing.includes('연료·충전비 50원 차이 · 자동차세 100원 차이')&&crossing.includes('<strong>A → B</strong><span>연료·충전비 +50원</span><span>자동차세 −100원</span>'));
fs.mkdirSync('output/review/metric-visuals',{recursive:true});
const browser=await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{});
async function checkPartialTaxComparison(page){
 // Real KEA snapshots can legitimately have no energy-only gasoline row.
 // Supply only this scenario's inputs; the loader, selection and charts stay live.
 const family={family_id:'qa-tax-gap',maker:'QA',family_name:'비교 검증 차량',record_count:2,full_ready_count:1};
 const row={family_id:family.family_id,family_name:family.family_name,maker:family.maker,
  catalog_id:'qa-gasoline',generation_label:'QA',powertrain:'gasoline',efficiency_unit:'km/L',energy_cost_ready:true};
 const partial={...row,calc_id:'qa-tax-unknown',raw_model:'배기량 미확인 사양',combined_efficiency:15,
  displacement_cc:null,tax_ready:false,full_cost_ready:false,tax_unavailable_reason:'배기량 미확인'};
 const complete={...row,calc_id:'qa-tax-known',raw_model:'배기량 확인 사양',combined_efficiency:12,
  displacement_cc:1600,tax_ready:true,full_cost_ready:true};
 const bootstrap={families:[family],rows:[],family_shards:{[family.family_id]:'qa'},fuel_price:{price_as_of:'2026-01-01',source:'QA'}};
 await page.route('**/all-car-calc-bootstrap.json',route=>route.fulfill({json:bootstrap}));
 await page.route('**/all-car-calc-shards/qa.json',route=>route.fulfill({json:{rows:[partial,complete]}}));
 const params=new URLSearchParams({fa:family.family_id,ra:partial.calc_id,fb:family.family_id,rb:complete.calc_id,km:'20000',gas:'1800'});
 await page.goto(base+'/compare/?'+params);
 await page.locator('.compare-efficiency-row').first().waitFor();
 assert.equal(await page.locator('#rowA').inputValue(),partial.calc_id);
 assert.equal(await page.locator('#rowB').inputValue(),complete.calc_id);
 assert.match(await page.locator('#compareWarning').innerText(),/배기량 미확인/);
 assert.equal(await page.locator('.compare-empty').isVisible(),true);
 assert.equal(await page.locator('.compare-graphic').count(),1,'missing tax must retain only the efficiency graph');
 assert.deepEqual(await page.locator('.compare-efficiency-row strong').allTextContents(),['15 km/L','12 km/L']);
 await page.locator('#rowA').selectOption(complete.calc_id);
 assert.equal(await page.locator('.compare-graphic').count(),3,'restoring tax data brings back the cost charts');
}
async function geometry(page){
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page overflow');
  for(const chart of await page.locator('.metric-chart').all()){
   const max=Number(await chart.getAttribute('data-metric-max'));assert(max>0);
   const pair=await chart.evaluate(e=>e.classList.contains('metric-pair'));
   for(const row of await chart.locator('.metric-row').all()){
    const total=Number(await row.getAttribute('data-metric-total'));
   const parts=await row.locator('.metric-fill').evaluateAll((nodes,pair)=>nodes.map(n=>({value:Number(n.dataset.value),size:parseFloat(pair?n.style.width:n.style.height)})),pair);
    assert(Math.abs(parts.reduce((s,p)=>s+p.value,0)-total)<.001);
   for(const p of parts)assert(Math.abs(p.size-p.value/max*100)<.001);
  }
  for(const bridge of await chart.locator('.metric-change').all()){
   const before=Number(await bridge.getAttribute('data-before')),after=Number(await bridge.getAttribute('data-after'));
   const delta=Number(await bridge.getAttribute('data-change'));assert(Math.abs(after-before-delta)<.001);
   const size=await bridge.locator('.metric-bridge').evaluate(e=>({height:parseFloat(e.style.height),bottom:parseFloat(e.style.bottom)}));
   assert(Math.abs(size.height-Math.abs(delta)/max*100)<.001);assert(Math.abs(size.bottom-Math.min(before,after)/max*100)<.001);
  }
 }
}
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const slug of ['fuel-economy','hybrid-fuel-economy','ev-efficiency','annual-energy-cost','car-tax','suv-fuel-economy','sedan-fuel-economy','electric-suv-efficiency']){
   await page.goto(`${base}/rankings/${slug}/`);
   const rows=page.locator('.rank-row');assert(await rows.count()>0);
   for(const row of await rows.all()){
    const id=await row.getAttribute('data-calc-id'),r=calc.find(r=>r.calc_id===id),p=photos.find(p=>p.family_id===r.family_id);
    if(r.family_id==='hyundai-casper'&&r.powertrain==='electric'){
     assert.equal(await row.locator('.rank-photo-empty').count(),1);assert.equal(await row.locator('.rank-photo img').count(),0);continue;
    }
    const img=row.locator('.rank-photo img');await img.scrollIntoViewIfNeeded();
    const resolvedImage=await img.evaluate(i=>i.currentSrc||i.src);
    try{await img.evaluate(i=>i.decode())}catch(error){throw new Error(`${slug} ${id}: image decode failed (${resolvedImage})`,{cause:error})}
    assert.equal(await img.getAttribute('src'),p.image_url);assert.equal(await row.locator('details, summary').count(),0);
    const metricValue=Number(await row.getAttribute('data-metric-value'));
    assert(metricValue>0);assert.equal(Number(await row.locator('.rank-meter').getAttribute('data-metric-value')),metricValue);
    if(!['annual-energy-cost','car-tax'].includes(slug))assert.equal(metricValue,r.combined_efficiency);
    assert.match(await img.evaluate(i=>i.currentSrc),/vehicle-images\/.*\.webp/);
   }
   assert.equal(await page.locator('.rank-photo details, .rank-photo summary').count(),0,`${slug}: repeated photo credits`);
   assert.equal(await page.locator('a[href="../../media-policy/#vehicle-photo-credits"]').count(),1,`${slug}: photo source must be consolidated once`);
   await geometry(page);await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`output/review/metric-visuals/${slug}-${width}.png`});
  }
  for(const slug of ['tucson-gasoline-vs-hybrid','ioniq5-vs-ev6','grandeur-vs-k8']){
   await page.goto(`${base}/compare/${slug}/`);assert.equal(await page.locator('.metric-chart').count(),1);assert.equal(await page.locator('.static-compare-summary').count(),1);assert.equal(await page.locator('.compare-distance-chart').count(),1);await geometry(page);
   if(slug.startsWith('tucson')){
    await page.locator('#decision-km').fill('10000');await page.locator('#decision-price').fill('1800');
    const totals=await page.locator('#decision-a, #decision-b').evaluateAll(nodes=>nodes.map(node=>Number(node.textContent.replace(/[^\d]/g,''))));
    assert.equal(totals[0],Math.round(10000/12.5*1800)+290836);assert.equal(totals[1],Math.round(10000/16.2*1800)+290836);
    await page.locator('#decision-price').fill('');assert.deepEqual(await page.locator('#decision-a, #decision-b, #compare-a-energy, #compare-b-energy').allTextContents(),['—','—','—','—']);assert.equal(await page.locator('[data-distance-value]').first().innerText(),'—');
    await page.locator('#decision-price').fill('1800');assert.notEqual(await page.locator('#compare-a-energy').innerText(),'—');assert.notEqual(await page.locator('[data-distance-value]').first().innerText(),'—');
   }
   await page.locator('.metric-chart').first().scrollIntoViewIfNeeded();await page.screenshot({path:`output/review/metric-visuals/${slug}-${width}.png`});
  }
  await page.goto(`${base}/compare/?mode=reviewed&a=grandeur-gn7&av=gn7-g25-2wd-18&b=k8-gl3&bv=k8-g25-2wd-17`);
  await page.locator('.compare-distance svg').waitFor();await page.locator('#km').fill('10000');await page.locator('#gas').fill('1800');await geometry(page);
  assert.equal(await page.locator('.compare-graphic').count(),3);
   await page.locator('#km').fill('');assert.equal(await page.locator('.compare-graphic').count(),0);assert.match(await page.locator('#compareWarning').innerText(),/주행거리는/);
  await page.locator('#km').fill('20000');await page.locator('#carB').selectOption('ioniq5-ne');assert.equal(await page.locator('.compare-graphic').count(),1);assert.equal(await page.locator('.compare-efficiency').count(),1);
  await page.locator('#elec').fill('300');assert.equal(await page.locator('.compare-graphic').count(),3);
  assert.match(await page.locator('.compare-components .compare-chart-note').innerText(),/원\/kWh/,'mixed energy must show both price units');
  await checkPartialTaxComparison(page);
  assert.deepEqual(errors,[]);await page.close();
 }
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
 await nojs.goto(base+'/rankings/fuel-economy/');await nojs.locator('.rank-photo img').first().evaluate(i=>i.decode());assert(await nojs.locator('.rank-meter').count()>0);
 await nojs.goto(base+'/compare/tucson-gasoline-vs-hybrid/');assert.equal(await nojs.locator('.metric-chart').count(),1);assert.equal(await nojs.locator('.static-compare-summary').count(),1);assert.equal(await nojs.locator('.compare-distance-chart').count(),1);await geometry(nojs);await nojs.close();
 const broken=await browser.newPage();await broken.route('**/assets/vehicle-images/**',r=>r.abort());await broken.route(/https:\/\/(?:thumb|upload|commons)\.wikimedia\.org\//,r=>r.abort());await broken.goto(base+'/rankings/fuel-economy/');await broken.locator('.rank-photo .pilot-photo-failed').first().waitFor();assert(await broken.locator('.rank-value').count()>0);await broken.close();
 console.log('PASS licensed photos across eight rankings; zero-baseline charts; exact costs; live edits, missing prices, mixed energy, no-JS and mobile.');
}finally{await browser.close()}
