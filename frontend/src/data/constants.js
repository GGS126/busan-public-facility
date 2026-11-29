// 부산광역시 전체 16개 구·군
export const BUSAN_DISTRICTS = [
  '강서구',
  '금정구',
  '기장군',
  '남구',
  '동구',
  '동래구',
  '부산진구',
  '북구',
  '사상구',
  '사하구',
  '서구',
  '수영구',
  '연제구',
  '영도구',
  '중구',
  '해운대구',
]

// 취소 및 미이용 환불 사유
export const CANCELLATION_OPTIONS = [
  {
    code: 'none',
    label: '선택 안 함',
  },
  {
    code: 'user_cancel',
    label: '사용자 취소',
  },
  {
    code: 'rain_same_day',
    label: '당일 우천',
  },
  {
    code: 'rain_unused',
    label: '우천으로 미이용',
  },
  {
    code: 'force_majeure_or_city_event',
    label: '천재지변·부산시 행사',
  },
]

// 취소 사유 코드 목록
export const CANCELLATION_REASONS =
  CANCELLATION_OPTIONS.map((option) => option.code)