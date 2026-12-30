import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {newQaPage} from './qa-photo-fixture.mjs';

// Read the isolated release only. Run after the production builder has finished.
const root = fileURLToPath(new URL('../../../build/peekmycar-production/', import.meta.url));
const output = fileURLToPath(new URL('../../../output/playwright/feature-tools/', import.meta.url));
const routes = ['/tools/fuel-efficiency/', '/tools/ev-charge-cost/', '/tools/car-installment/'];
const fuelTripRoute = '/tools/fuel-cost/';
const inspectionRoute = '/tools/car-inspection/';
const viewports = [{width:375,height:812},{width:390,height:844},{width:430,height:932},{width:768,height:1024},{width:1280,height:900},{width:1440,height:900}];
const storageKey = 'peekmycar.saved-conditions.v1';
const checks = [], failures = [], errors = [], renders = [];
const number = value => {const text=String(value).replace(/[^\d.-]/g,'');return text.trim()===''?NaN:Number(text);};
const types = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.ico':'image/x-icon'};
function check(pass, name, actual) {
  const result = {name, pass:Boolean(pass), ...(actual === undefined ? {} : {actual})};
  checks.push(result);
  if (!result.pass) failures.push(result);
}
async function scenario(name, run) {
  try {await run();} catch (error) {check(false, name, {message:error.message, stack:error.stack});}
}
const server = http.createServer((request, response) => {
  let file;
  try {file = path.resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));}
  catch {response.writeHead(400); response.end(); return;}
  if (file !== path.resolve(root) && !file.startsWith(path.resolve(root) + path.sep)) {response.writeHead(403); response.end(); return;}
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    response.writeHead(200, {'content-type':types[path.extname(file)] || 'application/octet-stream'});
    response.end(fs.readFileSync(file));
  } catch {response.writeHead(404, {'content-type':'text/html; charset=utf-8'}); response.end('Not found');}
});
fs.mkdirSync(output, {recursive:true});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
async function qaPage(options = {}) {
  const page = await newQaPage(browser, {viewport:{width:390,height:844}, ...options});
  page.setDefaultTimeout(6500);
  page.setDefaultNavigationTimeout(15000);
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(base + '/') || /^(?:data|blob):/.test(url)) return route.continue();
    if (/^https:\/\/(?:thumb|upload|commons)\.wikimedia\.org\//.test(url)) return route.fallback();
    return route.abort();
  });
  page.on('pageerror', error => errors.push({url:page.url(), message:error.message}));
  return page;
}
async function open(page, route, {scripted=true} = {}) {
  const response = await page.goto(base + route, {waitUntil:'load'});
  check(response?.status() === 200, route + ' HTTP 200', response?.status());
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.site-brand-image').evaluate(image => image.decode());
  const ready = new URL(page.url()).pathname;
  if (ready === routes[0]) await page.waitForFunction(() => document.querySelector('#measuredEfficiencyForm')?.dataset.measuredReady === 'true');
  if (ready === routes[1]) await page.waitForFunction(() => document.querySelector('[data-ev-charge-planner]')?.dataset.chargePlannerReady === 'true');
  if (ready === routes[2]) await page.waitForFunction(() => document.querySelector('#carInstallmentForm')?.dataset.installmentReady === 'true');
  if (ready === inspectionRoute && scripted) {
    await page.waitForFunction(() => document.querySelector('#inspectionForm')?.dataset.inspectionReady === 'true');
  }
}
async function fill(page, values) {for (const [id,value] of Object.entries(values)) await page.locator('#' + id).fill(String(value));}
async function equals(page, selector, expected, label) {
  const text = await page.locator(selector).textContent();
  check(number(text) === expected, label, text);
}
async function chargeStatusPresentation(page, id, ready, label) {
  const state=await page.locator('#'+id).evaluate(element=>{
    const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
    return {ready:element.classList.contains('charge-result-ready'),width:rect.width,height:rect.height,position:style.position,display:style.display,visibility:style.visibility,clipPath:style.clipPath,ariaHidden:element.getAttribute('aria-hidden'),role:element.getAttribute('role'),live:element.getAttribute('aria-live'),atomic:element.getAttribute('aria-atomic'),text:element.textContent};
  });
  check(state.role==='status'&&state.live==='polite'&&state.atomic==='true'&&state.ariaHidden!=='true'&&state.display!=='none'&&state.visibility!=='hidden'&&state.text.trim(),label+' remains available as a polite atomic screen-reader status',state);
  check(ready?state.ready&&state.width<=1&&state.height<=1&&state.position==='absolute'&&state.clipPath!=='none':!state.ready&&state.width>1&&state.height>1,label+(ready?' avoids repeating the successful result visually':' restores a visible input instruction'),state);
}
async function screenshot(page, name) {
  // Filling a lower calculator can scroll the page. Capture from the page top so
  // the sticky global header is not painted halfway through a full-page image.
  await page.evaluate(()=>scrollTo(0,0));
  await page.screenshot({path:path.join(output,name),fullPage:true});
}
async function savedWidget(page) {
  const widget = page.locator('[data-saved-conditions]');
  if (!await widget.evaluate(element => element.open)) await widget.locator('summary').click();
  return widget;
}

async function geometry(page, route, viewport) {
  const metrics = await page.evaluate(() => {
    const rect = element => {const r=element.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const visible = element => {const r=element.getBoundingClientRect(),s=getComputedStyle(element);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';};
    const controls = [...document.querySelectorAll('main input:not([type="hidden"]),main select,main button,main summary,main a.utility-button,.charge-tool-nav a,.inspection-official-links a')].filter(visible);
    const targets = controls.map(element => ({id:element.id || element.getAttribute('data-save-condition') || element.textContent.trim().slice(0,55),...rect(element)}));
    const fields = controls.filter(element => element.matches('input,select'));
    const labels = fields.map(element => {
      const label = element.labels?.[0];
      const control = rect(element), wrapper = label ? rect(label) : null;
      const textRects = [];
      if (label) {
        const walker=document.createTreeWalker(label,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()) {
          const node=walker.currentNode;
          if(!node.textContent.trim()||element.contains(node.parentElement))continue;
          const range=document.createRange();range.selectNodeContents(node);
          textRects.push(...[...range.getClientRects()].map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom})));
        }
      }
      const overlap=textRects.some(r=>Math.min(r.right,control.right)-Math.max(r.left,control.left)>1&&Math.min(r.bottom,control.bottom)-Math.max(r.top,control.top)>1);
      const labelGap=textRects.length?control.top-Math.max(...textRects.map(r=>r.bottom)):null;
      return {id:element.id,hasLabel:Boolean(label?.textContent.trim()),control,wrapper,overlap,labelGap};
    });
    const collisions=[];
    const boxes=controls.filter(element=>element.matches('input,select,button')).map(element=>({element,box:rect(element)}));
    for(let a=0;a<boxes.length;a++)for(let b=a+1;b<boxes.length;b++) {
      const x=boxes[a],y=boxes[b];
      if(x.element.contains(y.element)||y.element.contains(x.element))continue;
      if(Math.min(x.box.right,y.box.right)-Math.max(x.box.left,y.box.left)>1&&Math.min(x.box.bottom,y.box.bottom)-Math.max(x.box.top,y.box.top)>1)collisions.push([x.element.id||x.element.textContent,y.element.id||y.element.textContent]);
    }
    return {viewport:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth,h1:[...document.querySelectorAll('h1')].map(element=>element.innerText),targets,labels,collisions};
  });
  const label = route + ' ' + viewport.width;
  check(metrics.document <= metrics.viewport && metrics.body <= metrics.viewport, label + ' no page overflow', metrics);
  check(metrics.h1.length === 1 && metrics.h1[0].trim(), label + ' one H1', metrics.h1);
  check(metrics.labels.length > 0 && metrics.labels.every(item=>item.hasLabel), label + ' every visible input has a label', metrics.labels);
  check(metrics.labels.every(item=>!item.overlap), label + ' label text does not overlap its input', metrics.labels.filter(item=>item.overlap));
  check(metrics.labels.every(item=>item.wrapper&&Math.abs(item.wrapper.left-item.control.left)<=2&&item.control.right<=item.wrapper.right+1), label + ' label and input share their left axis', metrics.labels);
  check(metrics.collisions.length === 0, label + ' controls never overlap', metrics.collisions);
  if(route===routes[1]) {
    check(await page.locator('#charge_duration_result').isVisible() && (await page.locator('#charge_duration').innerText()).includes('30분'),label+' shows the half-hour estimate at this width');
    check(metrics.labels.every(item=>item.labelGap!==null&&item.labelGap>=5.5),label+' EV field labels retain a visible gap above their inputs',metrics.labels);
    const alignment=await page.evaluate(()=>{
      const top=id=>document.getElementById(id).getBoundingClientRect().top;
      const resultTop=id=>document.getElementById(id).parentElement.querySelector('.utility-result').getBoundingClientRect().top;
      const rows=[...document.querySelectorAll('#charge_mixed_result dl>div')].map(row=>{
        const term=row.querySelector('dt')?.getBoundingClientRect(),value=row.querySelector('dd')?.getBoundingClientRect();
        return {term:Boolean(term),value:Boolean(value),separated:term&&value?value.left-term.right>=15:false};
      });
      return {pairs:[['charge_session_form',top('charge_session_form'),resultTop('charge_session_form')],['charge_mixed_form',top('charge_mixed_form'),resultTop('charge_mixed_form')]],rows};
    });
    if(viewport.width>700)check(alignment.pairs.every(([,form,result])=>Math.abs(form-result)<=1),label+' EV input and result panels share their top axis',alignment.pairs);
    check(alignment.rows.length===3&&alignment.rows.every(row=>row.term&&row.value&&row.separated),label+' EV mixed results preserve labelled definition rows and numeric spacing',alignment.rows);
  }
  if(route===inspectionRoute) check(metrics.labels.every(item=>item.labelGap!==null&&item.labelGap>=5.5),label+' inspection label remains visibly above its date field',metrics.labels);
  for (const target of metrics.targets) check(target.height >= 43.5 && target.width >= 43.5, label + ' 44px target ' + target.id, target);
  const file=route.split('/').filter(Boolean).at(-1)+'-'+viewport.width+'.png';
  await screenshot(page,file);
  renders.push({route,...viewport,...metrics,screenshot:file});
}

