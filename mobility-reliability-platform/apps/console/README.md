# Institution console

`수리수리마수리`를 성동구 기관에 제공하기 위한 운영 콘솔입니다. 운영자가 수리 요청 접수, 수리소 배정, 작업 검증, 지원금 집행, 이용자·기기·점검·GPS 이동 분석·보고서를 관리합니다. 기존 `soo-ri-admin`을 포크하지 않습니다.

원본 이동경로는 기본 기능이 아닙니다. 집계, 위험 근거, 데이터 품질, 운영 상태를 우선 표시합니다.

신규 콘솔은 Firebase Auth·App Check를 사용하고 Firebase Hosting에 배포하는 것을 기본으로 합니다. Firestore realtime listener는 작은 운영 projection에만 사용합니다.

## 현재 실행 범위

- `pnpm --filter @mobility-reliability/console dev` — Vite 개발 서버
- `pnpm --filter @mobility-reliability/console web:e2e` — Playwright용 `127.0.0.1:19007`
- `pnpm --filter @mobility-reliability/console build` — 정적 production bundle

## 기관별 표시 설정

`apps/console/.env.example`을 기준으로 배포 환경에 다음 값을 주입합니다.

- `VITE_PRODUCT_NAME`: 기본값 `수리수리마수리`
- `VITE_INSTITUTION_NAME`: 기본값 `성동구`
- `VITE_CONSOLE_LABEL`: 기본값 `기관 운영 콘솔`
- `VITE_OPERATOR_NAME`: 화면에 표시할 담당자명
- `VITE_OPERATIONS_SOURCE`: 배포에서는 `firebase`, 로컬 이관 확인은 `local-firebase`, E2E는 `demo`
- `VITE_FIREBASE_*`: 브라우저용 공개 Firebase Web/App Check 설정과 Functions origin
- `VITE_TENANT_IDS`: 로그인 사용자의 멤버십을 exact-get으로 확인할 기관 ID 후보 목록
- `VITE_DEFAULT_TENANT_ID`: 접근 가능한 경우 처음 선택할 운영기관 UUIDv7
- `CANONICAL_TENANT_ID`: `local-firebase`에서 조회할 단일 운영기관 UUIDv7

상품명·기관명·담당자명은 코드에 하드코딩하지 않습니다. 기관별 배포 설정으로 교체합니다.

production build는 설정이 생략되면 Firebase composition으로 fail-closed하고 E2E만 deterministic demo를 명시한다. 로컬 개발 환경은 아래의 읽기 전용 projection을 통해 기존 Firebase 데이터를 선택할 수 있다.

Firebase composition은 이메일/비밀번호 Auth와 Web App Check를 초기화하고, 후보 기관별 tenant 및 현재 UID membership 문서를 exact-get한다. 활성 `case_worker`/`tenant_admin` 기관만 선택기에 표시하며 선택 기관마다 별도 repository와 `X-Tenant-Id`를 사용한다. projection 응답 header와 command receipt의 tenant가 선택 기관과 다르면 화면에 반영하지 않는다.

센터 검증 화면은 검증 transition과 지원금 execution을 별도 repository command로 호출하고 두 명령 사이와 이후에 repair·ledger projection을 다시 읽는다. 검증 뒤 집행이나 read refresh가 실패하면 `검증 완료·집행 대기`로 남기며 완료를 추정하지 않는다. 기존 Firebase local projection은 읽기 전용이다.

## 로컬 Firebase 연결

로컬 환경에서 `VITE_OPERATIONS_SOURCE=local-firebase`, 저장소 밖 service-account 경로, `CANONICAL_TENANT_ID`를 설정하면 Vite의 loopback 전용 projection이 `soo-ri`의 표준 tenant를 읽는다. 비밀키는 브라우저 bundle이나 API 응답에 포함하지 않으며 Git에서 제외한다. 이 연결은 읽기 전용이다.

- people 32건 → 이용자
- devices 106건 → 기기; active assignment 32건, 미배정 74건
- repairs 135건 → 유효한 과거 수리 이력; 날짜 오류 1건은 import record에서 검토
- inspections 18건 → 참조가 유효한 자가점검; 고아 1건은 import record에서 검토
- repairStations 40건 → 수리기관 catalog
- legacy user_welfare_reports 1건 → 근거 재검토가 필요한 과거 보고서

관계는 people, devices, deviceAssignments로 분리한다. 과거 수리는 현재 workflow가 아닌 `legacy_unverified` archive이며, 수리비는 지원금 원장이 아니다. GPS 원본 데이터가 없으므로 이동 분석은 실제 수집 전 0건/수집 대기 상태를 표시한다. canonical tenant가 존재하지 않을 때만 과도기 legacy projection을 사용한다.
