const earliestExpiry = '1900-01-01';
const latestExpiry = '9998-12-31';
const expandedWindowSince = '2025-01-01';
const dayInMilliseconds = 86_400_000;
const displayDate = new Intl.DateTimeFormat('ko-KR', {dateStyle: 'long', timeZone: 'UTC'});
const seoulDate = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul', calendar: 'gregory'
});

function dateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

function offsetDate(date, days) {
  return new Date(date.getTime() + days * dayInMilliseconds).toISOString().slice(0, 10);
}

export function calculateInspectionWindow(expiry) {
  const date = dateOnly(expiry);
  if (!date || expiry < earliestExpiry || expiry > latestExpiry) return null;
  // Both endpoint dates are included in the ordinary inspection window.
  return {start: offsetDate(date, -90), end: offsetDate(date, 31)};
}

// The form covers the current rules. The date-only arithmetic above is also
// used independently to construct calendar files for existing callers.
export function getInspectionTiming(expiry, now = new Date()) {
  const period = calculateInspectionWindow(expiry);
  if (!period || expiry < expandedWindowSince) return null;
  const today = dateOnly(seoulDate.format(now));
  const end = dateOnly(period.end);
  const daysLeft = (end - today) / dayInMilliseconds;
  // The 90-day opening rule was not yet in force in 2024. Around that
  // transition, refer to the owner's notice rather than backdating the rule.
  const start = period.start >= expandedWindowSince ? period.start : null;
  let timing;
  let penaltyNote = '';
  if (daysLeft < 0) {
    const overdue = -daysLeft;
    timing = `일반 검사 마감일이 ${overdue.toLocaleString('ko-KR')}일 지났습니다.`;
    if (overdue <= 30) {
      penaltyNote = '아직 검사받지 않았다면 과태료 기준은 4만 원입니다.';
    } else if (overdue < 115) {
      penaltyNote = '아직 검사받지 않았다면 4만 원에 31일째부터 3일 초과 시마다 2만 원이 더해지는 구간입니다.';
    } else {
      penaltyNote = '아직 검사받지 않았다면 과태료 상한인 60만 원 구간입니다.';
    }
  } else if (daysLeft === 0) {
    timing = '오늘이 검사받을 수 있는 마지막 날입니다.';
  } else if (start && today < dateOnly(start)) {
    const daysToStart = (dateOnly(start) - today) / dayInMilliseconds;
    timing = `검사 기간이 시작되기까지 ${daysToStart.toLocaleString('ko-KR')}일 남았습니다.`;
  } else if (!start) {
    timing = `검사 마감일까지 ${daysLeft}일 남았습니다. 검사 시작일은 당시 안내문에서 확인하세요.`;
  } else {
    timing = `검사 기간입니다. 마감일까지 ${daysLeft}일 남았습니다.`;
  }
  return {start, end: period.end, timing, penaltyNote};
}

export function createInspectionCalendar(expiry, createdAt = new Date()) {
  const period = calculateInspectionWindow(expiry);
  if (!period) return null;
  const deadline = period.end.replaceAll('-', '');
  const exclusiveEnd = offsetDate(dateOnly(period.end), 1).replaceAll('-', '');
  const stamp = createdAt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PeekMyCar//Vehicle Inspection//KO',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:car-inspection-' + deadline + '@peekmycar.com',
    'DTSTAMP:' + stamp,
    'DTSTART;VALUE=DATE:' + deadline,
    'DTEND;VALUE=DATE:' + exclusiveEnd,
    'SUMMARY:자동차 검사 마감일',
    'DESCRIPTION:TS 사이버검사소에서 일정 확인',
    'URL:https://www.cyberts.kr/',
    'BEGIN:VALARM',
    'TRIGGER:-P7D',
    'ACTION:DISPLAY',
    'DESCRIPTION:자동차 검사 마감 7일 전',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].join('\r\n');
}

