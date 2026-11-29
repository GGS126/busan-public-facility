// 한국 표준시(KST) 기준 오늘 날짜 반환
export function getToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)

  const year = parts.find(
    (part) => part.type === 'year'
  ).value

  const month = parts.find(
    (part) => part.type === 'month'
  ).value

  const day = parts.find(
    (part) => part.type === 'day'
  ).value

  return `${year}-${month}-${day}`
}

// 시간 문자열을 HH:MM 형식으로 정규화
export function normalizeTime(value) {
  if (typeof value !== 'string') {
    return ''
  }

  const match = /^(\d{1,2}):(\d{2})$/.exec(value)

  if (!match) {
    return ''
  }

  const hour = Number(match[1])
  const minute = Number(match[2])

  if (
    hour < 0 ||
    hour > 24 ||
    minute < 0 ||
    minute > 59 ||
    (hour === 24 && minute !== 0)
  ) {
    return ''
  }

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

// HH:MM 형식을 분 단위로 변환
export function toMinutes(time) {
  if (
    typeof time !== 'string' ||
    !/^\d{2}:\d{2}$/.test(time)
  ) {
    return null
  }

  const [hour, minute] = time.split(':').map(Number)

  if (
    hour > 24 ||
    minute > 59 ||
    (hour === 24 && minute !== 0)
  ) {
    return null
  }

  return hour * 60 + minute
}

// 30분 단위 이용시간 목록 생성
export const TIME_OPTIONS = Array.from(
  { length: 48 },
  (_, index) => {
    const hour = String(
      Math.floor(index / 2)
    ).padStart(2, '0')

    const minute =
      index % 2 === 0 ? '00' : '30'

    return `${hour}:${minute}`
  }
)

// 기존 목록에 없는 선택시간도 유지
export function withSelectedTime(time) {
  if (
    !time ||
    time === '24:00' ||
    TIME_OPTIONS.includes(time)
  ) {
    return TIME_OPTIONS
  }

  return [...TIME_OPTIONS, time].sort()
}