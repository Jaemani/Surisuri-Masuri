# Mobile app

React Native와 Expo 기반의 사용자·수리사 모바일 앱입니다. Android와 iOS를 함께 대상으로 하며, 기존 웹앱이나 외부 IoT/GPS 서비스에 의존하지 않는 신규 코드베이스입니다.

## 현재 상태

- 사용자·보호자용 홈, 수리, 내 기기, 복지지원, 설정·알림 제품 화면 구현
- 동일 코드베이스의 수리사 작업·기기 확인 화면 구현
- 홈 우선순위는 진행 중 수리·다음 약속·지원금·기기 상태이며 GPS는 선택적 사용량 기록으로 표시
- iOS·Android 네이티브 빌드는 실제 `soo-ri` Firebase 앱 설정, 휴대폰 Auth, App Check와 Domain Command Functions를 사용한다. 네이티브에는 demo fallback이나 임의 역할 전환이 없다.
- 브라우저 미리보기와 Playwright 회귀 테스트만 고정된 제품 fixture를 사용한다. 브라우저 화면은 Firebase 운영 연결 증거가 아니다.
- Node 22 Gen2 Firebase Functions 5개는 `soo-ri`/`us-central1`에 운영 배포되어 있고 무인증 요청을 차단한다. 위치용 신규 명령 3개(`registerAppInstallation`, `startTelemetryTrip`, `endTelemetryTrip`)는 코드·테스트가 완료됐지만 배포 계정의 `iam.serviceAccounts.actAs` 부족으로 아직 운영 배포되지 않았다. App Check enforcement, APNs/App Attest/Play Integrity 설정과 실제 iPhone 로그인→제품 조회·명령 검증은 출시 gate다.

## Firebase 제품 어댑터 경계

`src/product/repository.ts`의 `FirebaseProductRepository`는 Firestore를 직접 호출하지
않습니다. 네이티브 runtime이 다음 세 가지를 실제 Firebase SDK와 연결합니다.

- Firebase Auth ID token provider (`getIdToken()`)
- Firebase App Check token provider (`getToken()`)
- Domain Command API origin과 제품 projection/command endpoint

기본 endpoint는 다음과 같으며, Firebase Functions 배포 URL이나 API gateway를
사용할 때 `endpoints`로 명시적으로 바꿀 수 있습니다.

- `GET /getMobileProductSnapshot?tenantId={candidate}`: 구현된 역할·권한 제한 제품 read projection
- `POST /createRepairRequest`: 구현된 `create_repair_request` Domain Command
- `POST /registerAppInstallation`: 설치 ID를 인증 UID·App Check App ID·기관에 바인딩
- `POST /startTelemetryTrip`: 현재 정밀위치 동의와 기기 배정을 검증해 서버 trip 생성
- `POST /endTelemetryTrip`: 같은 이용자의 주행만 종료

수리 요청은 `tenantId`, `beneficiaryId`, `deviceId`, `issueSummary`,
`publicFundingInvolved`를 전송하고, 모든 mutation에는 `Idempotency-Key`가 붙습니다.
클라이언트가 보낸 tenant/person/device는 권한 근거가 아니라 서버 membership과
assignment 검증을 위한 후보값입니다. Auth, App Check, tenant authorization,
Firestore mutation, event 기록은 `services/domain-command`가 담당합니다.
person/device 후보값도 앱 환경변수에 고정하지 않고 인증된 read projection의
`commandScope`에서만 받아 후속 명령에 사용합니다.

명령 응답은 client가 work order를 조립하는 데 사용하지 않습니다. command의
`resourceId`를 받은 뒤 서버 projection을 재조회하고, 해당 work order가 보일 때만
화면 상태를 갱신합니다. projection이 아직 준비되지 않았거나 JSON/schema가
잘못되면 `PROJECTION_PENDING` 또는 `INVALID_RESPONSE`로 fail-closed 합니다.
운영 어댑터는 demo 데이터로 fallback하지 않습니다. `setRole()` 역시 서버가
권한을 결정하는 운영 흐름에서 임의 역할 전환을 허용하지 않고
`ROLE_SWITCH_UNSUPPORTED`를 반환합니다.