function initCarInspection() {
  const form = document.getElementById('inspectionForm');
  if (!form || form.dataset.inspectionReady === 'true') return;
  const expiry = document.getElementById('inspectionExpiry');
  const result = document.getElementById('inspectionResult');
  const start = document.getElementById('inspectionStart');
  const end = document.getElementById('inspectionEnd');
  const announcement = document.getElementById('inspectionAnnouncement');
  const timing = document.getElementById('inspectionTiming');
  const penalty = document.getElementById('inspectionPenaltyNote');
  const calendar = document.getElementById('inspectionCalendar');
  const calendarHelp = document.getElementById('inspectionCalendarHelp');
  const submit = form.querySelector('button[type="submit"]');
  if (!expiry || !result || !start || !end || !announcement || !calendar || !submit) return;

  let shownExpiry = '';
  function clearResult() {
    shownExpiry = '';
    result.hidden = true;
    announcement.textContent = '';
    for (const output of [timing, penalty]) {
      if (output) {
        output.textContent = '';
        output.hidden = true;
      }
    }
    for (const output of [start, end]) {
      output.textContent = '';
      output.removeAttribute('datetime');
    }
  }
  function onEdit() {
    expiry.setCustomValidity('');
    clearResult();
  }
  function invalidDate() {
    clearResult();
    let message = '검사 유효기간 만료일을 올바른 날짜로 입력하세요.';
    if (expiry.validity.valueMissing && !expiry.validity.badInput) {
      message = '검사 유효기간 만료일을 입력하세요.';
    } else if (dateOnly(expiry.value) && expiry.value < expandedWindowSince) {
      message = '2025년 이전 만료일은 당시 검사 안내문이나 TS 사이버검사소에서 확인하세요.';
    }
    expiry.setCustomValidity(message);
    announcement.textContent = message;
  }
  expiry.addEventListener('input', onEdit);
  expiry.addEventListener('change', onEdit);
  expiry.addEventListener('invalid', invalidDate);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const period = getInspectionTiming(expiry.value);
    if (!period) {
      invalidDate();
      expiry.reportValidity();
      return;
    }
    calendar.hidden = Boolean(period.penaltyNote);
    if (calendarHelp) calendarHelp.hidden = calendar.hidden;
    shownExpiry = calendar.hidden ? '' : expiry.value;
    for (const [output, value] of [[start, period.start], [end, period.end]]) {
      if (value) {
        output.dateTime = value;
        output.textContent = displayDate.format(dateOnly(value));
      } else {
        output.removeAttribute('datetime');
        output.textContent = '당시 검사 안내문에서 확인';
      }
    }
    if (timing) {
      timing.textContent = period.timing;
      timing.hidden = false;
    }
    if (penalty) {
      penalty.textContent = period.penaltyNote;
      penalty.hidden = !period.penaltyNote;
    }
    result.hidden = false;
    const range = period.start
      ? `검사 가능 기간은 ${start.textContent}부터 ${end.textContent}까지입니다.`
      : `검사 마감일은 ${end.textContent}입니다. 시작일은 당시 검사 안내문에서 확인하세요.`;
    announcement.textContent = [range, period.timing, period.penaltyNote].filter(Boolean).join(' ');
  });
  calendar.addEventListener('click', () => {
    if (!shownExpiry || expiry.value !== shownExpiry) return;
    const content = createInspectionCalendar(shownExpiry);
    const download = document.createElement('a');
    let url;
    try {
      url = URL.createObjectURL(new Blob([content], {type: 'text/calendar;charset=utf-8'}));
      download.href = url;
      download.download = 'peekmycar-inspection.ics';
      document.body.append(download);
      download.click();
      announcement.textContent = '캘린더 파일 다운로드를 시작했습니다.';
    } catch {
      announcement.textContent = '캘린더 파일을 만들 수 없습니다. 표시된 마감일을 캘린더에 직접 추가하세요.';
    } finally {
      download.remove();
      if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });
  submit.disabled = false;
  form.dataset.inspectionReady = 'true';
}

if (typeof document !== 'undefined') initCarInspection();
