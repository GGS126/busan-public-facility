const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const dateHelpers = require('../src/data/dateTime.js');
const constants = require('../src/data/constants.js');
const testDataHelpers = require('../src/data/testData.js');

const app = fs.readFileSync(
  path.join(__dirname, '../src/App.jsx'),
  'utf8'
);

const timeModule = fs.readFileSync(
  path.join(__dirname, '../src/data/facilityTimeOptions.js'),
  'utf8'
);

const timeHelpers = new Function(
  'toMinutes',
  timeModule
    .replace(/^import[^\n]*\n/gm, '')
    .replace(/^export\s*\{[^}]*\}\s*;?/gm, '')
    .replace(/^export\s+/gm, '') +
  `
  return {
    toMinutes,
    getTimeOptions,
    isBlockedFacility,
    isValidFacilityTime,
  };
  `
)(dateHelpers.toMinutes);

function handler(name) {
  const start = app.search(
    new RegExp(`^  (?:async )?function ${name}\\(`, 'm')
  );

  assert.notEqual(start, -1, `Missing handler: ${name}`);

  const end = app.indexOf('\n  }', start);

  assert.notEqual(end, -1, `Missing handler end: ${name}`);

  return app.slice(start, end + '\n  }'.length);
}

function helper(name) {
  const start = app.search(
    new RegExp(`^function ${name}\\(`, 'm')
  );

  assert.notEqual(start, -1, `Missing helper: ${name}`);

  const end = app.indexOf('\n}', start);

  assert.notEqual(end, -1, `Missing helper end: ${name}`);

  return app.slice(start, end + '\n}'.length);
}

const fixedTimeOptions = [
  {
    sport: 'tennis',
    selection: 'fixed_slot',
    slots: [
      {
        start_time: '10:00',
        end_time: '12:00',
      },
    ],
  },
];

function detailResponse(timeOptions = fixedTimeOptions) {
  return {
    facility_id: 'facility',
    facility_name: '테스트 시설',
    time_options: timeOptions,
    booking_url: null,
  };
}

function fixture(settings = {}) {
  const state = {
    results: [],
    error: '',
    loading: false,
    scrolls: 0,
    fieldErrors: {},
    source: settings.source ?? 'direct',

    cancellationReason:
      settings.cancellationReason ?? 'none',

    cancelDate:
      settings.cancelDate ?? '',

    selectedIds:
      settings.selectedIds ?? ['facility'],

    facilityTimes:
      settings.facilityTimes ?? {
        facility: '10:00|12:00',
      },

    facilityDetails:
      settings.facilityDetails ?? {
        facility: detailResponse(),
      },

    detailLoading:
      settings.detailLoading ?? {},

    detailErrors:
      settings.detailErrors ?? {},
  };

  const pending = [];
  const detailPending = [];
  const timers = [];

  const create = new Function(
    'state',
    'pending',
    'detailPending',
    'timers',
    'settings',
    'timeHelpers',
    'constants',
    `
    const {
      toMinutes,
      getTimeOptions,
      isBlockedFacility,
      isValidFacilityTime,
    } = timeHelpers;

    const {
      BUSAN_DISTRICTS,
      CANCELLATION_REASONS,
    } = constants;

    let selectedIds = state.selectedIds;
    let facilityTimes = state.facilityTimes;
    let facilityDetails = state.facilityDetails;
    let detailLoading = state.detailLoading;
    let detailErrors = state.detailErrors;

    const sport = 'tennis';

    const districts = settings.districts ?? [];

    const date =
      settings.date ?? '2026-12-01';

    const getToday = () =>
      settings.today ?? '2026-11-28';

    const startTime =
      settings.startTime ?? '10:00';

    const endTime =
      settings.endTime ?? '12:00';

    const people =
      settings.people ?? '1';

    const discountTypes =
      settings.discountTypes ?? [];

    const eligibleCount =
      settings.eligibleCount ?? '0';

    const representativeEligible =
      settings.representativeEligible ?? false;

    const discountDetails =
      settings.discountDetails ?? {};

    const optionalLightingMinutes =
      settings.optionalLightingMinutes ?? '0';

    let cancellationReason =
      settings.cancellationReason ?? 'none';

    let cancelDate =
      settings.cancelDate ?? '';

    let source = state.source;

    const setSource = value => {
      source = value;
      state.source = value;
    };

    const options = {
      sports: [
        {
          code: 'tennis',
          label: '테니스',
        },
      ],

      districts: BUSAN_DISTRICTS,

      discount_types: [
        {
          code: 'multi_child',
          label: '다자녀 가정',
        },
        {
          code: 'disabled',
          label: '장애인',
        },
      ],
    };

    let searchResults =
      settings.searchResults ?? [
        {
          id: 'facility',
          facility_id: 'facility',
          name: '테스트 시설',
          sport: 'tennis',
        },
      ];

    const searchRequest = {
      current: 0,
    };

    const compareRequest = {
      current: 0,
    };

    const detailRequests = {
      current: {},
    };

    const noop = () => {};

    const setSearching = noop;
    const setSearched = noop;
    const setAlternatives = noop;
    const setError = noop;

    const validateConditions = () => '';

    function applyValue(previous, value) {
      return typeof value === 'function'
        ? value(previous)
        : value;
    }

    const setSearchResults = value => {
      searchResults = applyValue(
        searchResults,
        value
      );
    };

    const setSelectedIds = value => {
      selectedIds = applyValue(
        selectedIds,
        value
      );

      state.selectedIds = selectedIds;
    };

    const setFacilityTimes = value => {
      facilityTimes = applyValue(
        facilityTimes,
        value
      );

      state.facilityTimes = facilityTimes;
    };

    const setFacilityDetails = value => {
      facilityDetails = applyValue(
        facilityDetails,
        value
      );

      state.facilityDetails = facilityDetails;
    };

    const setDetailLoading = value => {
      detailLoading = applyValue(
        detailLoading,
        value
      );

      state.detailLoading = detailLoading;
    };

    const setDetailErrors = value => {
      detailErrors = applyValue(
        detailErrors,
        value
      );

      state.detailErrors = detailErrors;
    };

    const setResults = value => {
      state.results = value;
    };

    const setCompareError = value => {
      state.error = value;
    };

    const setLoading = value => {
      state.loading = value;
    };

    const setFieldErrors = value => {
      state.fieldErrors = applyValue(
        state.fieldErrors,
        value
      );
    };

    const setCancellationReason = value => {
      cancellationReason = value;
      state.cancellationReason = value;
    };

    const setCancelDate = value => {
      cancelDate = value;
      state.cancelDate = value;
    };

    const setTimeout = fn => {
      timers.push(fn);
    };

    const document = {
      getElementById: () => ({
        scrollIntoView: () => {
          state.scrolls++;
        },
      }),
    };

    const compareFacilities = request =>
      new Promise((resolve, reject) => {
        pending.push({
          resolve,
          reject,
          request,
        });
      });

    const getFacilityDetail = (id, date) =>
      new Promise((resolve, reject) => {
        detailPending.push({
          resolve,
          reject,
          id,
          date,
        });
      });

    ${[
      'isValidDate',
      'validateFacilityDetail',
      'normalizeFieldErrors',
      'getAPIErrorMessage',
    ].map(helper).join('\n')}

    ${[
      'resetComparison',
      'clearResult',
      'loadFacilityDetail',
      'toggleFacility',
      'retryFacilityDetail',
      'handleTimeChange',
      'buildDiscounts',
      'validateDiscountConditions',
      'clearCancellationErrors',
      'handleCancellationReasonChange',
      'handleCancelDateChange',
      'validateCancellationConditions',
      'buildCancellation',
      'handleCompare',
    ].map(handler).join('\n')}

    return {
      clearResult,
      toggleFacility,
      retryFacilityDetail,
      handleTimeChange,
      handleCancellationReasonChange,
      handleCancelDateChange,
      handleCompare,
      normalizeFieldErrors,
      getAPIErrorMessage,
    };
    `
  );

  return {
    state,
    pending,
    detailPending,
    timers,

    ...create(
      state,
      pending,
      detailPending,
      timers,
      settings,
      timeHelpers,
      constants
    ),
  };
}

