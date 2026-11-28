import { toMinutes } from './dateTime'

// 기존 import 방식과의 호환성 유지
export { toMinutes }

// 이용 종목에 해당하는 시간 정책 추출
function normalizeTimeOptions(value, sport) {
  const options = Array.isArray(value)
    ? value
    : value && typeof value === 'object'
      ? [value]
      : []

  return options.filter(
    (option) =>
      option &&
      typeof option === 'object' &&
      (!option.sport || option.sport === sport)
  )
}

// 검색 API와 상세 API의 시간 정책 필드 통합
function normalizeTimeOption(option) {
  return {
    ...option,
    selection:
      option.selection ??
      (
        option.selection_type === 'flexible_interval'
          ? 'flexible'
          : option.selection_type
      ),
    open_time:
      option.available_start_time ??
      option.open_time ??
      null,
    close_time:
      option.available_end_time ??
      option.close_time ??
      null,
  }
}

// 상세조회 및 검색 API의 시간 정책 통합
export function getTimeOptions(detail, facility, sport) {
  const detailOptions = normalizeTimeOptions(
    detail?.time_options,
    sport
  )

  const searchOptions = normalizeTimeOptions(
    facility?.time_options,
    sport
  )

  // 상세정보의 시간 정책을 우선 사용하되
  // 검색 결과에만 존재하는 시간 제한도 유지
  if (detailOptions.length > 0) {
    return detailOptions.map((option) => {
      const normalizedDetail = normalizeTimeOption(option)

      const searchOption = searchOptions.find(
        (item) =>
          normalizeTimeOption(item).selection ===
          normalizedDetail.selection
      )

      if (!searchOption) {
        return normalizedDetail
      }

      const normalizedSearch =
        normalizeTimeOption(searchOption)

      const mergedOption = {
        ...normalizedSearch,
        ...normalizedDetail,

        min_minutes:
          normalizedDetail.min_minutes ??
          normalizedSearch.min_minutes ??
          null,

        max_minutes:
          normalizedDetail.max_minutes ??
          normalizedSearch.max_minutes ??
          null,

        step_minutes:
          normalizedDetail.step_minutes ??
          normalizedSearch.step_minutes ??
          null,

        daily_limit_minutes:
          normalizedDetail.daily_limit_minutes ??
          normalizedSearch.daily_limit_minutes ??
          null,
      }

      // 검색 API에 명시된 시간 범위를 유지
      // null은 해당 시간 제한이 없음을 의미
      if (
        Object.hasOwn(
          normalizedSearch,
          'available_start_time'
        )
      ) {
        mergedOption.available_start_time =
          normalizedSearch.available_start_time
      }

      if (
        Object.hasOwn(
          normalizedSearch,
          'available_end_time'
        )
      ) {
        mergedOption.available_end_time =
          normalizedSearch.available_end_time
      }

      return normalizeTimeOption(mergedOption)
    })
  }

  // 상세정보의 시간 정책이 비어 있으면 검색 결과 사용
  return searchOptions.map(normalizeTimeOption)
}

// 휴장 및 이용시간 규정 충돌 확인
// 해당 정보는 검색 API 응답을 기준으로 판단
export function isBlockedFacility(facility) {
  return (
    facility?.closure?.is_closed === true ||
    facility?.slot_status === 'rule_conflict' ||
    facility?.time_check?.code === 'rule_conflict'
  )
}

// 시설별 이용시간 유효성 검증
export function isValidFacilityTime(
  detail,
  facility,
  sport,
  start,
  end
) {
  const startMinutes = toMinutes(start)
  const endMinutes = toMinutes(end)

  // 기본 시간 형식 및 시작·종료시간 검증
  if (
    startMinutes === null ||
    endMinutes === null ||
    startMinutes >= 1440 ||
    endMinutes <= startMinutes
  ) {
    return false
  }

  // 휴장 또는 규정 충돌 시설은 비교 제한
  if (isBlockedFacility(facility)) {
    return false
  }

  const options = getTimeOptions(
    detail,
    facility,
    sport
  )

  // 시간 정책이 없는 경우 기본 시간 검증만 수행
  // 실제 요금 계산 및 확인 필요 여부는 백엔드에서 판단
  if (options.length === 0) {
    return true
  }

  // 여러 시간 정책이 적용되는 경우 규정 충돌로 처리
  if (options.length > 1) {
    return false
  }

  const option = options[0]

  // 고정 예약 회차
  if (option.selection === 'fixed_slot') {
    return (
      Array.isArray(option.slots) &&
      option.slots.some(
        (slot) =>
          slot.start_time === start &&
          slot.end_time === end
      )
    )
  }

  // 자유시간 방식
  if (option.selection !== 'flexible') {
    return false
  }

  const duration = endMinutes - startMinutes

  // 검색 API의 이용 가능 시간 범위 검사
  // DB 시간 정책의 NULL은 해당 제한이 없음을 의미
  const hasSearchBounds =
    Object.hasOwn(option, 'available_start_time') ||
    Object.hasOwn(option, 'available_end_time')

  let minimumStart = 0
  let maximumEnd = 1440

  if (hasSearchBounds) {
    if (option.available_start_time != null) {
      minimumStart = toMinutes(
        option.available_start_time
      )
    }

    if (option.available_end_time != null) {
      maximumEnd = toMinutes(
        option.available_end_time
      )
    }
  } else if (
    option.open_time != null &&
    option.close_time != null
  ) {
    // 상세 API의 운영시간은 시작·종료시간이
    // 모두 존재하는 경우에만 검사
    minimumStart = toMinutes(option.open_time)
    maximumEnd = toMinutes(option.close_time)
  }

  if (
    minimumStart === null ||
    maximumEnd === null ||
    startMinutes < minimumStart ||
    endMinutes > maximumEnd
  ) {
    return false
  }

  // 시작시간 선택 간격 검사
  if (
    Number.isInteger(option.step_minutes) &&
    option.step_minutes > 0 &&
    (startMinutes - minimumStart) %
      option.step_minutes !== 0
  ) {
    return false
  }

  // 최소 이용시간 검사
  if (
    Number.isInteger(option.min_minutes) &&
    duration < option.min_minutes
  ) {
    return false
  }

  // 최대 이용시간 검사
  if (
    Number.isInteger(option.max_minutes) &&
    duration > option.max_minutes
  ) {
    return false
  }

  // 하루 이용시간 한도 검사
  // 현재 요청의 이용시간만 검사하며
  // 기존 예약 이력까지 확인하는 것은 아님
  if (
    Number.isInteger(option.daily_limit_minutes) &&
    duration > option.daily_limit_minutes
  ) {
    return false
  }

  // 허용 이용시간 검사
  if (
    Array.isArray(option.allowed_minutes) &&
    option.allowed_minutes.length > 0
  ) {
    return option.allowed_minutes.includes(duration)
  }

  return true
}