async function measuredValues(page, {distance=600,quantity=40,price=1800} = {}) {
  await page.locator('#measuredMode').selectOption('fuel');
  await page.locator('#measuredFuel').selectOption('gasoline');
  await fill(page,{measuredDistance:distance,measuredQuantity:quantity,measuredPrice:price});
}
async function loanValues(page, values = {}) {
  await fill(page,{loanPrincipal:1000000,loanAnnualRate:12,loanMonths:2,...values});
  await page.locator('#loanMethod').selectOption('equal-payment');
}
async function seedGeometry(page, route) {
  if(route===routes[0])await measuredValues(page);
  if(route===routes[1])await fill(page,{charge_kwh:40,charge_price:300,charge_avg_kw:80,charge_monthly_km:1000,charge_efficiency:5,charge_slow_price:200,charge_fast_price:400,charge_fast_share:25});
  if(route===routes[2]){
    await loanValues(page);
    await page.locator('#carInstallmentForm button[type="submit"]').click();
    await page.locator('#loanPrincipalHelper summary').click();
    await page.locator('#loanSchedule summary').click();
  }
  if (route === inspectionRoute) {
    await fill(page, {inspectionExpiry:'2027-01-15'});
    await page.locator('#inspectionForm button[type="submit"]').click();
    check(await page.locator('#inspectionResult').isVisible(), 'inspection dates are visible for geometry checks');
  }
  if (route === fuelTripRoute) {
    await page.locator('#tripMode').selectOption('commute');
    await fill(page, {distance:20, commuteDays:20, efficiency:10, unitPrice:1800, tripPeople:2});
  }
}
async function saveAndReopen(page, label, verify) {
  await page.evaluate(() => {
    const url=new URL(location.href);url.searchParams.set('code','private-code');url.searchParams.set('access_token','private-token');url.searchParams.set('utm_source','qa');url.hash='refresh_token=private-fragment';history.replaceState(history.state,'',url);
  });
  let widget=await savedWidget(page);
  await widget.locator('[data-saved-name]').fill(label);
  await widget.locator('[data-save-condition]').click();
  await page.waitForFunction(name=>[...document.querySelectorAll('[data-saved-list] a')].some(link=>link.textContent===name),label);
  const saved=widget.getByRole('link',{name:label,exact:true});
  const href=await saved.getAttribute('href');
  check(Boolean(href?.startsWith('/tools/')),'saved '+label+' has a local tool URL',href);
  check(!/private-|access_token|refresh_token|utm_source|code=|#/.test(href),'saved '+label+' strips secrets, trackers and fragments',href);
  const raw=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey);
  check(raw.version===1&&raw.items.some(item=>item.label===label&&item.url===href),'saved '+label+' is persisted',raw);
  await page.reload({waitUntil:'load'});
  widget=await savedWidget(page);
  check(await widget.getByRole('link',{name:label,exact:true}).count()===1,'saved '+label+' survives reload');
  await widget.getByRole('link',{name:label,exact:true}).click();
  await page.waitForLoadState('load');
  await verify();
  widget=await savedWidget(page);
  await widget.getByRole('button',{name:label+' 저장 삭제',exact:true}).click();
  check(await widget.getByRole('link',{name:label,exact:true}).count()===0,'saved '+label+' can be deleted');
  check(!(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).items,storageKey)).some(item=>item.label===label),'saved '+label+' deletion is persisted');
}

