const sources = {
  lookup: 'https://www.cyberts.kr/is/pvi/pvi/readIsPviPrsecValidityInqireView.do',
  reservation: 'https://www.cyberts.kr/cp/pvr/prm/readCpPvrPrsecResveMainView.do',
  fees: 'https://main.kotsa.or.kr/portal/contents.do?menuCode=01010102',
  faq: 'https://main.kotsa.or.kr/portal/bbs/faq_list.do?cateCode=C01&amp;menuCode=04010000',
  periodicLaw: 'https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1032816139',
  comprehensiveLaw: 'https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1031055443'
};

export function renderCarInspectionPage() {
  return {
    schemaType: 'WebPage',
    title: '자동차 검사 기간 계산·조회·예약',
    description: '검사 만료일로 검사 가능 기간을 계산하세요. TS 공식 조회·예약과 정기·종합검사 수수료를 확인할 수 있습니다.',
    content: `<section class="db-section car-inspection">
  <div class="db-shell">
    <div class="utility-grid">
      <div>
        <form id="inspectionForm" class="tool-panel" autocomplete="off">
          <h2>검사 가능 기간 계산</h2>
          <div class="utility-fields">
            <label for="inspectionExpiry">검사 유효기간 만료일
              <input id="inspectionExpiry" type="date" min="1900-01-01" max="9998-12-31" aria-describedby="inspectionExpiryHelp" required>
            </label>
            <p id="inspectionExpiryHelp" class="notice">검사 안내문에 표시된 만료일을 입력하세요. 날짜는 브라우저에서만 처리합니다.</p>
          </div>
          <button class="utility-button" type="submit" disabled>검사 기간 계산</button>
          <a class="inspection-date-lookup" href="${sources.lookup}">만료일 모르면 TS에서 조회</a>
          <noscript><p class="notice">계산 기능은 자바스크립트를 켜면 사용할 수 있습니다. 아래 계산 기준이나 TS 공식 조회를 이용할 수 있습니다.</p></noscript>
        </form>
        <p id="inspectionAnnouncement" class="inspection-sr-only" aria-live="polite" aria-atomic="true"></p>
        <section id="inspectionResult" class="tool-panel utility-result inspection-result" aria-labelledby="inspectionResultTitle" hidden>
          <h2 id="inspectionResultTitle">법정 검사 기간</h2>
          <dl class="inspection-dates">
            <div><dt>검사받을 수 있는 첫날</dt><dd><time id="inspectionStart"></time></dd></div>
            <div><dt>검사받을 수 있는 마지막 날</dt><dd><time id="inspectionEnd"></time></dd></div>
          </dl>
          <p class="notice">일반 기간 기준입니다. 검사소 휴무일과 예약 가능일은 사이버검사소에서 확인하세요.</p>
          <button id="inspectionCalendar" class="utility-button" type="button">마지막 날 캘린더에 저장</button>
          <p class="notice">7일 전 알림이 포함된 일정 파일(.ics)을 받습니다. 캘린더 앱에서 파일을 열어 등록하세요. 실제 예약은 TS에서 진행합니다.</p>
        </section>
      </div>
      <section class="tool-panel inspection-lookup" aria-labelledby="inspectionLookupTitle">
        <h2 id="inspectionLookupTitle">내 차 검사 기간 조회·예약</h2>
        <p>만료일을 모르면 사이버검사소에서 내 차를 조회하세요. 검사 종류와 방문 가능한 날짜를 확인한 뒤 예약할 수 있습니다.</p>
        <nav class="utility-links inspection-official-links" aria-label="TS 공식 자동차 검사 서비스">
          <a href="${sources.lookup}">TS에서 내 차 검사 기간 조회</a>
          <a href="${sources.reservation}">TS 자동차 검사 예약</a>
        </nav>
      </section>
    </div>
  </div>
</section>
<section class="db-section car-inspection" data-reviewed-tool="car-inspection">
  <div class="db-shell">
    <div class="utility-reading">
      <h2>자동차 검사 기간 계산 기준과 예시</h2>
      <p data-calculation-formula="inspection-window">자동차 정기검사와 종합검사의 일반 검사 기간은 검사 유효기간 만료일 <strong>90일 전</strong>부터 <strong>31일 후</strong>까지입니다. 첫날과 마지막 날을 포함합니다.</p>
      <p data-calculation-example="inspection-window">만료일이 <time datetime="2027-01-15">2027-01-15</time>라면 <time datetime="2026-10-17">2026-10-17</time>부터 <time datetime="2027-02-15">2027-02-15</time>까지 검사받을 수 있습니다.</p>
      <p class="notice" data-calculation-limits="inspection-window">기간 연장이나 유예를 받았다면 변경된 만료일을 입력하세요. 만료일이 지난 뒤 소유권이 바뀐 차량의 정기검사에는 이전등록일부터 31일 이내라는 별도 기준이 적용됩니다. 해당하거나 재검사를 받는 경우에는 안내문과 <a href="${sources.lookup}">공식 조회</a>를 확인하세요.</p>
      <nav class="utility-links inspection-source-links" aria-label="자동차 검사 기간 법령">
        <a href="${sources.periodicLaw}">자동차관리법 시행규칙 제77조</a>
        <a href="${sources.comprehensiveLaw}">자동차종합검사규칙 제9조</a>
      </nav>
      <div class="inspection-fees">
        <h2 id="inspectionFeesTitle">자동차 정기검사·종합검사 비용</h2>
        <p id="inspectionFeeNote">한국교통안전공단 검사소 기준입니다. 부가세가 포함되며, 지정 민간검사소의 수수료는 다를 수 있습니다.</p>
        <div class="inspection-fee-scroll" role="region" aria-labelledby="inspectionFeesTitle" tabindex="0">
          <table class="inspection-fee-table" aria-describedby="inspectionFeeNote">
            <caption class="inspection-sr-only">공단 자동차 검사 수수료</caption>
            <thead><tr><th scope="col">검사 구분</th><th scope="col">경형</th><th scope="col">소형</th><th scope="col">중형</th><th scope="col">대형</th></tr></thead>
            <tbody>
              <tr><th scope="row">정기검사</th><td>17,000원</td><td>23,000원</td><td>26,500원</td><td>29,000원</td></tr>
              <tr><th scope="row">종합검사 · 부하</th><td>48,000원</td><td>54,000원</td><td>56,000원</td><td>65,000원</td></tr>
              <tr><th scope="row">종합검사 · 무부하</th><td>34,000원</td><td>39,000원</td><td>45,000원</td><td>49,000원</td></tr>
              <tr><th scope="row">종합검사 · 배출면제</th><td>15,000원</td><td>20,000원</td><td>24,000원</td><td>26,000원</td></tr>
            </tbody>
          </table>
        </div>
        <p class="notice">공단은 승용자동차에 소형 수수료를 적용한다고 안내합니다. 방문 전 검사 종류와 적용 금액, 감면 여부를 확인하세요.</p>
        <nav class="utility-links inspection-source-links" aria-label="공단 수수료·검사 안내">
          <a href="${sources.fees}">TS 공단 검사 수수료 원문</a>
          <a href="${sources.faq}">TS 자동차검사 자주 묻는 질문</a>
        </nav>
      </div>
      <nav class="utility-links inspection-related-links" aria-label="관련 차량 도구">
        <a href="../car-tax/">자동차세 계산기</a>
        <a href="../../recalls/">자동차 리콜·무상수리 확인</a>
      </nav>
    </div>
  </div>
</section>`,
    faqs: [
      ['자동차 검사 유효기간 만료일은 어디서 확인하나요?', '검사 안내문이나 한국교통안전공단 사이버검사소의 검사유효기간조회에서 내 차의 날짜를 확인하세요.'],
      ['만료일과 검사받을 수 있는 마지막 날이 같은가요?', '일반 정기검사와 종합검사는 만료일을 기준으로 90일 전부터 31일 후까지 받을 수 있습니다. 검사 안내문과 공식 조회 결과에 표시된 기간을 우선 확인하세요.'],
      ['캘린더에 저장하면 검사 예약도 되나요?', '캘린더 파일은 기한을 기억하기 위한 일정입니다. 방문 날짜와 검사소는 TS 사이버검사소의 예약 화면에서 선택하세요.']
    ],
    scripts: [{src: 'car-inspection.js', type: 'module'}]
  };
}