const response = id => ({
  results: [
    {
      facility_id: id,
      fee: {
        status: 'calculated',
      },
    },
  ],
});

function validationError(fields) {
  const error = new Error(
    '입력한 이용조건을 확인해 주세요.'
  );

  error.status = 400;
  error.code = 'validation_error';
  error.fields = fields;

  return error;
}

// 1~3. 조건 변경 시 이전 비교 응답 무시
for (const change of [
  'clearResult',
  'toggleFacility',
  'handleTimeChange',
]) {
  test(
    `ignores old comparison after ${change}`,
    async () => {
      const f = fixture();

      const request = f.handleCompare();

      assert.equal(f.pending.length, 1);

      await f[change](
        'facility',
        '11:00|12:00'
      );

      f.pending[0].resolve(response('old'));

      await request;

      assert.deepEqual(f.state.results, []);
      assert.equal(f.state.loading, false);
    }
  );
}

// 4. 이전 요청 실패가 최신 요청에 영향을 주지 않는지 확인
test(
  'old failure cannot overwrite a new request or its loading state',
  async () => {
    const f = fixture();

    const first = f.handleCompare();
    const second = f.handleCompare();

    assert.equal(f.pending.length, 2);

    f.pending[0].reject(
      new Error('old error')
    );

    await first;

    assert.equal(f.state.error, '');
    assert.equal(f.state.loading, true);

    f.pending[1].resolve(response('new'));

    await second;

    assert.equal(
      f.state.results[0].facility_id,
      'new'
    );

    assert.equal(f.state.loading, false);
  }
);

// 5. 최신 비교 결과 유지
test(
  'newest result survives an older successful response',
  async () => {
    const f = fixture();

    const first = f.handleCompare();
    const second = f.handleCompare();

    assert.equal(f.pending.length, 2);

    f.pending[1].resolve(response('new'));

    await second;

    f.pending[0].resolve(response('old'));

    await first;

    assert.equal(
      f.state.results[0].facility_id,
      'new'
    );
  }
);

// 6. 무효화된 비교 요청의 화면 이동 방지
test(
  'invalidated comparison cannot scroll back to old results',
  async () => {
    const f = fixture();

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.pending[0].resolve(response('valid'));

    await request;

    assert.equal(f.timers.length, 1);

    f.clearResult();

    f.timers.forEach(fn => fn());

    assert.equal(f.state.scrolls, 0);
  }
);

