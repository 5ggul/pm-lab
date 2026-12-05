const earliestExpiry = '1900-01-01';
const latestExpiry = '9998-12-31';
const dayInMilliseconds = 86_400_000;
const displayDate = new Intl.DateTimeFormat('ko-KR', {dateStyle: 'long', timeZone: 'UTC'});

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
  const calendar = document.getElementById('inspectionCalendar');
  const submit = form.querySelector('button[type="submit"]');
  if (!expiry || !result || !start || !end || !announcement || !calendar || !submit) return;

  let shownExpiry = '';
  function clearResult() {
    shownExpiry = '';
    result.hidden = true;
    announcement.textContent = '';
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
    const message = expiry.validity.valueMissing && !expiry.validity.badInput
      ? '검사 유효기간 만료일을 입력하세요.'
      : '검사 유효기간 만료일을 올바른 날짜로 입력하세요.';
    expiry.setCustomValidity(message);
    announcement.textContent = message;
  }
  expiry.addEventListener('input', onEdit);
  expiry.addEventListener('change', onEdit);
  expiry.addEventListener('invalid', invalidDate);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const period = calculateInspectionWindow(expiry.value);
    if (!period) {
      invalidDate();
      expiry.reportValidity();
      return;
    }
    shownExpiry = expiry.value;
    for (const [output, value] of [[start, period.start], [end, period.end]]) {
      output.dateTime = value;
      output.textContent = displayDate.format(dateOnly(value));
    }
    result.hidden = false;
    announcement.textContent = `검사 가능 기간은 ${start.textContent}부터 ${end.textContent}까지입니다.`;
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