- foreground 위치 권한 상태와 명시적 주행 시작·종료 구현
- `watchPositionAsync` 위치 sample을 SQLite WAL event log에 append
- event payload와 delivery 상태를 분리한 local outbox 구현
- SQLite schema v4와 v1→v2→v3→v4 atomic migration 구현. v4는 active FIFO·expired lease 조회 인덱스, terminal outbox 무결성, batch item의 정수·연속 position 감사를 포함하며, 기존 v1 session·event는 보존하되 모두 `local_only/not_applicable`로 고정
- server-bound session scope, append-only GPS event, canonical batch body·item membership, pending/lease/retry/ACK 상태의 DB 무결성 구현
- 같은 server-bound session의 pending GPS를 최대 500개 canonical body와 SHA-256으로 원자 저장하고 기존 active batch를 재발견하는 single-flight materializer 구현
- 앱 재시작 시 종료되지 않은 주행을 찾아 사용자가 재개·종료 가능
- Firebase 운영 흐름은 설치 등록과 현재 정밀위치 동의가 확인된 경우에만 `server_bound` session을 만들며, 동의가 없으면 위치 수집 전에 차단한다. 브라우저 demo와 명시적 local 흐름만 `development_local_only`로 저장한다.
- Android application backup 비활성화
- Android 11 emulator에서 Expo Go 57로 권한 요청, 합성 foreground GPS 4건 저장,
  강제종료 뒤 active session·sample count 복구를 실제 확인
- Stored body exact SHA 재검증, canonical retry/lease metadata와 safe attempt gate,
  pending·expired lease 및 corruption parent/child hold 구현
- leased batch의 서버 결과를 `acknowledged`·`retry`·`hold`로 분류해 parent batch와 모든
  child delivery를 한 SQLite transaction에서 전이. retry는 최대 15분 bounded backoff와
  jitter 정책을 사용하며, ACK·hold는 terminal 상태로 고정
- `BEGIN IMMEDIATE` 또는 `COMMIT` 응답이 유실되어 실제 저장 여부가 모호해지는 경우
  writer mutation을 반복하지 않고 새 query-only connection에서
  `committed`·`not_committed`·`unverifiable`을 상관. 확인 불가능한 결과는 fail-closed
  persistence error로 반환
- 전역 TaskManager, 2단계 위치 권한, foreground fallback, bounded callback queue와
  SQLite 단조 timestamp gate를 포함한 background 위치 수집 코드를 development
  build용으로 구현
- Android 11 emulator의 native development client에서 foreground service·notification,
  화면 밖 synthetic callback 저장, process force-stop 뒤 cold-launch service 복구와
  명시적 종료를 확인. Android 실기기와 iPhone lifecycle은 미검증
- 실제 HTTP 업로더는 batch materialize→lease→Firebase ID token/App Check→Cloud Run POST→
  ACK/retry/hold 저장을 연결했다. 401은 두 토큰을 강제 갱신해 한 번만 재시도하고,
  timeout·네트워크 실패는 bounded backoff로 되돌린다. 실제 Cloud Run 서비스 배포와 iPhone
  E2E는 아직 미완료이므로 운영 수집 성공으로 주장하지 않는다.

다음 수치는 historical M3 snapshot이다. M3는 8개월 로드맵에서 7월에 계획한 모바일 업로드 복구 게이트다. 실제 코드 증분의 완료일은
2026-08-11이며, 코드 기준점은 commit `a9a57cc`, 모바일 테스트는 229건이다. 계획 월과
실제 완료일을 섞지 않기 위해 이 경계를 제품 업데이트·증거·사람 대상 리포트에서 각각
분리한다. 최신 전체 상태와 테스트 수치는 [CURRENT_STATUS](../../docs/handoffs/CURRENT_STATUS.md)를 따른다.

화면에는 원본 좌표나 개발용 sample·upload queue를 표시하지 않으며 개발 로그에도 좌표를 출력하지 않습니다.

## 모바일 수집 게이트

Foreground native smoke, background source/static gate와 Android emulator의 background
native lifecycle smoke까지 진행했습니다. 다음 gate에서 실제 장비로 아래 시나리오를
검증합니다.

- Android/iOS foreground 위치 권한
- background 위치 권한과 OS 설정 안내
- 화면 잠금, 앱 background, 프로세스 종료
- 네트워크 단절과 재연결
- GPS가 부정확하거나 권한이 철회된 상태
- 큰 글씨, 스크린리더, 최소 터치 영역