// 7. 단일 감면 대상 인원 전달
test(
  'single discount sends the entered eligible count to the common engine',
  async () => {
    const f = fixture({
      discountTypes: ['multi_child'],
      eligibleCount: '1',
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    const conditions =
      f.pending[0].request.conditions;

    assert.deepEqual(
      conditions.discount_types,
      []
    );

    assert.deepEqual(
      conditions.discounts,
      [
        {
          type: 'multi_child',
          count: 1,
          holder: false,
        },
      ]
    );

    f.pending[0].resolve(response('valid'));

    await request;
  }
);

// 8. 복수 감면 유형에 임의 인원을 배정하지 않음
test(
  'multiple discount types are not assigned an invented per-type count',
  async () => {
    const f = fixture({
      discountTypes: [
        'multi_child',
        'disabled',
      ],
      eligibleCount: '1',
      discountDetails: {},
    });

    await f.handleCompare();

    assert.equal(f.pending.length, 0);

    assert.match(
      f.state.fieldErrors.discounts,
      /감면 대상 인원/
    );

    assert.match(
      f.state.error,
      /감면 입력 조건/
    );

    assert.deepEqual(f.state.results, []);
    assert.equal(f.state.loading, false);
  }
);

// 9. 복수 감면 유형별 입력값 전달
test(
  'multiple discounts send explicitly entered counts and holders',
  async () => {
    const f = fixture({
      people: '5',

      discountTypes: [
        'multi_child',
        'disabled',
      ],

      discountDetails: {
        multi_child: {
          count: '2',
          holder: true,
        },

        disabled: {
          count: '1',
          holder: false,
        },
      },
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    const conditions =
      f.pending[0].request.conditions;

    assert.equal(conditions.headcount, 5);

    assert.deepEqual(
      conditions.discount_types,
      []
    );

    assert.deepEqual(
      conditions.discounts,
      [
        {
          type: 'multi_child',
          count: 2,
          holder: true,
        },
        {
          type: 'disabled',
          count: 1,
          holder: false,
        },
      ]
    );

    f.pending[0].resolve(response('valid'));

    await request;
  }
);

// 10. 전체 이용 인원을 초과하는 감면 인원 차단
test(
  'discount count cannot exceed total headcount',
  async () => {
    const f = fixture({
      people: '2',
      discountTypes: ['disabled'],
      eligibleCount: '3',
    });

    await f.handleCompare();

    assert.equal(f.pending.length, 0);

    assert.match(
      f.state.fieldErrors.discounts,
      /감면 대상 인원/
    );

    assert.equal(f.state.loading, false);
  }
);

// 11. 예약 대표자의 감면 대상 여부 전달
test(
  'single discount sends representative eligibility',
  async () => {
    const f = fixture({
      people: '3',
      discountTypes: ['disabled'],
      eligibleCount: '2',
      representativeEligible: true,
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    assert.deepEqual(
      f.pending[0].request.conditions.discounts,
      [
        {
          type: 'disabled',
          count: 2,
          holder: true,
        },
      ]
    );

    f.pending[0].resolve(response('valid'));

    await request;
  }
);

// 12. 선택 조명 사용시간 전달
test(
  'optional lighting minutes are sent to the compare API',
  async () => {
    const f = fixture({
      optionalLightingMinutes: '60',
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    assert.equal(
      f.pending[0].request.conditions
        .optional_lighting_minutes,
      60
    );

    f.pending[0].resolve(response('valid'));

    await request;
  }
);

// 13. 시설 이용시간을 초과하는 조명 사용시간 차단
test(
  'optional lighting cannot exceed facility usage duration',
  async () => {
    const f = fixture({
      optionalLightingMinutes: '121',
    });

    await f.handleCompare();

    assert.equal(f.pending.length, 0);

    assert.match(
      f.state.error,
      /선택 조명 사용 시간/
    );

    assert.equal(f.state.loading, false);
  }
);

// 14. 취소 조건 미선택 시 필드 생략
test(
  'cancellation is omitted when no cancellation reason is selected',
  async () => {
    const f = fixture({
      cancellationReason: 'none',
      cancelDate: '',
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    assert.equal(
      Object.hasOwn(
        f.pending[0].request.conditions,
        'cancellation'
      ),
      false
    );

    f.pending[0].resolve(response('valid'));

    await request;
  }
);

// 15. 사용자 취소 사유 및 취소일 전달
test(
  'user cancellation sends reason and cancellation date',
  async () => {
    const f = fixture({
      cancellationReason: 'user_cancel',
      cancelDate: '2026-11-29',
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    assert.deepEqual(
      f.pending[0].request.conditions.cancellation,
      {
        reason: 'user_cancel',
        cancel_date: '2026-11-29',
      }
    );

    f.pending[0].resolve(response('valid'));

    await request;
  }
);

// 16~18. 우천 및 불가항력 사유는 취소일 없이 전달
for (const reason of [
  'rain_same_day',
  'rain_unused',
  'force_majeure_or_city_event',
]) {
  test(
    `${reason} sends cancellation reason without a cancellation date`,
    async () => {
      const f = fixture({
        cancellationReason: reason,
        cancelDate: '',
      });

      const request = f.handleCompare();

      assert.equal(f.pending.length, 1);

      const cancellation =
        f.pending[0].request.conditions.cancellation;

      assert.deepEqual(cancellation, { reason });

      assert.equal(
        Object.hasOwn(cancellation, 'cancel_date'),
        false
      );

      f.pending[0].resolve(response('valid'));

      await request;
    }
  );
}

// 19. 사용자 취소일 미입력 차단
test(
  'user cancellation requires a cancellation date',
  async () => {
    const f = fixture({
      cancellationReason: 'user_cancel',
      cancelDate: '',
    });

    await f.handleCompare();

    assert.equal(f.pending.length, 0);

    assert.match(
      f.state.error,
      /취소 및 미이용 환불 조건/
    );

    assert.match(
      f.state.fieldErrors.cancellation,
      /취소일을 입력/
    );

    assert.deepEqual(f.state.results, []);
    assert.equal(f.state.loading, false);
  }
);

// 20. 과거 취소일 입력 차단
test(
  'cancellation date cannot be earlier than today',
  async () => {
    const f = fixture({
      cancellationReason: 'user_cancel',
      cancelDate: '2026-11-27',
    });

    await f.handleCompare();

    assert.equal(f.pending.length, 0);

    assert.match(
      f.state.error,
      /취소 및 미이용 환불 조건/
    );

    assert.match(
      f.state.fieldErrors.cancellation,
      /지난 날짜/
    );

    assert.deepEqual(f.state.results, []);
    assert.equal(f.state.loading, false);
  }
);

// 21. 이용일 이후 취소일 입력 차단
test(
  'cancellation date cannot be later than the usage date',
  async () => {
    const f = fixture({
      cancellationReason: 'user_cancel',
      cancelDate: '2026-12-02',
    });

    await f.handleCompare();

    assert.equal(f.pending.length, 0);

    assert.match(
      f.state.error,
      /취소 및 미이용 환불 조건/
    );

    assert.match(
      f.state.fieldErrors.cancellation,
      /취소일은 이용일보다 늦을 수 없습니다/
    );

    assert.deepEqual(f.state.results, []);
    assert.equal(f.state.loading, false);
  }
);

// 22. 취소 사유 변경 시 이전 비교 응답 무효화
test(
  'changing cancellation reason invalidates old comparison and clears cancellation date',
  async () => {
    const f = fixture({
      cancellationReason: 'user_cancel',
      cancelDate: '2026-11-29',
    });

    const first = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.handleCancellationReasonChange(
      'rain_unused'
    );

    assert.equal(
      f.state.cancellationReason,
      'rain_unused'
    );

    assert.equal(f.state.cancelDate, '');
    assert.equal(f.state.loading, false);

    f.pending[0].resolve(response('old'));

    await first;

    assert.deepEqual(f.state.results, []);
    assert.equal(f.state.loading, false);
    assert.equal(f.timers.length, 0);

    const second = f.handleCompare();

    assert.equal(f.pending.length, 2);

    assert.deepEqual(
      f.pending[1].request.conditions.cancellation,
      {
        reason: 'rain_unused',
      }
    );

    f.pending[1].resolve(response('new'));

    await second;

    assert.equal(
      f.state.results[0].facility_id,
      'new'
    );
  }
);

// 23. 취소일 변경 시 이전 비교 응답 무효화
test(
  'changing cancellation date invalidates old comparison',
  async () => {
    const f = fixture({
      cancellationReason: 'user_cancel',
      cancelDate: '2026-11-29',
    });

    const first = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.handleCancelDateChange(
      '2026-11-30'
    );

    assert.equal(
      f.state.cancelDate,
      '2026-11-30'
    );

    assert.equal(f.state.loading, false);

    f.pending[0].resolve(response('old'));

    await first;

    assert.deepEqual(f.state.results, []);
    assert.equal(f.state.loading, false);
    assert.equal(f.timers.length, 0);

    const second = f.handleCompare();

    assert.equal(f.pending.length, 2);

    assert.deepEqual(
      f.pending[1].request.conditions.cancellation,
      {
        reason: 'user_cancel',
        cancel_date: '2026-11-30',
      }
    );

    f.pending[1].resolve(response('new'));

    await second;

    assert.equal(
      f.state.results[0].facility_id,
      'new'
    );
  }
);

// 24. 백엔드 취소 조건 오류를 입력 영역에 전달
test(
  'invalid cancellation API error is mapped to the cancellation field',
  async () => {
    const f = fixture({
      cancellationReason: 'user_cancel',
      cancelDate: '2026-11-29',
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.pending[0].reject(
      validationError([
        {
          field: 'conditions.cancellation',
          code: 'invalid_cancellation',
          message: '취소 조건을 확인해 주세요.',
        },
      ])
    );

    await request;

    assert.equal(
      f.state.fieldErrors.cancellation,
      '취소 조건을 확인해 주세요.'
    );

    assert.match(
      f.state.error,
      /입력한 이용조건/
    );

    assert.deepEqual(f.state.results, []);
    assert.equal(f.state.loading, false);

    f.handleCancelDateChange(
      '2026-11-30'
    );

    assert.equal(
      f.state.fieldErrors.cancellation,
      undefined
    );

    assert.equal(f.state.error, '');
  }
);

// 25. 복수 감면 인원 합계 초과 차단
test(
  'combined discount counts cannot exceed total headcount',
  async () => {
    const f = fixture({
      people: '3',

      discountTypes: [
        'multi_child',
        'disabled',
      ],

      discountDetails: {
        multi_child: {
          count: '2',
          holder: true,
        },

        disabled: {
          count: '2',
          holder: false,
        },
      },
    });

    await f.handleCompare();

    assert.equal(f.pending.length, 0);

    assert.match(
      f.state.fieldErrors.discounts,
      /합계는 전체 이용 인원을 초과/
    );

    assert.equal(f.state.loading, false);
  }
);

// 26. 예약 대표자 중복 포함 차단
test(
  'only one discount type may include the reservation holder',
  async () => {
    const f = fixture({
      people: '4',

      discountTypes: [
        'multi_child',
        'disabled',
      ],

      discountDetails: {
        multi_child: {
          count: '1',
          holder: true,
        },

        disabled: {
          count: '1',
          holder: true,
        },
      },
    });

    await f.handleCompare();

    assert.equal(f.pending.length, 0);

    assert.match(
      f.state.fieldErrors.discounts,
      /대표자는 하나의 감면 유형/
    );

    assert.equal(f.state.loading, false);
  }
);

// 27. 감면 인원 합계와 전체 이용 인원이 같으면 허용
test(
  'combined discount counts may equal total headcount',
  async () => {
    const f = fixture({
      people: '3',

      discountTypes: [
        'multi_child',
        'disabled',
      ],

      discountDetails: {
        multi_child: {
          count: '2',
          holder: true,
        },

        disabled: {
          count: '1',
          holder: false,
        },
      },
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    assert.deepEqual(
      f.pending[0].request.conditions.discounts,
      [
        {
          type: 'multi_child',
          count: 2,
          holder: true,
        },
        {
          type: 'disabled',
          count: 1,
          holder: false,
        },
      ]
    );

    f.pending[0].resolve(response('valid'));

    await request;
  }
);

// 28. 운영시간이 null인 자유시간 시설 비교 허용
test(
  'flexible time is valid when operating hours are unknown',
  () => {
    const detail = detailResponse([
      {
        sport: 'tennis',
        selection: 'flexible',
        open_time: null,
        close_time: null,
        max_minutes: 120,
      },
    ]);

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        {},
        'tennis',
        '10:00',
        '12:00'
      ),
      true
    );
  }
);

// 29. 운영시간 미확인 상태에서도 최대 이용시간 제한
test(
  'flexible time still enforces maximum duration without operating hours',
  () => {
    const detail = detailResponse([
      {
        sport: 'tennis',
        selection: 'flexible',
        open_time: null,
        close_time: null,
        max_minutes: 120,
      },
    ]);

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        {},
        'tennis',
        '10:00',
        '13:00'
      ),
      false
    );
  }
);

// 30. 상세 시간 정책이 비어 있으면 검색 결과 사용
test(
  'empty detail time options fall back to search result time options',
  () => {
    const detail = detailResponse([]);

    const facility = {
      time_options: fixedTimeOptions,
    };

    assert.deepEqual(
      timeHelpers.getTimeOptions(
        detail,
        facility,
        'tennis'
      ),
      fixedTimeOptions.map(option => ({
        ...option,
        open_time: null,
        close_time: null,
      }))
    );

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        facility,
        'tennis',
        '10:00',
        '12:00'
      ),
      true
    );
  }
);

// 31. 시간 정책이 없으면 기본 시간 검증만 수행
test(
  'missing time policies allow valid time without inventing a policy',
  () => {
    const detail = detailResponse([]);

    const facility = {
      time_options: [],
    };

    assert.deepEqual(
      timeHelpers.getTimeOptions(
        detail,
        facility,
        'tennis'
      ),
      []
    );

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        facility,
        'tennis',
        '10:00',
        '12:00'
      ),
      true
    );
  }
);

// 32. 상세조회 시간 정책 우선 적용
test(
  'detail time options take precedence over search result options',
  () => {
    const detailOptions = [
      {
        sport: 'tennis',
        selection: 'fixed_slot',
        slots: [
          {
            start_time: '14:00',
            end_time: '16:00',
          },
        ],
      },
    ];

    const detail = detailResponse(
      detailOptions
    );

    const facility = {
      time_options: fixedTimeOptions,
    };

    assert.deepEqual(
      timeHelpers.getTimeOptions(
        detail,
        facility,
        'tennis'
      ),
      detailOptions.map(option => ({
        ...option,
        open_time: null,
        close_time: null,
        min_minutes: null,
        max_minutes: null,
        step_minutes: null,
        daily_limit_minutes: null,
      }))
    );

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        facility,
        'tennis',
        '10:00',
        '12:00'
      ),
      false
    );

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        facility,
        'tennis',
        '14:00',
        '16:00'
      ),
      true
    );
  }
);

// 33. 운영시간이 없는 자유시간 시설 비교 요청 허용
test(
  'comparison accepts flexible time with unknown operating hours',
  async () => {
    const f = fixture({
      facilityDetails: {
        facility: detailResponse([
          {
            sport: 'tennis',
            selection: 'flexible',
            open_time: null,
            close_time: null,
            max_minutes: 120,
          },
        ]),
      },
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    assert.equal(
      f.pending[0].request.conditions.start_time,
      '10:00'
    );

    assert.equal(
      f.pending[0].request.conditions.end_time,
      '12:00'
    );

    f.pending[0].resolve(response('valid'));

    await request;

    assert.equal(
      f.state.results[0].facility_id,
      'valid'
    );
  }
);

// 34. 상세 시간 정책이 비어 있어도 검색 정책으로 비교
test(
  'comparison uses search time options when detail options are empty',
  async () => {
    const f = fixture({
      searchResults: [
        {
          id: 'facility',
          name: '테스트 시설',
          sport: 'tennis',
          time_options: fixedTimeOptions,
        },
      ],

      facilityDetails: {
        facility: detailResponse([]),
      },
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.pending[0].resolve(response('valid'));

    await request;

    assert.equal(
      f.state.results[0].facility_id,
      'valid'
    );
  }
);

// 35. 시간 정책이 없는 시설의 비교 요청 허용
test(
  'comparison is allowed when both time policies are missing',
  async () => {
    const f = fixture({
      facilityDetails: {
        facility: detailResponse([]),
      },
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    assert.equal(
      f.pending[0].request.conditions.start_time,
      '10:00'
    );

    assert.equal(
      f.pending[0].request.conditions.end_time,
      '12:00'
    );

    f.pending[0].resolve(response('valid'));

    await request;

    assert.equal(
      f.state.results[0].facility_id,
      'valid'
    );

    assert.equal(f.state.loading, false);
  }
);

// 36. 백엔드 전체 감면 조건 오류 연결
test(
  'invalid discount API error is mapped to the discount field',
  async () => {
    const f = fixture({
      people: '2',
      discountTypes: ['disabled'],
      eligibleCount: '1',
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.pending[0].reject(
      validationError([
        {
          field: 'conditions',
          code: 'invalid_discount',
          message: '감면 조건을 확인해 주세요.',
        },
      ])
    );

    await request;

    assert.equal(
      f.state.fieldErrors.discounts,
      '감면 조건을 확인해 주세요.'
    );

    assert.equal(
      f.state.error,
      '입력한 이용조건을 확인해 주세요.'
    );

    assert.equal(f.state.loading, false);
  }
);

// 37. 단일 감면 인원 오류 필드 유지
test(
  'single discount count error keeps its indexed field without duplicating the summary',
  async () => {
    const f = fixture({
      people: '2',
      discountTypes: ['disabled'],
      eligibleCount: '1',
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.pending[0].reject(
      validationError([
        {
          field: 'conditions.discounts.0.count',
          code: 'invalid_discount',
          message: '감면 인원을 확인해 주세요.',
        },
      ])
    );

    await request;

    assert.equal(
      f.state.fieldErrors['discounts.0.count'],
      '감면 인원을 확인해 주세요.'
    );

    assert.equal(
      f.state.error,
      '입력한 이용조건을 확인해 주세요.'
    );

    assert.equal(f.state.loading, false);
  }
);

// 38. 단일 감면 대표자 오류 필드 유지
test(
  'single discount holder error keeps its indexed field',
  async () => {
    const f = fixture({
      people: '2',
      discountTypes: ['disabled'],
      eligibleCount: '1',
    });

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.pending[0].reject(
      validationError([
        {
          field: 'conditions.discounts[0].holder',
          code: 'invalid_discount',
          message: '대표자 조건을 확인해 주세요.',
        },
      ])
    );

    await request;

    assert.equal(
      f.state.fieldErrors['discounts.0.holder'],
      '대표자 조건을 확인해 주세요.'
    );

    assert.equal(
      f.state.error,
      '입력한 이용조건을 확인해 주세요.'
    );
  }
);

// 39. 연결되지 않은 오류는 상단 안내에 표시
test(
  'unmapped field errors remain visible in the error summary',
  async () => {
    const f = fixture();

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.pending[0].reject(
      validationError([
        {
          field: 'conditions.unknown_field',
          code: 'validation_error',
          message: '추가 조건을 확인해 주세요.',
        },
      ])
    );

    await request;

    assert.equal(
      f.state.fieldErrors.unknown_field,
      '추가 조건을 확인해 주세요.'
    );

    assert.match(
      f.state.error,
      /추가 조건을 확인해 주세요/
    );
  }
);

// 40. 상세정보 조회 실패 후 시설 선택 상태 유지
test(
  'facility remains selected when detail loading fails',
  async () => {
    const f = fixture({
      selectedIds: [],
      facilityTimes: {},
      facilityDetails: {},
    });

    const request = f.toggleFacility(
      'facility'
    );

    assert.equal(f.detailPending.length, 1);

    assert.deepEqual(
      f.state.selectedIds,
      ['facility']
    );

    assert.equal(
      f.state.detailLoading.facility,
      true
    );

    f.detailPending[0].reject(
      new Error('상세정보 조회 실패')
    );

    await request;

    assert.deepEqual(
      f.state.selectedIds,
      ['facility']
    );

    assert.equal(
      f.state.detailErrors.facility,
      '상세정보 조회 실패'
    );

    assert.equal(
      f.state.detailLoading.facility,
      false
    );
  }
);

// 41. 상세정보 재시도 성공 후 비교 가능
test(
  'retrying facility detail restores comparison without deselecting the facility',
  async () => {
    const f = fixture({
      selectedIds: ['facility'],
      facilityTimes: {},
      facilityDetails: {},

      detailErrors: {
        facility: '상세정보 조회 실패',
      },
    });

    const retry = f.retryFacilityDetail(
      'facility'
    );

    assert.equal(f.detailPending.length, 1);

    assert.deepEqual(
      f.state.selectedIds,
      ['facility']
    );

    assert.equal(
      f.state.detailLoading.facility,
      true
    );

    assert.equal(
      f.state.detailErrors.facility,
      ''
    );

    f.detailPending[0].resolve(
      detailResponse()
    );

    await retry;

    assert.equal(
      f.state.detailLoading.facility,
      false
    );

    assert.equal(
      f.state.facilityDetails.facility.facility_id,
      'facility'
    );

    assert.equal(
      f.state.facilityTimes.facility,
      '10:00|12:00'
    );

    const request = f.handleCompare();

    assert.equal(f.pending.length, 1);

    f.pending[0].resolve(response('valid'));

    await request;

    assert.equal(
      f.state.results[0].facility_id,
      'valid'
    );
  }
);

// 42. 상세정보 재시도 실패 시 오류 다시 표시
test(
  'failed detail retry restores the detail error',
  async () => {
    const f = fixture({
      facilityTimes: {},
      facilityDetails: {},

      detailErrors: {
        facility: '첫 번째 오류',
      },
    });

    const retry = f.retryFacilityDetail(
      'facility'
    );

    assert.equal(f.detailPending.length, 1);

    f.detailPending[0].reject(
      new Error('재시도 실패')
    );

    await retry;

    assert.deepEqual(
      f.state.selectedIds,
      ['facility']
    );

    assert.equal(
      f.state.detailErrors.facility,
      '재시도 실패'
    );

    assert.equal(
      f.state.detailLoading.facility,
      false
    );
  }
);

// 43. 선택하지 않은 시설의 상세정보 재시도 차단
test(
  'detail retry is ignored for an unselected facility',
  async () => {
    const f = fixture({
      selectedIds: [],
    });

    await f.retryFacilityDetail(
      'facility'
    );

    assert.equal(f.detailPending.length, 0);
  }
);

// 44. 상세정보 조회 중 중복 재시도 차단
test(
  'detail retry is ignored while a detail request is pending',
  async () => {
    const f = fixture({
      detailLoading: {
        facility: true,
      },
    });

    await f.retryFacilityDetail(
      'facility'
    );

    assert.equal(f.detailPending.length, 0);
  }
);

// 45. 시설 선택 해제 시 이전 상세정보 응답 무시
test(
  'old detail response is ignored after facility deselection',
  async () => {
    const f = fixture({
      selectedIds: [],
      facilityTimes: {},
      facilityDetails: {},
    });

    const request = f.toggleFacility(
      'facility'
    );

    assert.equal(f.detailPending.length, 1);

    await f.toggleFacility('facility');

    f.detailPending[0].resolve(
      detailResponse()
    );

    await request;

    assert.deepEqual(
      f.state.selectedIds,
      []
    );

    assert.equal(
      f.state.facilityDetails.facility,
      undefined
    );

    assert.equal(
      f.state.facilityTimes.facility,
      undefined
    );

    assert.equal(
      f.state.detailLoading.facility,
      undefined
    );
  }
);

// 46. 검색 조건 변경 후 이전 상세정보 응답 무시
test(
  'old detail response is ignored after search conditions change',
  async () => {
    const f = fixture({
      selectedIds: [],
      facilityTimes: {},
      facilityDetails: {},
    });

    const request = f.toggleFacility(
      'facility'
    );

    assert.equal(f.detailPending.length, 1);

    f.clearResult();

    f.detailPending[0].resolve(
      detailResponse()
    );

    await request;

    assert.deepEqual(
      f.state.selectedIds,
      []
    );

    assert.deepEqual(
      f.state.facilityDetails,
      {}
    );

    assert.deepEqual(
      f.state.facilityTimes,
      {}
    );

    assert.deepEqual(
      f.state.detailLoading,
      {}
    );
  }
);

// 47. 휴장 시설 비교 제한
test(
  'closed facilities cannot pass time validation',
  () => {
    const facility = {
      closure: {
        is_closed: true,
      },

      time_options: fixedTimeOptions,
    };

    assert.equal(
      timeHelpers.isBlockedFacility(facility),
      true
    );

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detailResponse(),
        facility,
        'tennis',
        '10:00',
        '12:00'
      ),
      false
    );
  }
);

// 48. 검색 결과의 이용시간 규정 충돌 검사
test(
  'facilities with conflicting rules cannot pass time validation',
  () => {
    const facility = {
      slot_status: 'rule_conflict',
    };

    assert.equal(
      timeHelpers.isBlockedFacility(facility),
      true
    );

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detailResponse(),
        facility,
        'tennis',
        '10:00',
        '12:00'
      ),
      false
    );
  }
);

// 49. 시간 정책이 없어도 잘못된 시간은 차단
test(
  'missing time policies still reject invalid time ranges',
  () => {
    const detail = detailResponse([]);

    for (const [start, end] of [
      ['12:00', '10:00'],
      ['10:00', '10:00'],
      ['25:00', '26:00'],
      ['24:00', '24:00'],
      ['', '12:00'],
    ]) {
      assert.equal(
        timeHelpers.isValidFacilityTime(
          detail,
          {},
          'tennis',
          start,
          end
        ),
        false
      );
    }
  }
);

function flexibleFacility(overrides = {}) {
  return {
    time_options: {
      selection_type: 'flexible_interval',
      available_start_time: '08:00',
      available_end_time: '22:00',
      min_minutes: null,
      max_minutes: null,
      step_minutes: null,
      daily_limit_minutes: null,
      ...overrides,
    },
  };
}

function validateFlexible(
  facility,
  start,
  end,
  detail = detailResponse([])
) {
  return timeHelpers.isValidFacilityTime(
    detail,
    facility,
    'tennis',
    start,
    end
  );
}

// 50. 이용 가능 시작시간 제한
test(
  'search policy enforces available start time',
  () => {
    const facility = flexibleFacility();

    assert.equal(
      validateFlexible(
        facility,
        '07:00',
        '09:00'
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '08:00',
        '10:00'
      ),
      true
    );
  }
);

// 51. 이용 가능 종료시간 제한
test(
  'search policy enforces available end time',
  () => {
    const facility = flexibleFacility();

    assert.equal(
      validateFlexible(
        facility,
        '21:00',
        '23:00'
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '20:00',
        '22:00'
      ),
      true
    );
  }
);

// 52. 최소 이용시간 제한
test(
  'search policy enforces minimum duration',
  () => {
    const facility = flexibleFacility({
      min_minutes: 60,
    });

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '10:30'
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '11:00'
      ),
      true
    );
  }
);

// 53. 최대 이용시간 제한
test(
  'search policy enforces maximum duration',
  () => {
    const facility = flexibleFacility({
      max_minutes: 120,
    });

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '13:00'
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '12:00'
      ),
      true
    );
  }
);

// 54. 시작시간 선택 간격 제한
test(
  'search policy enforces start time step',
  () => {
    const facility = flexibleFacility({
      available_start_time: '08:15',
      step_minutes: 30,
    });

    assert.equal(
      validateFlexible(
        facility,
        '08:30',
        '10:30'
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '08:45',
        '10:45'
      ),
      true
    );
  }
);

// 55. 하루 이용시간 한도
test(
  'search policy enforces daily duration limit',
  () => {
    const facility = flexibleFacility({
      daily_limit_minutes: 120,
    });

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '13:00'
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '12:00'
      ),
      true
    );
  }
);

// 56. 상세조회에 없는 검색 시간 제한 유지
test(
  'search restrictions survive detail policy merging',
  () => {
    const facility = flexibleFacility({
      min_minutes: 60,
      step_minutes: 30,
      daily_limit_minutes: 120,
    });

    const detail = detailResponse([
      {
        sport: 'tennis',
        selection: 'flexible',
        open_time: '08:00',
        close_time: '22:00',
        max_minutes: 180,
      },
    ]);

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '10:30',
        detail
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '10:15',
        '11:15',
        detail
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '13:00',
        detail
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '10:00',
        '12:00',
        detail
      ),
      true
    );
  }
);

// 57. 검색 정책의 null 시간 제한 유지
test(
  'explicit null search bounds mean no time restriction',
  () => {
    const facility = flexibleFacility({
      available_start_time: null,
      available_end_time: null,
    });

    const detail = detailResponse([
      {
        sport: 'tennis',
        selection: 'flexible',
        open_time: '08:00',
        close_time: '22:00',
        max_minutes: 120,
      },
    ]);

    assert.equal(
      validateFlexible(
        facility,
        '06:00',
        '08:00',
        detail
      ),
      true
    );
  }
);

// 58. 검색 API time_check 규정 충돌
test(
  'search time check detects conflicting rules',
  () => {
    const facility = {
      time_check: {
        code: 'rule_conflict',
      },
    };

    assert.equal(
      timeHelpers.isBlockedFacility(facility),
      true
    );

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detailResponse(),
        facility,
        'tennis',
        '10:00',
        '12:00'
      ),
      false
    );
  }
);