try {
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{})});
  const page=await qaPage();
  for(const viewport of viewports) {
    await page.setViewportSize(viewport);
    for(const route of [...routes, fuelTripRoute, inspectionRoute]) await scenario(route+' '+viewport.width+' geometry',async()=>{await open(page,route);await seedGeometry(page,route);await geometry(page,route,viewport);});
    console.log(JSON.stringify({progress:'viewport complete',...viewport}));
  }
  await page.setViewportSize({width:390,height:844});

  await scenario('fuel cost round trip, split, saved query and legacy URL', async () => {
    await open(page, fuelTripRoute + '?distance=100&efficiency=12&unitPrice=1800&fuel=gasoline');
    await equals(page, '#costResult', 15000, 'existing direct-distance link keeps its original total');
    await page.locator('#tripMode').selectOption('roundtrip');
    await page.locator('#tripPeople').fill('3');
    await equals(page, '#costResult', 30000, 'round trip doubles the entered one-way distance');
    await equals(page, '#fuelTripDistance', 200, 'applied distance is 200km');
    check((await page.locator('#costBreakdown').textContent()).startsWith('200 km ÷'), 'visible formula uses the same round-trip distance as the total');
    await equals(page, '#fuelTripLiters', 16.67, 'required liters are displayed');
    await equals(page, '#fuelTripPerPerson', 10000, 'three travelers split the exact cost');
    await saveAndReopen(page, 'QA 왕복 유류비', async () => {
      check(await page.locator('#tripMode').inputValue() === 'roundtrip' && await page.locator('#tripPeople').inputValue() === '3', 'saved trip restores both new parameters');
      await equals(page, '#fuelTripPerPerson', 10000, 'saved trip restores its amount');
    });
    await page.locator('#tripPeople').fill('2.5');
    check((await page.locator('#fuelTripPerPerson').textContent()).includes('1~100명'), 'fractional traveler count is rejected');
    await equals(page, '#costResult', 30000, 'invalid split retains valid route cost');
    await page.locator('#efficiency').fill('0');
    check(await page.locator('#fuelTripDetails').isHidden(), 'invalid efficiency clears prior detail results');
  });

  await scenario('monthly commute cost, shared conditions and invalid workdays', async () => {
    const source = '?distance=20&efficiency=10&unitPrice=1800&fuel=diesel&tripPeople=2';
    await open(page, fuelTripRoute + source);
    check(await page.locator('#commuteDays').isHidden(), 'ordinary trips omit the workdays field');
    await page.locator('#tripMode').selectOption('commute');
    check(await page.locator('#fuelResultTitle').innerText() === '월 출퇴근 기름값', 'commute amount has a monthly label');
    await equals(page, '#costResult', 144000, 'twenty return commutes cost 144000 won');
    await equals(page, '#fuelTripDistance', 800, 'monthly volume uses 800 km');
    await equals(page, '#fuelTripLiters', 80, 'monthly fuel use is 80 liters');
    await equals(page, '#fuelTripPerPerson', 72000, 'monthly carpool cost is split');
    await page.locator('#commuteDays').fill('31');
    await saveAndReopen(page, 'QA 월 출퇴근', async () => {
      check(await page.locator('#fuel').inputValue() === 'diesel' && await page.locator('#commuteDays').inputValue() === '31', 'saved monthly plan restores fuel and nondefault workdays');
      await equals(page, '#costResult', 223200, 'restored month uses all 31 workdays');
    });
    for (const days of ['1.5', '0', '32', '']) {
      await page.locator('#commuteDays').fill(days);
      check(await page.locator('#fuelTripDetails').isHidden() && (await page.locator('#costResult').textContent()).includes('출근일'), 'invalid workdays clear previous monthly costs: ' + days);
    }
    await page.reload({waitUntil:'load'});
    check(await page.locator('#commuteDays').inputValue() === '' && await page.locator('#fuelTripDetails').isHidden(), 'a shared empty input stays empty');
    await open(page, fuelTripRoute + source + '&tripMode=commute&commuteDays=abc');
    check(await page.locator('#fuelTripDetails').isHidden(), 'malformed shared workdays cannot produce a quote');
    await page.locator('#commuteDays').fill('1');
    await equals(page, '#costResult', 7200, 'one workday is valid');
    await page.locator('#tripMode').selectOption('total');
    check(await page.locator('#commuteDays').isHidden() && !new URL(page.url()).searchParams.has('commuteDays'), 'leaving commute mode drops the monthly parameter');
    await equals(page, '#costResult', 3600, 'legacy direct distance is restored');
  });

  await scenario('fuel answers lead to a receipt measurement and preserve it in the fuel budget', async () => {
    await open(page, '/cars/kia/ray-tam-pe2/');
    await page.getByRole('link', {name:'주유 기록으로 내 차 연비 계산하기'}).click();
    await page.locator('#measuredMode').selectOption('receipt');
    await fill(page, {measuredDistance:600, measuredReceiptAmount:72000, measuredPrice:1800});
    check(await page.locator('#measuredEfficiencyValue').innerText() === '15 km/L', 'receipt example yields 15 km/L');
    await page.reload({waitUntil:'load'});
    check(await page.locator('#measuredReceiptAmount').inputValue() === '72000', 'receipt amount survives reload');
    await page.locator('#measuredCostLink').click();
    await page.waitForURL(url => url.pathname === fuelTripRoute && url.searchParams.get('efficiency') === '15');
    await page.waitForLoadState('load');
    await equals(page, '#costResult', 72000, 'receipt budget uses the measurement and the receipt price');
    await page.getByRole('link', {name:'주유 영수증으로 내 연비 계산'}).click();
    check(await page.locator('h1').innerText() === '연비 계산기', 'fuel budget links back to the measurement tool');
  });

  await scenario('new car tax table leads to a matching editable estimate', async () => {
    await open(page, '/tools/car-tax/');
    await page.getByRole('link', {name:'배기량별 세액 보기'}).click();
    const example = page.getByRole('row').filter({has:page.getByRole('link', {name:'2,497cc 자동차세 계산'})});
    const expected = number(await example.locator('td').first().innerText());
    await example.getByRole('link').click();
    await page.waitForURL(url => url.searchParams.get('cc') === '2497' && url.hash === '#simpleCostForm');
    await page.waitForLoadState('load');
    check(await page.locator('#cc').inputValue() === '2497', 'tax table restores the selected displacement');
    await equals(page, '#costResult', expected, 'table annual total agrees with editable new-car results');
  });

  await scenario('tax payment dates are usable without scripts', async () => {
    const staticPage = await qaPage({javaScriptEnabled:false});
    try {
      await open(staticPage, '/tools/car-tax/');
      const schedule = staticPage.locator('#car-tax-payment-schedule');
      check(await schedule.isVisible(), 'tax schedule renders without JavaScript');
      const dates = await schedule.locator('..').textContent();
      check(['6월 16일','6월 30일','12월 16일','12월 31일'].every(date => dates.includes(date)), 'both statutory payment windows are visible');
      check(await staticPage.getByRole('link',{name:'위택스에서 지방세 조회·납부'}).getAttribute('href') === 'https://www.wetax.go.kr/', 'tax schedule links to official payment lookup');
    } finally {
      await staticPage.context().close();
    }
  });

  await scenario('the tax guide leads to refund guidance that works with scripts disabled', async () => {
    const staticPage = await qaPage({javaScriptEnabled:false, viewport:{width:375,height:812}});
    try {
      await open(staticPage, '/guide/car-tax-basics/');
      await staticPage.getByRole('link', {name:'연납 자동차세 환급 확인 방법'}).click();
      await staticPage.waitForURL(url => url.pathname === '/tools/car-tax/' && url.hash === '#car-tax-refund');
      const guide = staticPage.locator('.tax-refund');
      const disclosures = guide.locator('details');
      check(await disclosures.count() === 3, 'there is one disclosure for each refund situation');
      for (const details of await disclosures.all()) {
        const summary = details.locator('summary');
        await summary.focus();
        await summary.press('Enter');
        check(await details.evaluate(node => node.open), 'keyboard opens the refund instructions');
        check((await summary.boundingBox()).height >= 44, 'refund summary has a mobile touch target');
        await summary.press('Enter');
        check(await details.evaluate(node => !node.open), 'keyboard closes the refund instructions');
      }
      check(await guide.locator('a[href="https://www.wetax.go.kr/"]').isVisible(), 'official refund portal is available with the details closed');
      await disclosures.first().locator('summary').press('Enter');
      for (const viewport of viewports) {
        await staticPage.setViewportSize(viewport);
        check(await staticPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'expanded refund section fits at ' + viewport.width + 'px');
      }
      await staticPage.setViewportSize({width:390,height:844});
      await staticPage.locator('#car-tax-refund').evaluate(heading => {
        document.activeElement.blur();
        heading.scrollIntoView({block:'start',behavior:'instant'});
      });
      await staticPage.screenshot({path:path.join(output,'car-tax-refund-390.png')});
    } finally {
      await staticPage.context().close();
    }
  });

  await scenario('inspection dates, keyboard validation and private calendar download', async () => {
    await open(page, inspectionRoute);
    // The calendar action is available only while this fixture's deadline is still ahead.
    await page.clock.setFixedTime(new Date('2027-01-10T03:00:00Z'));
    const expiry = page.locator('#inspectionExpiry');
    const result = page.locator('#inspectionResult');
    const announce = page.locator('#inspectionAnnouncement');
    const calculate = page.locator('#inspectionForm button[type="submit"]');
    const calendar = page.locator('#inspectionCalendar');
    const originalUrl = page.url();
    const savedBefore = await page.evaluate(() => JSON.stringify([localStorage,sessionStorage]));
    check(await expiry.inputValue() === '' && await result.isHidden() && await calendar.isHidden(), 'inspection starts without a date, result or download');
    check(await expiry.getAttribute('name') === null, 'expiry is excluded from native form submission');
    await calculate.press('Enter');
    check(await result.isHidden() && await expiry.evaluate(input => input.validity.valueMissing && input.validationMessage.length > 0), 'keyboard submission of an empty date is rejected');
    const requests = [];
    const captureRequest = request => requests.push(request.url()+' '+(request.postData() || ''));
    page.on('request',captureRequest);
    try {
      await expiry.fill('2027-01-15');
      await calculate.press('Enter');
      check(await result.isVisible() && await calendar.isVisible(), 'keyboard calculation reveals dates and the calendar action');
      const start = await page.locator('#inspectionStart').getAttribute('datetime');
      const end = await page.locator('#inspectionEnd').getAttribute('datetime');
      check(start === '2026-10-17' && end === '2027-02-15', 'inspection window crosses both years correctly',{start,end});
      check((await announce.getAttribute('aria-live')) === 'polite' && (await announce.textContent()).trim().length > 0, 'calculation announces its result without relying on visual changes');
      const [download] = await Promise.all([page.waitForEvent('download'),calendar.click()]);
      const ics = fs.readFileSync(await download.path(),'utf8');
      check(download.suggestedFilename().endsWith('.ics') && ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'), 'downloads a complete CRLF iCalendar file',download.suggestedFilename());
      check(ics.includes('DTSTART;VALUE=DATE:20270215\r\n') && ics.includes('DTEND;VALUE=DATE:20270216\r\n'), 'calendar deadline is an all-day event with an exclusive next-day end');
      check(ics.includes('BEGIN:VALARM\r\n') && ics.includes('TRIGGER:-P7D\r\n'), 'calendar event has a seven-day reminder');
      await expiry.fill('2028-02-29');
      check(await result.isHidden() && await calendar.isHidden(), 'new input immediately hides the stale range and its download');
      await calculate.press('Enter');
      const leapEnd = await page.locator('#inspectionEnd').getAttribute('datetime');
      check(await result.isVisible() && leapEnd === '2028-03-31', 'leap day input calculates the correct following month',leapEnd);
      await expiry.fill('1899-12-31');
      await calculate.press('Enter');
      check(await result.isHidden() && await calendar.isHidden() && await expiry.evaluate(input => input.validity.rangeUnderflow), 'invalid range clears dates and cannot produce a calendar event');
      await expiry.fill('');
      check(await result.isHidden() && await calendar.isHidden(), 'clearing the input leaves no stale calculation');
      check(page.url() === originalUrl, 'calculation and download keep dates outside the URL',page.url());
      check(await page.evaluate(() => JSON.stringify([localStorage,sessionStorage])) === savedBefore, 'inspection dates do not modify browser storage');
      check(requests.every(request => !/2027-01-15|20270115|2028-02-29|20280229/.test(request)), 'inspection dates are not included in browser requests');
    } finally {
      page.off('request',captureRequest);
    }
  });

  await scenario('inspection overdue guidance uses Seoul dates and the last permitted day', async () => {
    const timedPage = await qaPage({timezoneId:'America/Los_Angeles'});
    try {
      // Seoul has just reached June 1 while UTC and the browser are still on May 31.
      await timedPage.clock.setFixedTime(new Date('2026-05-31T15:15:00Z'));
      await open(timedPage,inspectionRoute);
      const expiry = timedPage.locator('#inspectionExpiry');
      const submit = timedPage.locator('#inspectionForm button[type="submit"]');
      const timing = timedPage.locator('#inspectionTiming');
      const penalty = timedPage.locator('#inspectionPenaltyNote');
      const bands = [
        {expiry:'2026-05-01',days:0},
        {expiry:'2026-04-30',days:1},
        {expiry:'2026-04-01',days:30},
        {expiry:'2026-03-31',days:31},
        {expiry:'2026-01-06',days:115}
      ];
      for (const entry of bands) {
        await expiry.fill(entry.expiry);
        check(await timedPage.locator('#inspectionResult').isHidden(), 'changing the expiry clears the previous inspection status');
        await submit.press('Enter');
        const status = await timing.innerText();
        if (!entry.days) {
          check(/오늘/.test(status) && /마감|마지막/.test(status), 'inspection is still on time on the last permitted Seoul date',status);
          check(await timedPage.locator('#inspectionCalendar').isVisible(), 'deadline day still offers a calendar entry');
          check(await penalty.isHidden() || !/4\s*만\s*원|40,000\s*원/.test(await penalty.innerText()), 'the last permitted day carries no late fee');
          continue;
        }
        check(new RegExp('(?:^|[^0-9])'+entry.days+'\\s*일').test(status) && /지연|경과|지났|늦/.test(status), 'inspection reports '+entry.days+' overdue days',status);
        const rule = await penalty.innerText();
        check(await timedPage.locator('#inspectionCalendar').isHidden() && await timedPage.locator('#inspectionCalendarHelp').isHidden(), 'overdue periods have no expired calendar reminder');
        check(await timedPage.locator('#inspectionResult').getByRole('link',{name:'TS에서 검사 예약하기'}).isVisible(), 'overdue drivers can open the official reservation');
        if (entry.days <= 30) check(/4\s*만\s*원|40,000\s*원/.test(rule), 'first 30 days use the base inspection penalty',rule);
        else if (entry.days === 31) check(/3\s*일/.test(rule) && /2\s*만\s*원|20,000\s*원/.test(rule), 'day 31 shows the statutory increment rule',rule);
        else check(/60\s*만\s*원|600,000\s*원/.test(rule), 'day 115 reaches the maximum inspection penalty',rule);
      }
      await expiry.fill('2024-12-31');
      await submit.press('Enter');
      check(await expiry.getAttribute('min') === '2025-01-01' && await expiry.evaluate(input => input.validity.rangeUnderflow), 'historical expiry cannot use the current inspection rules');
      check(await timedPage.locator('#inspectionResult').isHidden() && await penalty.isHidden(), 'no previous penalty survives a historical date');
    } finally {
      await timedPage.context().close();
    }
  });

  await scenario('inspection fees and official handoffs are readable without scripts', async () => {
    const staticPage = await qaPage({javaScriptEnabled:false});
    try {
      await open(staticPage,inspectionRoute,{scripted:false});
      const content = await staticPage.locator('main').innerText();
      check(/90\s*일/.test(content) && /31\s*일/.test(content), 'inspection date rule remains readable with JavaScript disabled');
      check(content.includes('23,000') && /정기검사/.test(content) && /종합검사/.test(content), 'published fees distinguish periodic and comprehensive inspections without JavaScript');
      const penaltyGuide = staticPage.locator('#inspection-penalty');
      const checklist = staticPage.locator('#inspection-checklist');
      check(await penaltyGuide.isVisible() && await checklist.isVisible(), 'inspection penalty and visit checklist are available without JavaScript');
      const penaltyText = await staticPage.getByRole('region',{name:'자동차검사 과태료는 언제부터 붙나요?'}).innerText();
      const checklistText = await staticPage.getByRole('region',{name:'자동차검사 방문 준비물'}).innerText();
      check(/30\s*일/.test(penaltyText) && /115\s*일/.test(penaltyText) && /60\s*만\s*원|600,000\s*원/.test(penaltyText), 'static inspection penalty explains the first and maximum bands');
      check(/보험/.test(checklistText) && /전산/.test(checklistText), 'inspection checklist covers electronic confirmation of mandatory insurance');
      const sourceLinks = await staticPage.locator('main a[href^="https://"]').evaluateAll(links => links.map(link => link.href));
      check(sourceLinks.some(link => new URL(link).hostname.endsWith('kotsa.or.kr') && link.includes('faq')), 'static inspection guide links to the official TS guidance');
      check(sourceLinks.some(link => new URL(link).hostname === 'www.law.go.kr'), 'inspection guidance cites the legal basis without scripts');
      for (const url of [
        'https://www.cyberts.kr/is/pvi/pvi/readIsPviPrsecValidityInqireView.do',
        'https://www.cyberts.kr/cp/pvr/prm/readCpPvrPrsecResveMainView.do'
      ]) check(await staticPage.locator('main a[href="'+url+'"]:visible').count() >= 1, 'official inspection link remains visible without JavaScript',url);
      check(await staticPage.locator('#inspectionResult').isHidden(), 'no unofficial computed date is displayed without scripts');
    } finally {
      await staticPage.context().close();
    }
  });

  await scenario('measured efficiency and exact fuel-cost handoff',async()=>{
    await open(page,routes[0]);
    await measuredValues(page);
    check((await page.locator('#measuredEfficiencyValue').innerText())==='15 km/L','600km/40L yields 15 km/L');
    await equals(page,'#measuredCostPer100',12000,'measured 100km fuel cost');
    await equals(page,'#measuredRecordCost',72000,'measured record fuel cost');
    check(await page.locator('#measuredCostLink').isVisible(),'valid measurement enables handoff');
    await page.reload({waitUntil:'load'});
    check(await page.locator('#measuredDistance').inputValue()==='600'&&await page.locator('#measuredQuantity').inputValue()==='40'&&await page.locator('#measuredPrice').inputValue()==='1800','measurement query restores all entered values');
    await page.locator('#measuredCostLink').click();
    await page.waitForFunction(()=>document.querySelector('#distance')?.value==='600'&&document.querySelector('#efficiency')?.value==='15'&&document.querySelector('#unitPrice')?.value==='1800');
    check(new URL(page.url()).pathname==='/tools/fuel-cost/','measurement links to existing fuel tool');
    for(const [key,value]of [['distance','600'],['efficiency','15'],['unitPrice','1800']])check(new URL(page.url()).searchParams.get(key)===value,'fuel handoff URL '+key);
    await equals(page,'#costResult',72000,'fuel handoff result keeps its own price');
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>document.querySelector('#unitPrice')?.value==='1800');
    check(await page.locator('#distance').inputValue()==='600'&&await page.locator('#efficiency').inputValue()==='15','fuel handoff reload retains distance and efficiency');
    await equals(page,'#costResult',72000,'fuel handoff reload retains amount');
  });
  await scenario('explicit free measurements retain zero through saving and both existing cost tools',async()=>{
    for(const mode of ['fuel','electric']) {
      await open(page,routes[0]);
      await page.locator('#measuredMode').selectOption(mode);
      await fill(page,{measuredDistance:600,measuredQuantity:120,measuredPrice:0});
      check(await page.locator('#measuredEfficiencyValue').innerText()==='5 '+(mode==='electric'?'km/kWh':'km/L'),'free '+mode+' retains measured efficiency');
      await equals(page,'#measuredCostPer100',0,'free '+mode+' has zero 100km cost');
      await equals(page,'#measuredRecordCost',0,'free '+mode+' has zero interval cost');
      check(new URL(page.url()).searchParams.get('measured_price')==='0','free '+mode+' is explicit in its measurement URL');
      await saveAndReopen(page,'QA 무료 '+mode,async()=>{
        check(await page.locator('#measuredPrice').inputValue()==='0','saved free '+mode+' retains explicit zero');
        await equals(page,'#measuredRecordCost',0,'saved free '+mode+' recalculates zero');
      });
      await page.locator('#measuredCostLink').click();
      await page.waitForFunction(()=>document.querySelector('#unitPrice')?.value==='0'&&document.querySelector('#costResult')?.textContent==='0원');
      check(new URL(page.url()).searchParams.get('unitPrice')==='0','free '+mode+' handoff includes zero');
      check(new URL(page.url()).pathname===(mode==='electric'?routes[1]:'/tools/fuel-cost/'),'free '+mode+' uses the correct existing cost tool');
      await page.reload({waitUntil:'load'});
      await page.waitForFunction(()=>document.querySelector('#costResult')?.textContent==='0원');
      check(await page.locator('#unitPrice').inputValue()==='0','free '+mode+' survives receiving-tool reload and price fetch');
      await equals(page,'#costResult',0,'free '+mode+' receiving result stays zero');
    }
  });
  await scenario('measurement mode changes clear incompatible units and invalid stale results',async()=>{
    await open(page,routes[0]);await measuredValues(page);
    await page.locator('#measuredMode').selectOption('electric');
    check(await page.locator('#measuredQuantity').inputValue()===''&&await page.locator('#measuredPrice').inputValue()==='','switch to electricity clears quantity and price');
    check(await page.locator('#measuredDistance').inputValue()==='600','mode switch retains the distance');
    check(await page.locator('#measuredEfficiencyValue').innerText()==='—'&&await page.locator('#measuredCostLink').isHidden(),'mode switch clears stale result and handoff');
    check((await page.locator('#measuredQuantityLabel').innerText()).includes('kWh')&&await page.locator('#measuredFuelField').isHidden(),'electric mode displays electricity units only');
    await fill(page,{measuredQuantity:120,measuredPrice:300});
    check(await page.locator('#measuredEfficiencyValue').innerText()==='5 km/kWh','electric measurement computes 5km/kWh');
    await page.locator('#measuredCostLink').click();
    await page.waitForFunction(()=>document.querySelector('#distance')?.value==='600'&&document.querySelector('#efficiency')?.value==='5'&&document.querySelector('#unitPrice')?.value==='300');
    check(new URL(page.url()).pathname===routes[1],'electric measurement links to existing charging tool');
    await equals(page,'#costResult',36000,'electric handoff keeps measured efficiency and price');
    await open(page,routes[0]);await measuredValues(page);
    for(const [id,value]of [['measuredQuantity','0'],['measuredDistance','-1'],['measuredPrice','-1']]) {
      await measuredValues(page);await page.locator('#'+id).fill(value);
      check(await page.locator('#measuredEfficiencyValue').innerText()==='—'&&await page.locator('#measuredCostRows').isHidden()&&await page.locator('#measuredCostLink').isHidden(),'invalid '+id+' clears all previous results');
    }
    await measuredValues(page);await page.locator('#measuredPrice').fill('');
    check(await page.locator('#measuredEfficiencyValue').innerText()==='15 km/L'&&await page.locator('#measuredCostRows').isHidden(),'optional blank price retains efficiency only');
    await page.locator('#measuredPrice').fill('1800');await page.locator('#measuredFuel').selectOption('diesel');
    check(await page.locator('#measuredPrice').inputValue()===''&&await page.locator('#measuredCostRows').isHidden(),'fuel change clears the former fuel price');
    await open(page,routes[0]+'?measured_mode=unknown&measured_distance=600&measured_quantity=40&measured_price=1800');
    check(await page.locator('#measuredQuantity').inputValue()===''&&await page.locator('#measuredEfficiencyValue').innerText()==='—','unknown URL mode cannot reinterpret supplied units');
  });

  await scenario('EV session and mixed planner values, explicit zero and stale clearing',async()=>{
    await open(page,routes[1]);
    check(await page.locator('#charge_price').inputValue()===''&&await page.locator('#charge_slow_price').inputValue()===''&&await page.locator('#charge_fast_price').inputValue()==='','EV planner never invents a current unit price');
    await fill(page,{charge_kwh:40,charge_price:300});
    await equals(page,'#charge_session_cost',12000,'40kWh at 300 won yields 12000');
    check((await page.locator('#charge_session_status').innerText()).includes('12,000원'),'session status announces the computed amount');
    await chargeStatusPresentation(page,'charge_session_status',true,'valid session status');
    await page.locator('#charge_price').fill('');
    check(await page.locator('#charge_session_result').isHidden()&&await page.locator('#charge_session_cost').textContent()==='','blank session price clears the previous cost');
    check(!(await page.locator('#charge_session_status').innerText()).includes('12,000원'),'blank session price also clears its former spoken amount');
    await chargeStatusPresentation(page,'charge_session_status',false,'blank session status');
    await page.locator('#charge_price').fill('0');
    check(await page.locator('#charge_session_result').isVisible(),'explicit free session remains a valid result');
    await equals(page,'#charge_session_cost',0,'explicit zero price yields a free charge');
    await page.locator('#charge_price').fill('-1');
    check(await page.locator('#charge_session_result').isHidden(),'negative session price clears stale result');
    await fill(page,{charge_monthly_km:1000,charge_efficiency:5,charge_slow_price:200,charge_fast_price:400,charge_fast_share:25});
    await equals(page,'#charge_weighted_price',250,'mixed charging weighted rate');
    await equals(page,'#charge_monthly_cost',50000,'mixed monthly cost');
    await equals(page,'#charge_annual_cost',600000,'mixed annual cost');
    const mixedStatus=await page.locator('#charge_mixed_status').innerText();
    check(mixedStatus.includes('50,000원')&&mixedStatus.includes('600,000원')&&mixedStatus.includes('25%'),'mixed status announces both costs with the applied fast share');
    await chargeStatusPresentation(page,'charge_mixed_status',true,'valid mixed status');
    check((await page.locator('#charge_mixed_breakdown').innerText()).includes('200kWh'),'mixed planner uses energy, not charging time');
    await page.locator('#charge_fast_share').fill('0');await equals(page,'#charge_weighted_price',200,'zero fast share uses slow price');
    await page.locator('#charge_fast_share').fill('100');await equals(page,'#charge_weighted_price',400,'100 percent fast share uses fast price');
    await page.locator('#charge_fast_share').fill('101');
    check(await page.locator('#charge_mixed_result').isHidden()&&await page.locator('#charge_monthly_cost').textContent()==='','over-100 share clears previous result');
    await page.locator('#charge_fast_share').fill('25');await page.locator('#charge_efficiency').fill('0');
    check(await page.locator('#charge_mixed_result').isHidden(),'zero efficiency cannot produce a charge estimate');
    await page.locator('#charge_efficiency').fill('5');await page.locator('#charge_slow_price').fill('');
    check(await page.locator('#charge_mixed_result').isHidden(),'blank mixed price is not free charging');
    await fill(page,{charge_slow_price:0,charge_fast_price:0});
    check(await page.locator('#charge_mixed_result').isVisible(),'explicit zero mixed prices are valid');
    await equals(page,'#charge_annual_cost',0,'free mixed charging annual cost is zero');
    await fill(page,{charge_kwh:40,charge_price:300,charge_slow_price:200,charge_fast_price:400});
    await page.reload({waitUntil:'load'});
    check(await page.locator('#charge_price').inputValue()==='300'&&await page.locator('#charge_fast_share').inputValue()==='25','planner restores its own namespaced query');
    await equals(page,'#charge_session_cost',12000,'session survives reload');
    await equals(page,'#charge_annual_cost',600000,'mixed estimate survives reload');
  });

  await scenario('one charge can report a cost, a duration, or both, and restore a duration-only link', async () => {
    const sessionPage = await qaPage();
    try {
      // Capture this page's clipboard write without changing the operating system clipboard.
      await sessionPage.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: {async writeText(text) { window.testChargeLink = text; }}
      }));
      await open(sessionPage, routes[1] + '?charge_kwh=42&charge_price=300');
      const duration = sessionPage.locator('#charge_duration');
      const durationResult = sessionPage.locator('#charge_duration_result');
      const avgPower = sessionPage.locator('#charge_session_form #charge_avg_kw');
      check(await avgPower.inputValue() === '' && await durationResult.isHidden(), 'old EV URLs restore a cost without assuming charger power');
      await equals(sessionPage, '#charge_session_cost', 12600, 'old EV URL still yields the same session cost');
      await avgPower.fill('7');
      check(await durationResult.isVisible() && (await duration.innerText()).includes('6시간'), '42 kWh delivered at an average 7 kW takes six hours');
      await avgPower.fill('0');
      check(await durationResult.isHidden() && !(await duration.textContent()).trim(), 'zero power clears the stale duration');
      await equals(sessionPage, '#charge_session_cost', 12600, 'invalid power does not suppress a valid session cost');
      await avgPower.fill('28');
      await sessionPage.locator('#charge_price').fill('0');
      await equals(sessionPage, '#charge_session_cost', 0, 'a free charge still has an independent duration');
      check((await duration.innerText()).includes('1시간 30분'), '42 kWh at 28 kW yields one hour and thirty minutes');
      await sessionPage.locator('#charge_price').fill('');
      check(await sessionPage.locator('#charge_session_result').isHidden() && await durationResult.isVisible(), 'a missing tariff leaves only the duration visible');
      await sessionPage.locator('#charge_copy_link').click();
      await sessionPage.waitForFunction(() => Boolean(window.testChargeLink));
      const copied = new URL(await sessionPage.evaluate(() => window.testChargeLink));
      check(copied.origin === base && copied.pathname === routes[1] && copied.searchParams.get('charge_kwh') === '42'
        && copied.searchParams.get('charge_avg_kw') === '28' && !copied.searchParams.has('charge_price'), 'copied duration-only URL contains power and energy without a fabricated tariff');
      await open(sessionPage, copied.pathname + copied.search);
      check((await duration.innerText()).includes('1시간 30분') && await sessionPage.locator('#charge_session_result').isHidden(), 'opening the copied URL reproduces the time-only estimate');
      await saveAndReopen(sessionPage, 'QA 충전시간만', async () => {
        await sessionPage.waitForFunction(() => document.querySelector('[data-ev-charge-planner]')?.dataset.chargePlannerReady === 'true');
        check(await avgPower.inputValue() === '28' && (await duration.innerText()).includes('1시간 30분'), 'saved session restores the selected average power and duration');
        check(await sessionPage.locator('#charge_price').inputValue() === '' && await sessionPage.locator('#charge_session_result').isHidden(), 'reopening the saved time-only case preserves the empty tariff');
      });
      await sessionPage.locator('#charge_kwh').fill('0');
      check(await durationResult.isVisible() && (await duration.innerText()).includes('0분'), 'zero requested energy yields zero time with a valid power');
      await avgPower.fill('');
      check(await durationResult.isHidden() && await sessionPage.locator('#charge_copy_link').isDisabled(), 'clearing power and tariff leaves no stale result to copy');
    } finally {
      await sessionPage.context().close();
    }
  });

  await scenario('EV calculator navigation leads to contiguous usable calculators before explanatory content',async()=>{
    await open(page,routes[1]);
    const nav=page.getByRole('navigation',{name:'충전비 계산 방식',exact:true});
    const expected=['#charge_distance','#charge_session_form','#charge_mixed_form'];
    check(await nav.locator('a').count()===expected.length,'EV calculation nav contains exactly the three existing calculation modes');
    const structure=await page.evaluate(()=>{
      const selectors=['nav[aria-label="충전비 계산 방식"]','#charge_distance','#charge_session_form','#charge_mixed_form','section[data-reviewed-tool="ev-charge-cost"]','.utility-faq'];
      const elements=selectors.map(selector=>document.querySelector(selector));
      return {selectors,found:elements.map(Boolean),ordered:elements.every((element,index)=>element&&(index===0||Boolean(elements[index-1].compareDocumentPosition(element)&Node.DOCUMENT_POSITION_FOLLOWING))),nestedForms:document.querySelectorAll('form form').length};
    });
    check(structure.found.every(Boolean)&&structure.ordered,'EV distance, session and mixed calculators appear before method and FAQ sections',structure);
    check(structure.nestedForms===0,'the three EV calculators remain independent valid forms',structure.nestedForms);
    for(const href of expected) {
      const link=nav.locator('a[href="'+href+'"]');
      check(await link.count()===1,'EV nav has one link for '+href);
      await link.click();
      check(new URL(page.url()).hash===href,'EV nav opens '+href);
      check(await page.locator(href).isVisible(),'EV nav target '+href+' remains visible');
    }
    for(const id of ['charge_session_status','charge_mixed_status']) {
      const attrs=await page.locator('#'+id).evaluate(element=>({role:element.getAttribute('role'),live:element.getAttribute('aria-live'),atomic:element.getAttribute('aria-atomic')}));
      check(attrs.role==='status'&&attrs.live==='polite'&&attrs.atomic==='true',id+' is a single polite atomic result announcement',attrs);
    }
    check(await page.locator('#charge_session_cost').getAttribute('aria-live')==='off','the session amount output does not duplicate the dedicated spoken result');
    check(await page.locator('#charge_mixed_result dl dt').count()===3&&await page.locator('#charge_mixed_result dl dd').count()===3,'EV mixed numeric results have three semantic definition terms and values');
    await fill(page,{charge_kwh:40,charge_price:300});
    await page.locator('#charge_price').focus();
    await page.locator('#charge_price').fill('350');
    await equals(page,'#charge_session_cost',14000,'editing a session tariff changes its amount immediately');
    check((await page.locator('#charge_session_status').innerText()).includes('14,000원'),'session live message changes with the new amount');
    check(await page.locator('#charge_price').evaluate(element=>element===document.activeElement),'live recalculation preserves the edited field focus');
    await fill(page,{charge_monthly_km:1000,charge_efficiency:5,charge_slow_price:200,charge_fast_price:400,charge_fast_share:25});
    await page.locator('#charge_fast_share').fill('50');
    await equals(page,'#charge_monthly_cost',60000,'editing fast share updates the monthly cost');
    const text=await page.locator('#charge_mixed_status').innerText();
    check(text.includes('60,000원')&&text.includes('720,000원')&&text.includes('50%'),'mixed live message changes with its costs and condition');
    await page.locator('#charge_fast_price').fill('');
    const invalid=await page.locator('#charge_mixed_status').innerText();
    check(await page.locator('#charge_mixed_result').isHidden()&&!invalid.includes('720,000원'),'an invalid mixed tariff removes the old visible and spoken cost');
    await chargeStatusPresentation(page,'charge_mixed_status',false,'invalid mixed status');
  });

  await scenario('EV nonzero underflow inputs and shared URLs never become a free charging quote',async()=>{
    for(const raw of ['1e-999','-1e-999']) {
      await open(page,routes[1]);
      await fill(page,{charge_kwh:50,charge_price:300,charge_monthly_km:1000,charge_efficiency:5,charge_slow_price:200,charge_fast_share:0});
      await page.locator('#charge_price').fill(raw);
      check(await page.locator('#charge_session_result').isHidden()&&await page.locator('#charge_session_cost').textContent()==='','underflow session quote '+raw+' clears its previous amount');
      await page.locator('#charge_slow_price').fill(raw);
      check(await page.locator('#charge_mixed_result').isHidden()&&await page.locator('#charge_monthly_cost').textContent()==='','underflow mixed quote '+raw+' clears its previous amount');
      check(!new URL(page.url()).searchParams.has('charge_price')&&!new URL(page.url()).searchParams.has('charge_slow_price'),'underflow quotes '+raw+' are omitted from shared conditions');
      await open(page,routes[1]+'?charge_kwh=50&charge_price='+encodeURIComponent(raw)+'&charge_monthly_km=1000&charge_efficiency=5&charge_slow_price='+encodeURIComponent(raw)+'&charge_fast_share=0');
      check(await page.locator('#charge_price').inputValue()===''&&await page.locator('#charge_slow_price').inputValue()==='','underflow URL quotes '+raw+' restore as missing rather than zero');
      check(await page.locator('#charge_session_result').isHidden()&&await page.locator('#charge_mixed_result').isHidden(),'underflow URL quotes '+raw+' produce no cost estimate');
      check(await page.locator('#charge_copy_link').isDisabled(),'underflow URL alone cannot enable sharing a false free estimate');
    }
    await open(page,routes[1]+'?charge_kwh=50&charge_price=0&charge_monthly_km=1000&charge_efficiency=5&charge_slow_price=0&charge_fast_share=0');
    check(await page.locator('#charge_price').inputValue()==='0'&&await page.locator('#charge_slow_price').inputValue()==='0','an explicitly free URL retains both zeros');
    await equals(page,'#charge_session_cost',0,'explicitly free session remains valid after the safety check');
    await equals(page,'#charge_annual_cost',0,'explicitly free mixed charging remains valid after the safety check');
  });

  await scenario('single charging mode disables only the unused quote and restores both quotes when mixed again',async()=>{
    await open(page,routes[1]);
    await fill(page,{charge_monthly_km:1000,charge_efficiency:5,charge_slow_price:200,charge_fast_share:0});
    check(await page.locator('#charge_fast_price').isDisabled(),'all-slow disables the unused fast quote');
    check(!await page.locator('#charge_fast_price').evaluate(input=>input.required),'all-slow does not require a fast quote');
    check(await page.locator('#charge_fast_price').inputValue()==='','all-slow does not invent a zero fast quote');
    await equals(page,'#charge_monthly_cost',40000,'all-slow calculates without a fast quote');
    await equals(page,'#charge_annual_cost',480000,'all-slow annual cost excludes an unused quote');
    await page.locator('#charge_fast_share').fill('25');
    check(await page.locator('#charge_fast_price').isEnabled()&&await page.locator('#charge_fast_price').evaluate(input=>input.required),'mixed charging re-enables and requires the fast quote');
    check(await page.locator('#charge_mixed_result').isHidden(),'missing newly active quote clears the old cost');
    await page.locator('#charge_fast_price').fill('400');
    await equals(page,'#charge_monthly_cost',50000,'mixed charging uses both supplied quotes');
    await page.locator('#charge_fast_share').fill('0');
    check(await page.locator('#charge_fast_price').inputValue()==='400','disabling retains a previous fast quote');
    await saveAndReopen(page,'QA 완속만 사용',async()=>{
      check(await page.locator('#charge_fast_price').isDisabled(),'saved all-slow restores the disabled state');
      check(await page.locator('#charge_fast_price').inputValue()==='400','saved all-slow retains its unused quote for later changes');
      await equals(page,'#charge_monthly_cost',40000,'saved all-slow restores its current cost');
    });
    await page.locator('#charge_fast_share').fill('100');
    check(await page.locator('#charge_slow_price').isDisabled()&&!await page.locator('#charge_slow_price').evaluate(input=>input.required),'all-fast disables only the unused slow quote');
    check(await page.locator('#charge_slow_price').inputValue()==='200','all-fast retains its earlier slow quote');
    await equals(page,'#charge_monthly_cost',80000,'all-fast calculates from the active fast quote');
    await page.locator('#charge_fast_share').fill('25');
    check(await page.locator('#charge_slow_price').isEnabled()&&await page.locator('#charge_fast_price').isEnabled(),'returning to mixed charging restores both input controls');
    await equals(page,'#charge_monthly_cost',50000,'returning to mixed charging restores the two retained quotes');
    await page.locator('#charge_slow_price').fill('');
    check(await page.locator('#charge_mixed_result').isHidden(),'empty active slow quote never becomes free charging');
    await page.locator('#charge_fast_price').fill('0');
    await page.locator('#charge_fast_share').fill('100');
    await equals(page,'#charge_monthly_cost',0,'an explicitly free active fast quote is valid with no slow quote');
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>document.querySelector('#charge_fast_share')?.value==='100');
    check(await page.locator('#charge_slow_price').isDisabled()&&await page.locator('#charge_fast_price').inputValue()==='0','free all-fast reload retains its zero tariff and unused state');
    await equals(page,'#charge_annual_cost',0,'free all-fast annual estimate survives reload');
  });
  await scenario('loan results, zero rate, equal principal, stale clearing and URL reload',async()=>{
    await open(page,routes[2]);
    check(await page.locator('#loanAnnualRate').inputValue()==='','loan starts with no invented quote rate');
    await loanValues(page);await page.locator('#carInstallmentForm button[type="submit"]').click();
    await equals(page,'#loanTotalInterest',15025,'loan two-month total interest');
    await equals(page,'#loanPayment',507512,'loan first month');
    await equals(page,'#loanLastPayment',507513,'loan last month');
    await equals(page,'#loanTotalPayment',1015025,'loan principal plus total interest');
    check(await page.locator('#loanSchedule').isVisible()&&!await page.locator('#loanSchedule').evaluate(element=>element.open),'amortization table starts collapsed');
    await page.locator('#loanSchedule summary').click();
    check(await page.locator('#loanScheduleBody tr').count()===2,'loan table has one row per month');
    await equals(page,'#loanScheduleBody tr:last-child td:last-child',0,'loan ends with zero balance');
    await page.locator('#loanAnnualRate').fill('0');
    check(await page.locator('#loanMetrics').isHidden()&&await page.locator('#loanSchedule').isHidden(),'editing the quote clears old loan results');
    await page.locator('#carInstallmentForm button[type="submit"]').click();
    await equals(page,'#loanPayment',500000,'zero-rate first payment');
    await equals(page,'#loanTotalInterest',0,'zero-rate loan has no interest');
    await fill(page,{loanPrincipal:120000,loanAnnualRate:12,loanMonths:12});await page.locator('#loanMethod').selectOption('equal-principal');await page.locator('#carInstallmentForm button[type="submit"]').click();
    await equals(page,'#loanPayment',11200,'equal-principal first payment');
    await equals(page,'#loanLastPayment',10100,'equal-principal final payment');
    await equals(page,'#loanTotalInterest',7800,'equal-principal total interest');
    await page.reload({waitUntil:'load'});
    check(await page.locator('#loanPrincipal').inputValue()==='120000'&&await page.locator('#loanAnnualRate').inputValue()==='12'&&await page.locator('#loanMonths').inputValue()==='12'&&await page.locator('#loanMethod').inputValue()==='equal-principal','loan restores all four query values');
    await equals(page,'#loanTotalInterest',7800,'restored loan recalculates its own result');
    for(const [id,value]of [['loanPrincipal',''],['loanAnnualRate','-1'],['loanMonths','1.5']]) {
      await loanValues(page);await page.locator('#carInstallmentForm button[type="submit"]').click();await page.locator('#'+id).fill(value);await page.locator('#carInstallmentForm button[type="submit"]').click();
      check(await page.locator('#loanMetrics').isHidden()&&await page.locator('#loanSchedule').isHidden()&&await page.locator('#loanError').isVisible(),'invalid '+id+' clears numbers and identifies the error');
    }
    await loanValues(page,{loanPrincipal:0,loanAnnualRate:0,loanMonths:36});await page.locator('#carInstallmentForm button[type="submit"]').click();
    check((await page.locator('#loanStatus').innerText()).includes('상환할 차입금과 이자가 없습니다')&&await page.locator('#loanSchedule').isHidden(),'zero principal explicitly reports no borrowing');
    await equals(page,'#loanTotalPayment',0,'zero principal total is zero');
    await screenshot(page,'loan-zero-and-states-390.png');
  });

  await scenario('car price helper applies principal without changing quote or saved URL format', async () => {
    await open(page, routes[2]);
    await fill(page, {loanPrincipal:900000, loanAnnualRate:0, loanMonths:12});
    await page.locator('#carInstallmentForm button[type="submit"]').click();
    const helper = page.locator('#loanPrincipalHelper');
    check(!await helper.evaluate(element => element.open), 'optional principal helper starts collapsed');
    check(await page.locator('#loanVehiclePrice').isHidden(), 'collapsed helper input is hidden');
    await helper.locator('summary').click();
    const apply = page.locator('#loanApplyPrincipal');
    await fill(page, {loanVehiclePrice:35000000, loanDownPayment:35000001});
    await apply.click();
    check(await page.locator('#loanDownPayment').getAttribute('aria-invalid') === 'true', 'deposit greater than vehicle price is rejected');
    check(await page.locator('#loanPrincipal').inputValue() === '900000', 'invalid deposit leaves existing principal');
    await equals(page, '#loanPayment', 75000, 'invalid helper does not change the existing result');
    await page.locator('#loanDownPayment').fill('5000000');
    await apply.click();
    check(await page.locator('#loanPrincipal').inputValue() === '30000000', 'vehicle price minus deposit becomes the principal');
    const state = new URL(page.url()).searchParams;
    check(state.get('loan_principal') === '30000000' && state.get('loan_rate') === '0' && state.get('loan_months') === '12', 'helper updates the existing loan state format');
    check(!state.has('loanVehiclePrice') && !state.has('loanDownPayment'), 'helper fields stay out of the saved URL');
    await page.locator('#carInstallmentForm button[type="submit"]').click();
    await equals(page, '#loanPayment', 2500000, 'existing monthly calculator uses applied principal');
    await page.locator('#loanDownPayment').fill('0');
    await page.locator('#loanDownPayment').press('Enter');
    check(await page.locator('#loanPrincipal').inputValue() === '35000000', 'keyboard accepts a zero deposit');
    await page.locator('#loanDownPayment').fill('35000000');
    await apply.click();
    check(await page.locator('#loanPrincipal').inputValue() === '0', 'full initial payment sets principal to zero');
    await page.reload({waitUntil:'load'});
    await equals(page, '#loanTotalPayment', 0, 'existing URL restores zero principal');
  });

  await scenario('saved measured record opens the same current inputs',async()=>{
    await open(page,routes[0]);await measuredValues(page,{distance:750,quantity:50,price:2000});
    await saveAndReopen(page,'QA 측정 기록',async()=>{
      check(await page.locator('#measuredDistance').inputValue()==='750'&&await page.locator('#measuredQuantity').inputValue()==='50'&&await page.locator('#measuredPrice').inputValue()==='2000','saved measurement restores displayed inputs');
      check(await page.locator('#measuredEfficiencyValue').innerText()==='15 km/L','saved measurement restores its result');
    });
  });
  await scenario('saved EV session opens the same current inputs',async()=>{
    await open(page,routes[1]);await fill(page,{charge_kwh:60,charge_price:250});
    await saveAndReopen(page,'QA 충전 기록',async()=>{
      check(await page.locator('#charge_kwh').inputValue()==='60'&&await page.locator('#charge_price').inputValue()==='250','saved EV session restores displayed inputs');
      await equals(page,'#charge_session_cost',15000,'saved EV session restores its result');
    });
  });
  await scenario('saving a loan before submitting uses the currently visible values',async()=>{
    await open(page,routes[2]);await fill(page,{loanPrincipal:240000,loanAnnualRate:0,loanMonths:12});await page.locator('#loanMethod').selectOption('equal-principal');
    await saveAndReopen(page,'QA 새 할부 조건',async()=>{
      check(await page.locator('#loanPrincipal').inputValue()==='240000'&&await page.locator('#loanAnnualRate').inputValue()==='0'&&await page.locator('#loanMonths').inputValue()==='12'&&await page.locator('#loanMethod').inputValue()==='equal-principal','saved unsubmitted loan restores current visible fields');
      await equals(page,'#loanPayment',20000,'saved zero-rate loan restores its result');
      await equals(page,'#loanTotalInterest',0,'saved zero rate stays explicit');
    });
  });

  for(const raw of ['{invalid-json','{"version":1,"items":[{"id":"bad","label":"외부 주소","url":"https://evil.test/compare/"}]}'])await scenario('corrupt saved storage is isolated '+raw.slice(0,20),async()=>{
    const isolated=await qaPage();
    await isolated.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:storageKey,value:raw});
    const startErrors=errors.length;
    await open(isolated,routes[0]);
    const widget=await savedWidget(isolated);
    check(await widget.locator('[data-saved-list] a').count()===0,'corrupt storage never exposes an unsafe saved link');
    await measuredValues(isolated);
    check(await isolated.locator('#measuredEfficiencyValue').innerText()==='15 km/L','corrupt storage leaves local measurement usable');
    check(errors.length===startErrors,'corrupt storage produces no JavaScript crash');
    await isolated.close();
  });
  await scenario('blocked localStorage leaves calculation and feedback usable',async()=>{
    const blocked=await qaPage();
    await blocked.addInitScript(()=>Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('Storage blocked for QA','SecurityError');}}));
    const startErrors=errors.length;
    await open(blocked,routes[2]);await loanValues(blocked,{loanAnnualRate:0});await blocked.locator('#carInstallmentForm button[type="submit"]').click();
    await equals(blocked,'#loanPayment',500000,'storage-blocked loan still calculates');
    const widget=await savedWidget(blocked);await widget.locator('[data-save-condition]').click();
    await blocked.waitForFunction(()=>/저장하지 못|저장 공간/.test(document.querySelector('[data-saved-status]')?.textContent||''));
    check((await widget.locator('[data-saved-status]').innerText()).length>0,'blocked storage explains the save failure');
    check(errors.length===startErrors,'blocked storage produces no JavaScript crash');
    await blocked.close();
  });
} catch(error) {check(false,'QA execution',{message:error.stack||error.message});}
finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
check(errors.length===0,'no browser JavaScript errors',errors);
const report={build:root,routes:[...routes,fuelTripRoute,inspectionRoute],viewports,renders:renders.length,checks:checks.length,failures:failures.length,details:failures,screenshots:renders,errors};
fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({renders:report.renders,checks:report.checks,failures:report.failures,output,details:failures}));
if(failures.length)process.exitCode=1;
