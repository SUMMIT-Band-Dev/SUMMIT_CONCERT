export function formatHomeDateRange(start: string, end: string): string {
  return start === end ? start : `${start} ~ ${end}`;
}

export function formatTicketDateRange(start: string, end: string, showTime: string): string {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const startLabel = datePattern.test(start) ? start.replaceAll("-", ".") : start;
  let dateLabel = startLabel;
  if (start !== end) {
    let endLabel = end;
    if (datePattern.test(end)) {
      endLabel = end.replaceAll("-", ".");
      if (datePattern.test(start) && start.slice(0, 4) === end.slice(0, 4)) endLabel = endLabel.slice(5);
    }
    dateLabel += ` ~ ${endLabel}`;
  }
  return showTime.trim() ? `${dateLabel} / ${showTime.trim()}` : dateLabel;
}

/**
 * 출연진 문구를 쉼표·줄바꿈 기준의 팀 이름 목록으로 나눈다.
 * 둘 이상으로 나뉘지 않는 자유 형식 문구는 null을 돌려주고, 화면이 문단 그대로 보여 준다.
 */
export function splitLineupNames(text: string): string[] | null {
  const names = text
    .split(/[,\n]+/)
    .map((name) => name.trim())
    .filter(Boolean);
  return names.length >= 2 ? names : null;
}

export function formatTimetableTabLabel(dayKey: string, dayLabel: string): string {
  const match = /^day(\d+)$/.exec(dayKey);
  return match ? `${Number(match[1])}일차 공연` : dayLabel;
}