// 59. 상세 API의 휴장 정보는 차단 근거로 사용하지 않음
test(
  'detail-only closure does not block comparison',
  () => {
    const detail = {
      ...detailResponse(),

      closure: {
        is_closed: true,
      },
    };

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        {},
        'tennis',
        '10:00',
        '12:00'
      ),
      true
    );
  }
);

// 60. KST 자정 직전
test(
  'KST date before midnight',
  () => {
    assert.equal(
      dateHelpers.getToday(
        new Date('2026-11-28T14:59:59Z')
      ),
      '2026-11-28'
    );
  }
);

// 61. KST 자정 이후
test(
  'KST date changes at Korean midnight',
  () => {
    assert.equal(
      dateHelpers.getToday(
        new Date('2026-11-28T15:00:00Z')
      ),
      '2026-11-29'
    );
  }
);

// 62. 시간 문자열 정규화
test(
  'time normalization accepts valid times only',
  () => {
    assert.equal(
      dateHelpers.normalizeTime('8:30'),
      '08:30'
    );

    assert.equal(
      dateHelpers.normalizeTime('24:00'),
      '24:00'
    );

    assert.equal(
      dateHelpers.normalizeTime('24:30'),
      ''
    );

    assert.equal(
      dateHelpers.normalizeTime('10:60'),
      ''
    );

    assert.equal(
      dateHelpers.normalizeTime('25:00'),
      ''
    );

    assert.equal(
      dateHelpers.normalizeTime(null),
      ''
    );
  }
);

