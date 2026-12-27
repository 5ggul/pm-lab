import '../assets/cost-math.js';

export function renderCarTaxCapacityExamples(taxYear) {
  const registration = `${taxYear}-01`;
  const {annualTax, roundedTax} = globalThis.CAR_COST_MATH;
  const won = amount => amount.toLocaleString('ko-KR') + '원';
  const rows = [998, 1598, 1999, 2497, 2999, 3470].map(cc => {
    const tax = roundedTax(annualTax(cc, false, registration, taxYear));
    const capacity = cc.toLocaleString('ko-KR') + 'cc';
    const href = `?taxFuel=engine&amp;cc=${cc}&amp;registration=${registration}#simpleCostForm`;
    return `<tr>
      <th scope="row"><a href="${href}" aria-label="${capacity} 자동차세 계산">${capacity}</a></th>
      <td><strong>${won(tax.total)}</strong></td><td>${won(tax.auto)}</td><td>${won(tax.education)}</td>
    </tr>`;
  });
  return `<div class="utility-reading tax-capacity">
  <h2 id="car-tax-by-capacity">배기량별 자동차세</h2>
  <p>자동차등록증의 실제 배기량으로 확인하세요. 배기량을 누르면 계산기에서 내 차의 차령기산 참고월을 바꿀 수 있습니다.</p>
  <div class="tax-capacity-scroll"><table aria-labelledby="car-tax-by-capacity">
    <caption>${taxYear}년 비영업용 승용차 · 신차 기준 연간 세액</caption>
    <thead><tr><th scope="col">배기량</th><th scope="col">연간 합계</th><th scope="col">본세</th><th scope="col">지방교육세</th></tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table></div>
  <p class="notice">연납 공제와 개별 감면, 연중 등록에 따른 일할계산은 제외했습니다.</p>
</div>`;
}

export function renderCarTaxPaymentSchedule() {
  return `<div class="utility-reading">
  <h2 id="car-tax-payment-schedule">자동차세 납부기간</h2>
  <ul>
    <li><strong>1기분은 6월 16일부터 6월 30일까지</strong>입니다. 일반 정기분은 1~6월분을 6월 1일 현재 소유자에게 부과합니다.</li>
    <li><strong>2기분은 12월 16일부터 12월 31일까지</strong>입니다. 일반 정기분은 7~12월분을 12월 1일 현재 소유자에게 부과합니다.</li>
  </ul>
  <p>연세액이 10만 원 이하이면 6월에 한 번에 부과될 수 있습니다. 연납하거나 차량을 이전·말소 등록한 경우에는 고지 시기와 금액이 달라질 수 있습니다.</p>
  <p>마지막 날이 토요일·일요일·공휴일이면 법정 기한이 연장될 수 있습니다. 이번에 납부할 금액과 기한은 위택스의 지방세 고지 내역이나 관할 지자체 고지서에서 확인하세요.</p>
  <div class="utility-links tax-guide-links">
    <a href="https://www.wetax.go.kr/">위택스에서 지방세 조회·납부</a>
    <a href="https://law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&amp;lsJoLnkSeq=1021848893">지방세법 제128조 납기와 징수방법</a>
    <a href="https://law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&amp;lsJoLnkSeq=1019230293">지방세기본법 제24조 기한의 특례</a>
  </div>
</div>`;
}

export function renderCarTaxRefundGuide() {
  return `<div class="utility-reading tax-refund">
  <h2 id="car-tax-refund">차를 팔거나 폐차한 뒤 자동차세 환급받기</h2>
  <p>자동차세를 미리 냈다면 남은 기간에 해당하는 세금을 돌려받을 수 있습니다. 내 상황을 선택하세요.</p>
  <details>
    <summary>자동차세를 연납한 뒤 차를 팔았어요</summary>
    <p>예를 들어 7월 10일에 명의이전 등록을 마쳤다면 일반적으로 매도인은 7월 9일까지 자동차세를 부담합니다. 7월 10일부터의 연납분이 환급 대상입니다.</p>
    <p>매도인이 연세액 납부승계에 동의해 매수인이 납부한 것으로 처리됐다면, 승계한 금액은 매도인에게 환급되지 않습니다.</p>
  </details>
  <details>
    <summary>자동차세를 연납한 뒤 폐차했어요</summary>
    <p>자동차등록원부에서 말소등록일을 확인하세요. 7월 10일에 말소등록을 마쳤다면 기존 차주는 7월 10일까지 자동차세를 부담하고, 7월 11일부터의 연납분이 환급 대상입니다.</p>
  </details>
  <details>
    <summary>정기분만 냈거나 연납했는지 모르겠어요</summary>
    <p>고지서나 위택스 납부내역에서 자동차세를 어느 기간까지 냈는지 확인하세요. 소유했던 기간의 세금이 아직 청구되지 않았다면 이전·말소 후에도 고지서를 받을 수 있습니다.</p>
  </details>
  <p>위택스에 로그인해 ‘환급’ 메뉴의 ‘환급금 신청’에서 금액을 확인하고 본인 명의 계좌로 신청하세요. 조회되지 않으면 자동차세를 부과한 시·군·구 세무부서에 정산 여부를 문의하세요.</p>
  <div class="utility-links tax-guide-links">
    <a href="https://www.wetax.go.kr/">위택스에서 지방세 환급금 조회·신청</a>
    <a href="https://news.seoul.go.kr/gov/archives/200212">서울시 자동차세 안내</a>
    <a href="https://m.geumcheon.go.kr/portal/cvplMngView.do?key=149&amp;tnCvplMngNumber=803">연세액 납부승계 동의서 안내</a>
  </div>
</div>`;
}
