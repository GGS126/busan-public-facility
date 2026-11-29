// 테스트용 예시 URL 판별
export function isExampleUrl(url) {
  if (typeof url !== 'string' || !url.trim()) {
    return false
  }

  try {
    const hostname = new URL(url).hostname.toLowerCase()

    return (
      hostname === 'example.com' ||
      hostname.endsWith('.example.com')
    )
  } catch {
    return false
  }
}

// 테스트용 가상 출처 판별
export function isTestSource(source) {
  return (
    source?.license === '가상 데이터' ||
    isExampleUrl(source?.url)
  )
}

// 백엔드 테스트용 가상 데이터 판별
export function isVirtualFacility(...records) {
  return records.some((record) => {
    if (!record) {
      return false
    }

    return (
      isExampleUrl(record.booking_url) ||
      isExampleUrl(record.bookingUrl) ||
      (
        Array.isArray(record.sources) &&
        record.sources.length > 0 &&
        record.sources.every(isTestSource)
      )
    )
  })
}

// 프론트엔드 개발용 Mock 데이터 판별
export function isMockFacility(...records) {
  return records.some(
    (record) => record?.isTestData === true
  )
}