// 63. 분 단위 시간 변환
test(
  'time conversion validates HH:MM format',
  () => {
    assert.equal(
      dateHelpers.toMinutes('00:00'),
      0
    );

    assert.equal(
      dateHelpers.toMinutes('10:30'),
      630
    );

    assert.equal(
      dateHelpers.toMinutes('24:00'),
      1440
    );

    assert.equal(
      dateHelpers.toMinutes('24:01'),
      null
    );

    assert.equal(
      dateHelpers.toMinutes('8:00'),
      null
    );

    assert.equal(
      dateHelpers.toMinutes('12:60'),
      null
    );
  }
);

// 64. 기존 시간 목록에 없는 선택시간 유지
test(
  'selected nonstandard time remains available',
  () => {
    const options =
      dateHelpers.withSelectedTime('10:15');

    assert.equal(
      options.includes('10:15'),
      true
    );

    assert.equal(options.length, 49);

    assert.equal(
      dateHelpers.TIME_OPTIONS.length,
      48
    );

    assert.deepEqual(
      dateHelpers.withSelectedTime('10:00'),
      dateHelpers.TIME_OPTIONS
    );
  }
);

// 65. 부산 전체 16개 구군
test(
  'all sixteen Busan districts are available',
  () => {
    assert.equal(
      constants.BUSAN_DISTRICTS.length,
      16
    );

    assert.equal(
      new Set(constants.BUSAN_DISTRICTS).size,
      16
    );

    assert.deepEqual(
      [...constants.BUSAN_DISTRICTS].sort(),
      [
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
      ].sort()
    );
  }
);

