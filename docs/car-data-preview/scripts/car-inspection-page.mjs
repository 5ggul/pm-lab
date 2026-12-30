const sources = {
  lookup: 'https://www.cyberts.kr/is/pvi/pvi/readIsPviPrsecValidityInqireView.do',
  reservation: 'https://www.cyberts.kr/cp/pvr/prm/readCpPvrPrsecResveMainView.do',
  fees: 'https://main.kotsa.or.kr/portal/contents.do?menuCode=01010102',
  faq: 'https://main.kotsa.or.kr/portal/bbs/faq_list.do?cateCode=C01&amp;menuCode=04010000',
  penalty: 'https://www.suwon.go.kr/sw-www/deptHome/dep_traffic/traffic05/traffic05-03/traffic05-03-01.jsp',
  documents: 'https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&amp;lsJoLnkSeq=1031055429',
  periodicLaw: 'https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1032816139',
  comprehensiveLaw: 'https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1031055443'
};

export function renderCarInspectionPage() {
  return {
    schemaType: 'WebPage',
    title: '자동차검사 기간 조회·예약과 과태료 기준',
    description: '검사 유효기간 만료일을 입력하면 오늘 기준으로 남은 기간이나 지연 일수와 과태료 구간을 확인할 수 있습니다. 방문 준비물·검사 비용을 확인하고 TS에서 예약하세요.',
    content: `<section class="db-section car-inspection">
  <div class="db-shell">
    <div class="utility-grid">
      <div>
        <form id="inspectionForm" class="tool-panel" autocomplete="off">
          <h2>검사 가능 기간 계산</h2>
          <div class="utility-fields">
            <label for="inspectionExpiry">검사 유효기간 만료일
              <input id="inspectionExpiry" type="date" min="2025-01-01" max="9998-12-31" aria-describedby="inspectionExpiryHelp" required>
            </label>
            <p id="inspectionExpiryHelp" class="notice">안내문의 검사 유효기간 만료일을 입력하세요. 2025년 이후 만료일을 지원하며 입력한 날짜는 이 브라우저에서만 사용합니다.</p>
          </div>
          <button class="utility-button" type="submit" disabled>검사 기간 계산</button>
          <a class="inspection-date-lookup" href="${sources.lookup}">만료일 모르면 TS에서 조회</a>
          <noscript><p class="notice">계산 기능은 자바스크립트를 켜면 사용할 수 있습니다. 아래 계산 기준이나 TS 공식 조회를 이용할 수 있습니다.</p></noscript>
        </form>
        <p id="inspectionAnnouncement" class="inspection-sr-only" aria-live="polite" aria-atomic="true"></p>
        <section id="inspectionResult" class="tool-panel utility-result inspection-result" aria-labelledby="inspectionResultTitle" hidden>
          <h2 id="inspectionResultTitle">내 검사 일정</h2>
          <p id="inspectionTiming" class="inspection-timing" hidden></p>
          <p id="inspectionPenaltyNote" hidden></p>
          <dl class="inspection-dates">
            <div><dt>검사받을 수 있는 첫날</dt><dd><time id="inspectionStart"></time></dd></div>
            <div><dt>검사받을 수 있는 마지막 날</dt><dd><time id="inspectionEnd"></time></dd></div>
          </dl>
          <p class="notice">일반 기간 기준입니다. 검사소 휴무일과 예약 가능일은 사이버검사소에서 확인하세요.</p>
          <button id="inspectionCalendar" class="utility-button" type="button">마지막 날 캘린더에 저장</button>
          <p id="inspectionCalendarHelp" class="notice">7일 전 알림이 포함된 일정 파일(.ics)을 받습니다. 캘린더 앱에서 파일을 열어 등록하세요.</p>
          <a class="inspection-source" href="${sources.reservation}">TS에서 검사 예약하기</a>
        </section>
      </div>
      <section class="tool-panel inspection-lookup" aria-labelledby="inspectionLookupTitle">
        <h2 id="inspectionLookupTitle">내 차 검사 기간 조회·예약</h2>
        <p>만료일을 모르면 사이버검사소에서 내 차를 조회하세요. 검사 종류와 방문 가능한 날짜를 확인한 뒤 예약할 수 있습니다.</p>
        <nav class="utility-links inspection-official-links" aria-label="TS 공식 자동차 검사 서비스">
          <a href="${sources.lookup}">TS에서 내 차 검사 기간 조회</a>
          <a href="${sources.reservation}">TS 자동차 검사 예약</a>
        </nav>
        <nav class="utility-links inspection-page-links" aria-label="자동차검사 안내 바로가기">
          <a href="#inspection-penalty">검사 지연 과태료</a>
          <a href="#inspection-checklist">방문 준비물</a>
          <a href="#inspectionFeesTitle">검사 비용</a>
        </nav>
      </section>
    </div>
  </div>
</section>
<section class="db-section car-inspection" data-reviewed-tool="car-inspection">
  <div class="db-shell">
    <div class="utility-reading">
      <div class="inspection-reference" role="region" aria-labelledby="inspection-penalty">
        <h2 id="inspection-penalty">자동차검사 과태료는 언제부터 붙나요?</h2>
        <p>검사 가능 기간의 <strong>마지막 날 다음 날</strong>이 지연 1일째입니다. 안내문에 적힌 유효기간 만료일과 구분해서 보세요.</p>
        <dl class="inspection-penalty-bands">
          <div><dt>지연 1~30일</dt><dd>4만 원</dd></div>
          <div><dt>31~114일</dt><dd>4만 원에 31일째부터 3일 초과마다 2만 원 가산</dd></div>
          <div><dt>115일 이상</dt><dd>60만 원</dd></div>
        </dl>
        <p class="notice">일반 정기·종합검사를 받지 않았을 때의 기준입니다. 이미 검사를 받았다면 오늘까지의 경과 일수를 적용하지 않습니다. 유예·연장이나 개별 통지가 있으면 안내받은 기한과 관할 지자체 고지액을 확인하세요.</p>
        <a class="inspection-source" href="${sources.penalty}">공식 과태료 부과 기준 보기</a>
      </div>
      <div class="inspection-reference" role="region" aria-labelledby="inspection-checklist">
        <h2 id="inspection-checklist">자동차검사 방문 준비물</h2>
        <ul>
          <li><strong>검사받을 차량</strong>을 예약한 검사소로 가져가세요.</li>
          <li><strong>의무보험 가입증명서</strong>는 검사소에서 가입 여부를 전산으로 확인하면 제출을 생략할 수 있습니다. 전산 확인이 어려우면 증명서가 필요합니다.</li>
          <li>일반 승용차 정기·종합검사의 법정 구비서류에 자동차등록증 원본은 포함되지 않습니다. 특수장비 장착 차량은 해당 검사소에 추가 서류를 확인하세요.</li>
        </ul>
        <nav class="utility-links inspection-source-links" aria-label="검사 구비서류 근거">
          <a href="${sources.periodicLaw}">정기검사 구비서류</a>
          <a href="${sources.documents}">종합검사 구비서류</a>
        </nav>
      </div>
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