## 명령어

```sh
pnpm start
pnpm android
pnpm ios
pnpm typecheck
pnpm check
pnpm test
```

정적 검사와 Node SQLite schema 테스트는 Expo native SQLite나 실기기 background
GPS 동작을 증명하지 않습니다. `pnpm android`는 native development build이므로
Android SDK·ADB가 필요합니다. 현재 iOS 지원 후보는 macOS/Xcode local build이며,
EAS 설정은 저장소에 없어 실행 경로로 주장하지 않습니다. [Mac·iOS Runbook](../../docs/development/MAC_IOS_RUNBOOK.md)을 따릅니다.

WSL 저장소와 Windows Android emulator를 연결하는 재현 절차와 화면 근거는
[WSL Runbook](../../docs/development/WSL_RUNBOOK.md#android-에뮬레이터-빠른-데모)과
[EVD-20260723-048](../../docs/evidence/2026-07.md#evd-20260723-048--android-foreground-gps와-sqlite-재시작-복구-smoke)에 있습니다.

이 historical native smoke는 당시 fresh SQLite v3 open과 local-only foreground 흐름을
검증했습니다. 현재 source의 v4와 v1→v4 migration, retry/ACK/hold state는 Node SQLite
component test 범위이며 Expo native connection에서의 실제 migration·offline HTTP
reconnect·server ACK transport와 iPhone 동작은 별도 gate입니다.

Background source gate는 global task 등록, Android foreground-service 권한, iOS
`UIBackgroundModes=location`, callback 직렬화·최대 100개, session 전 cached fix
차단, DB transaction의 timestamp 단조 증가와 좌표 없는 durable failure marker를
검증합니다. 이는 화면 잠금·앱 종료 뒤 native callback이나 배터리 결과가 아닙니다.
자세한 경계는 [EVD-20260723-050](../../docs/evidence/2026-07.md#evd-20260723-050--백그라운드-gps-정적-구현-경계)에 있습니다.

Android background native smoke는 WSL2의 React Native source와 Windows Android 11
emulator를 연결한 development client에서 수행했습니다. 화면 밖 저장, foreground
service notification, process force-stop 뒤 cold-launch 재등록과 명시적 종료의 화면·runtime
근거는 [EVD-20260723-051](../../docs/evidence/2026-07.md#evd-20260723-051--android-background-gps-native-lifecycle-smoke와-cold-launch-복구)에 있습니다.
Android 실기기·OEM 정책·재부팅·iPhone·배터리 결과는 포함하지 않습니다.

Upload lease와 disposition은 앱 시작과 주행 종료 시 호출됩니다. Node SQLite test는 exact-body
SHA, pending·expired lease, retry/ACK/hold terminal invariant와 fail-closed hold를
검증하지만, 실제 두 Expo native connection의 `BEGIN IMMEDIATE` 경쟁, `busy_timeout`,
HTTP offline→reconnect와 서버 ACK는 development build에서 별도로 검증해야 합니다.

커밋 전의 unversioned SQLite prototype을 실기기에서 실행한 적이 있다면 현재 앱은 이를 자동 변환하지 않고 안전하게 중단합니다. Version 1 database는 v2·v3를 거쳐 v4로 transaction migration하며 session·event·installation metadata를 보존하고 기존 delivery metadata는 non-deliverable state로 대체합니다. V2/v3 batch body·binding·terminal child에 canonical scope, 정수 position, nested JSON 결함이 있으면 자동 수정·삭제하지 않고 migration을 중단합니다. Android/iPhone의 실제 v1/v2/v3 파일 migration과 앱 재시작은 아직 별도 검증이 필요합니다.

M3 기록: [ADR-0039](../../docs/decisions/ADR-0039-atomic-mobile-upload-disposition.md),
[UPD-20260811-01](../../docs/product-updates/UPD-20260811-01-mobile-upload-disposition.md),
[EVD-20260811-001](../../docs/evidence/2026-08.md#evd-20260811-001--모바일-upload-disposition과-v4-state-integrity),
[HR-20260811-01](../../docs/reports/human/HR-20260811-01-mobile-upload-disposition.md).
각 문서는 local component 검증과 HTTP/Firebase/native E2E 미연결 경계를 별도로 기록합니다.