// 66. 공통 취소 사유 상수
test(
  'cancellation reasons match common options',
  () => {
    assert.deepEqual(
      constants.CANCELLATION_REASONS,
      [
        'none',
        'user_cancel',
        'rain_same_day',
        'rain_unused',
        'force_majeure_or_city_event',
      ]
    );

    assert.deepEqual(
      constants.CANCELLATION_REASONS,
      constants.CANCELLATION_OPTIONS.map(
        option => option.code
      )
    );
  }
);

// 67. 가상 시설 판별
test(
  'virtual facilities are detected without hardcoded IDs',
  () => {
    assert.equal(
      testDataHelpers.isVirtualFacility({
        facility_id: 'arbitrary-test-id',
        booking_url: 'https://example.com/reserve',
      }),
      true
    );

    assert.equal(
      testDataHelpers.isVirtualFacility({
        sources: [
          {
            license: '가상 데이터',
          },
        ],
      }),
      true
    );

    assert.equal(
      testDataHelpers.isVirtualFacility({
        booking_url: 'https://www.busan.go.kr',
      }),
      false
    );
  }
);

// 68. 개발용 Mock 데이터 판별
test(
  'mock facilities are detected using explicit metadata',
  () => {
    assert.equal(
      testDataHelpers.isMockFacility({
        isTestData: true,
      }),
      true
    );

    assert.equal(
      testDataHelpers.isMockFacility({
        isTestData: false,
      }),
      false
    );

    assert.equal(
      testDataHelpers.isMockFacility(
        {},
        {
          isTestData: true,
        }
      ),
      true
    );

    assert.equal(
      testDataHelpers.isMockFacility({}),
      false
    );
  }
);

// 69. 예시 URL 판별
test(
  'example URL detection checks the actual hostname',
  () => {
    assert.equal(
      testDataHelpers.isExampleUrl(
        'https://example.com'
      ),
      true
    );

    assert.equal(
      testDataHelpers.isExampleUrl(
        'https://test.example.com'
      ),
      true
    );

    assert.equal(
      testDataHelpers.isExampleUrl(
        'https://example.com.fake.org'
      ),
      false
    );

    assert.equal(
      testDataHelpers.isExampleUrl(
        'invalid-url'
      ),
      false
    );
  }
);

// 70. AI 입력 후 조건 변경 시 입력 출처 유지
test(
  'clearing results preserves the LLM input source',
  () => {
    const f = fixture({
      source: 'llm',
    });

    f.clearResult();

    assert.equal(
      f.state.source,
      'llm'
    );
  }
);

// 71. 직접 입력 출처 유지
test(
  'clearing results preserves the direct input source',
  () => {
    const f = fixture({
      source: 'direct',
    });

    f.clearResult();

    assert.equal(
      f.state.source,
      'direct'
    );
  }
);

// 72. 이용시간 변경 후 AI 입력 출처 유지
test(
  'changing facility time preserves the LLM input source',
  () => {
    const f = fixture({
      source: 'llm',
    });

    f.handleTimeChange(
      'facility',
      '11:00|12:00'
    );

    assert.equal(
      f.state.source,
      'llm'
    );
  }
);

// 73. 여러 시간 정책이 동시에 적용되면 비교 차단
test(
  'multiple applicable time policies block comparison',
  () => {
    const detail = detailResponse([
      ...fixedTimeOptions,
      {
        sport: 'tennis',
        selection: 'flexible',
        open_time: '08:00',
        close_time: '22:00',
      },
    ]);

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        {},
        'tennis',
        '10:00',
        '12:00'
      ),
      false
    );
  }
);

// 74. 다른 종목의 시간 정책은 적용하지 않음
test(
  'time policies for unrelated sports are ignored',
  () => {
    const detail = detailResponse([
      {
        sport: 'football',
        selection: 'fixed_slot',
        slots: [
          {
            start_time: '14:00',
            end_time: '16:00',
          },
        ],
      },
      ...fixedTimeOptions,
    ]);

    const options =
      timeHelpers.getTimeOptions(
        detail,
        {},
        'tennis'
      );

    assert.equal(options.length, 1);

    assert.equal(
      options[0].sport,
      'tennis'
    );

    assert.equal(
      timeHelpers.isValidFacilityTime(
        detail,
        {},
        'tennis',
        '10:00',
        '12:00'
      ),
      true
    );
  }
);

// 75. 검색 정책에 시작시간 제한만 있는 경우
test(
  'search policy supports an independent start bound',
  () => {
    const facility = flexibleFacility({
      available_start_time: '08:00',
      available_end_time: null,
    });

    assert.equal(
      validateFlexible(
        facility,
        '07:00',
        '09:00'
      ),
      false
    );

    assert.equal(
      validateFlexible(
        facility,
        '22:00',
        '24:00'
      ),
      true
    );
  }
);

// 76. 검색 정책에 종료시간 제한만 있는 경우
test(
  'search policy supports an independent end bound',
  () => {
    const facility = flexibleFacility({
      available_start_time: null,
      available_end_time: '22:00',
    });

    assert.equal(
      validateFlexible(
        facility,
        '00:00',
        '02:00'
      ),
      true
    );

    assert.equal(
      validateFlexible(
        facility,
        '21:00',
        '23:00'
      ),
      false
    );
  }
);

// 77. 검색 정책의 최소 이용시간 비교 요청에 적용
test(
  'comparison rejects time below the search policy minimum',
  async () => {
    const f = fixture({
      searchResults: [
        {
          id: 'facility',
          facility_id: 'facility',
          name: '테스트 시설',
          sport: 'tennis',

          ...flexibleFacility({
            min_minutes: 60,
          }),
        },
      ],

      facilityDetails: {
        facility: detailResponse([]),
      },

      facilityTimes: {
        facility: '10:00|10:30',
      },
    });

    await f.handleCompare();

    assert.equal(
      f.pending.length,
      0
    );

    assert.equal(
      f.state.loading,
      false
    );

    assert.notEqual(
      f.state.error,
      ''
    );
  }
);

// 78. 검색 정책을 충족하는 비교 요청 허용
test(
  'comparison accepts time satisfying search policy restrictions',
  async () => {
    const f = fixture({
      searchResults: [
        {
          id: 'facility',
          facility_id: 'facility',
          name: '테스트 시설',
          sport: 'tennis',

          ...flexibleFacility({
            min_minutes: 60,
            max_minutes: 120,
            step_minutes: 30,
            daily_limit_minutes: 120,
          }),
        },
      ],

      facilityDetails: {
        facility: detailResponse([]),
      },

      facilityTimes: {
        facility: '10:00|12:00',
      },
    });

    const request = f.handleCompare();

    assert.equal(
      f.pending.length,
      1
    );

    assert.equal(
      f.pending[0].request.conditions.start_time,
      '10:00'
    );

    assert.equal(
      f.pending[0].request.conditions.end_time,
      '12:00'
    );

    f.pending[0].resolve(
      response('valid')
    );

    await request;

    assert.equal(
      f.state.results[0].facility_id,
      'valid'
    );

    assert.equal(
      f.state.loading,
      false
    );
  }
);

// 79. 검색 결과의 휴장 시설은 상세정보가 정상이어도 비교 차단
test(
  'comparison rejects closed facilities despite valid detail policies',
  async () => {
    const f = fixture({
      searchResults: [
        {
          id: 'facility',
          facility_id: 'facility',
          name: '테스트 시설',
          sport: 'tennis',

          closure: {
            is_closed: true,
          },

          time_options: fixedTimeOptions,
        },
      ],
    });

    await f.handleCompare();

    assert.equal(
      f.pending.length,
      0
    );

    assert.equal(
      f.state.loading,
      false
    );

    assert.notEqual(
      f.state.error,
      ''
    );
  }
);

// 80. 검색 결과의 규정 충돌 시설 비교 차단
test(
  'comparison rejects facilities with conflicting search rules',
  async () => {
    const f = fixture({
      searchResults: [
        {
          id: 'facility',
          facility_id: 'facility',
          name: '테스트 시설',
          sport: 'tennis',
          slot_status: 'rule_conflict',
          time_options: fixedTimeOptions,
        },
      ],
    });

    await f.handleCompare();

    assert.equal(
      f.pending.length,
      0
    );

    assert.equal(
      f.state.loading,
      false
    );

    assert.notEqual(
      f.state.error,
      ''
    );
  }
);