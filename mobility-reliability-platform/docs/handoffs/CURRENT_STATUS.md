# 현재 구현 상태

## 2026-12-01 — 로컬 작업 GitHub 인계

작업 ID: `SYNC-20261201`. 코드·문서 기준은 `sync/project-status-2026-12-01`입니다. 원격의 기존 브랜드·발표 자료 이력은 유지하며 로컬 작업을 통합합니다. 이번 반영은 저장소 업데이트이며 운영 배포가 아닙니다.

| 영역 | 마지막 확인 기록 | 남은 검증 |
| --- | --- | --- |
| iOS | 11월 6일 기록 기준 1.0.0(12) 내부 TestFlight의 Testing 상태. [근거](../evidence/EVD-20261106-002-mobility-longitudinal-evaluation.md) | 현재 설치 가능 여부와 공개 심사·출시 여부는 이번에 재확인하지 않음 |
| GPS | 사용자 시작 기반 기록. 실제 좌표 2점 수신은 제한된 기술 확인. [근거](../evidence/EVD-20261106-002-mobility-longitudinal-evaluation.md) | 다양한 기기·네트워크 조건의 재전송과 장기 운영 검증 |
| 점검 모델 | 기기별 이동·수리 이력을 결합한 로지스틱 회귀. 가상 기기 120대, 관측 2,160개, 별도 평가 기기 24대. 동일 상위 87개 관측에서 후속 수리 18→25개 포착(20.69%→28.74%). [해석](../evidence/EVD-20261106-003-report-interpretation.md) | 가상 자료의 관계를 가정한 비교이며 실제 성능·예방 효과는 미확인 |
| 시연·발표 | 역할별 웹 촬영 완료 기록 및 10~11페이지 모델 설명·대본 개정. [촬영 검증](../evidence/EVD-20261106-004-ppt-capture.md) · [모델 발표대본](../reports/IMPACT_PRESENTATION_MODEL_NOTES_2026-11-11.txt) | 운영 동기화와 실제 사용자 기능을 촬영으로 증명하지 않음 |

11월 30일 정기 리포트는 수행 결과가 아닌 계획 초안입니다. 운영 설정, 심사 계정 정보, 원본 자료 및 촬영·편집 파일은 공개 Git에 포함하지 않습니다. Linux 이전 이후 상태는 이 Mac에서 검증하지 않았습니다.

네이티브 빌드는 담당자가 목적 환경에 맞는 Firebase 플랫폼 설정을 별도로 제공해야 합니다. 운영·심사 계정 생성/교체 스크립트와 비공개 심사 설정은 이 브랜치에 포함하지 않았습니다. 과거 문서에 남은 해당 경로는 내부 작업 기록이며 공개 체크아웃의 실행 진입점이 아닙니다.

이번 통합 검증: JDK 21 환경에서 `pnpm check`와 `pnpm test` 통과. 모바일 403개, 콘솔 79개, 도메인 워크플로 10개 통과. Firebase 규칙은 84개 통과·8개 예상 실패, 서버 도메인은 93개 통과·52개 환경 의존 케이스 건너뜀. 생성 iOS 진입점 검사는 네이티브 생성물 없이 건너뛰었으므로 서명·실기기 검증을 대체하지 않습니다.

별도 포트의 모바일·콘솔 데모에서 Chromium E2E 17개 통과·조건부 2개 건너뜀. 현재 콘솔 UI와 달랐던 시각 기준 5장을 비교 확인 후 갱신하고, 갱신 옵션 없이 다시 통과했습니다. 콘솔 발표용 촬영 테스트 4개 통과. 신규 촬영은 `test-results/presentation/captures`에 저장하여 기존 증거 이미지를 덮어쓰지 않습니다.

다음 확인: 담당자가 현재 배포·심사 상태를 확인하고, 실기기 수집 및 재전송 검증을 별도 근거로 남깁니다. 모델은 실제 이동량과 이후 수리 결과가 연결된 자료를 확보한 후 재평가합니다.

## 2026-10-22 10:46KST — 남은 GPS503 원인 재현·시연 연결 문서 보완

빌드10 업로드도503이었다. 서버 설정과 실행 계정의 실제 트랜잭션 읽기는 정상이었으나, 시연 기기 연결에 필수 `assignment_type`이 빠져 있었다. 실제 Go `LoadAuthorization`은 통과하고 `EvaluateSnapshot`은 실패하는 것을 읽기 전용 트랜잭션으로 재현했다. 메모리에서 그 필드만 `primary_user`로 보완하면 통과했다. 소유권·제외 태그·고정 식별자를 검사한 뒤 시연 문서1개에 해당 필드만 추가했고, 실제 Go 재검사도 통과했다. 운영 데이터·Auth·IAM·기관/본인 관계는 변경하지 않았다.

생성기 회귀8개·추가 시연 데이터6개·Firestore/동의19개·domain typecheck 통과. 시작 API가 같은 누락을 미리 차단하는 수정은 아직 소스만 있으며 배포하지 않았다. 실제 폰 좌표 영수증은 아직 검증되지 않았으므로 장애 완료가 아니다. 소유자에게 앱 완전 종료 후 재실행을 요청했고 새 이동은 요구하지 않았다. [근거](../evidence/EVD-20261022-006-gps-assignment-contract.json), [업데이트](../product-updates/UPD-20261022-06-gps-assignment-contract.json).

## 2026-10-22 후속 — 빌드10 선택, GPS 서버 권한 수정

빌드10은 Apple 처리를 마쳤고 제출 준비본의 선택 빌드를6에서10으로 저장했다. 공개 심사 제출은 아직 하지 않았다. 빌드10에는 점검·관리 탭과 제한된 이력 기반 회귀 참고값이 포함되며, 검증된 고장 확률 또는 수명 예측이 아니다.

소유자 폰의 실제 app9 업로드 HTTP503과 실행 계정의 Firestore403·저장소 권한 없음이 확인됐다. 각각 명시적 승인을 받아 기본 DB 한정 읽기/생성/수정과 GPS 버킷 한정 객체 읽기/생성 권한을 적용했다. 실행 계정으로 DB200 및 버킷 get/create 허용·delete/list 불허를 검증했다. 마지막 확인은 종료 trip2·영수증0·원본0이며, 앱 재시작으로 기존 대기 자료 재전송을 요청했다. 실제 전송 완료 전까지 장애 해결로 처리하지 않는다.

전경30초/전경 복귀 재시도와 저장 상태 문구는 소스에 수정했고 모바일401tests·typecheck 통과했다. 빌드10에는 이 후속 수정이 없다. 로컬 서버 재시작 후 모바일 Chromium7개 흐름도 스냅샷 갱신 없이 통과했다(320/390/430px GPS 버튼·좌표0건 완료 문구 포함). [근거](../evidence/EVD-20261022-005-gps-ingest-permissions.json), [장애](../incidents/INC-20261022-01-gps-ingest-unavailable.json), [업데이트](../product-updates/UPD-20261022-05-gps-upload-retry.json).

## 2026-10-22 08:19KST 후속 — 빌드10 업로드, GPS 서버 확인

Xcode GUI에서 build10 아카이브와 App Store Connect 일반 업로드에 성공했다. 내부 전용 업로드가 아니며, Organizer Uploaded to Apple·실제 archive build10·deep strict 서명 검증을 확인했다. Hermes dSYM 경고는 남았다. Apple 상태는 Processing이며 아직 새 빌드 설치/공개 심사 제출 완료가 아니다. 심사 계정·두 역할의 로그인 안내를 App Review Information에 저장했다. Distribution은 Prepare for Submission, 선택 빌드는6이며 새 빌드 처리 후 교체해야 한다. 개인정보7유형은 초안이고 자동 탈퇴 활성화 게이트는 계속 미완료다.

소유자가 설치 앱의 로그인·GPS 권한 요청 성공을 확인했다. 서버 읽기 검사에서 시연 기관 consent1·installation1·종료된 trip1(44.161초)을 확인했지만 ingestReceipts0·GPS raw 객체0이다. 실제 기관은 모두0이다. GCS JSON API200·후속 페이지 없음으로 두 prefix를 확인했다. 좌표·토큰·개인식별자는 출력하지 않았고 Cloud Logging은403이라 권한을 확대하지 않았다. 사용자가 화면을 켜고1분 이동 후 종료하면 재검증한다. 권한 허용/세션 저장과 좌표 수집 성공을 혼동하지 않는다. [증거](../evidence/EVD-20261022-003-maintenance-tab.json).

## 2026-10-22 후속 — 점검·관리 구현·서버 배포, 시연 데이터 보강

점검·관리 탭을 구현했다. 본인 기기의 부위별 이력, 소속 기관의 반복 수리 간격 중앙값·회귀 참고값, 기록 부족/오래된 기록/현재 이상 분기, 자가 확인·계절/자기보고 사용 방식 팁, 부위가 선택된 수리 요청으로 연결한다. 학습 성능 우위·고장 예정일은 주장하지 않는다. 기본 홈에서는 집계하지 않고 탭 조회에만 서버 계산을 요청한다. 운영 함수 getMobileProductSnapshot만 배포했고 revision getmobileproductsnapshot-00003-get ACTIVE 및 미인증401을 확인했다. GPS 종료 버튼은 별도 전체 너비 줄로, 선택 안내는 짧게 교정했다.

모바일396개·서버 단위91개·서버 에뮬레이터35개·브라우저7개 흐름 통과. 320/390/430px 검사·화면 캡처 확인 및 의도한 스냅샷 변경 후 무변경 재실행 완료. iOS build10은 번들 컴파일 후 ExpoModulesJSI 서명에서 errSecInternalComponent로 두 차례 실패했다. Xcode UI도 cgWindowNotFound로 접근되지 않아 소유자에게 Mac 잠금 해제/Xcode 열기를 요청했다. 키체인 보호는 변경하지 않았으며 업로드/폰 설치 완료가 아니다. 실제 소유자 계정은 활성 이용자지만 기기 배정0건으로 서버 조회가 중단된다. 타인의 기기를 임의 연결하지 않았다. 실기기 AppCheck·GPS와 공개 심사는 계속 미완료다. [구현·검증](../evidence/EVD-20261022-003-maintenance-tab.json).

실기관의 기존 활성 기기배정 이용자 한 건으로 읽기 전용 서버 projection을 실행해 기관 집계 available을 확인했다. 바퀴30쌍/13대/중앙값43.2일, 브레이크12쌍/6대/28.1일, 좌석프레임14쌍/7대/37.3일이며 나머지 부위는 수치를 보류했다. 선택 대상의 개인 이력은0건이어서 개인 회귀값은 미표시다. 이는 집계 경로 검증이며 실기기 인증 또는 모델 정확도 검증이 아니다.

전용 시연 기관에 김정자 이용자·박민수 수리자와 수리 이력8건/배정작업3건을 보강했다. 실제 Firebase Auth/AppCheck/기관권한/API 경로를 유지하고 원본 운영 데이터는 수정하지 않았다. 이용자[전화번호 비공개]·수리자[전화번호 비공개], 두 계정의 고정 코드는 소유자에게 전달했다. 가상 데이터는 연구 집계에서 제외된다. [시연 데이터 증거](../evidence/EVD-20261022-004-review-fixture-enrichment.json), [인증 변경](../evidence/EVD-20261022-002-review-credential-rotation.json).

## 2026-10-22 최종 발표용 예측 모델 재평가

소유자는 폰 로그인 후 홈 진입이 아직 테스트되지 않았다고 확인했고, 추가 수집 없이 기존 기록으로 최종 발표용 회귀·관리 안내를 우선 요청했다. 빌드9의 실기기 문제 해결 또는 공개 심사 제출을 완료로 바꾸지 않는다. Apple 답장 본문은 아직 전달되지 않아 확인하지 못했다.

기존 비공개 수리 export 134건·21대·반복 간격93쌍의 해시를 확인하고 읽기 전용 감사 코드를 추가했다. 기존 고정7쌍 평가는 Ridge MAE12.770일/전체 중앙값17.489일로 재현됐다. 확장 시간 순서 평가45쌍·10대에서는24.134일/23.412일, 대상 기기 제외 시25.698일/23.756일로 회귀 우위가 유지되지 않았다. 좋은 기존 결과만 발표하지 않는다. 마지막 기록이2025-04-21이고549일 공백이므로 현재 고장일·무고장 기간을 추정하지 않는다. 관련 테스트14개·Ruff·문서 검사가 통과했다. 운영 데이터 변경·개인 예측 배포는 없다.

점검·관리 탭의 개인/집계/보류/현재 이상 분기, 출처 있는 계절·자기보고 패턴 팁, 기관·본인 권한, 발표 지표와 일정은 [실행 계획](../reports/FINAL_PRESENTATION_PREDICTION_PLAN_2026-10-22.md)에 정리했다. 탭과 서버 개인 연결은 아직 계획이며 완료가 아니다. [재평가 증거](../evidence/EVD-20261022-001-repair-prediction-audit.json), [방법 검토](../reports/REPAIR_PREDICTION_METHOD_REVIEW_2026-10-22.md).

2026-10-20 (직전23:56 아카이브·00:00 업로드 후 내부 배포 상태 반영)

## 최신 후속 — 빌드8 보안 인증 실패, 네이티브 App Check 초기화 교정

소유자가 TestFlight8에서 문자 인증 후 ‘보안 인증 확인을 완료하지 못했어요’를 보고했다. 계정은 존재하며 비활성화되지 않았고 활성 이용자·person 연결·기관의 iOS 앱 허용이 모두 읽기 전용 조회로 확인됐다. 계정 부재로 인한 문제는 아니다.

빌드8 AppDelegate의 App Check factory 초기화와 Swift bridge import, 영속 Expo 플러그인이 누락돼 있었다. 실제 생성 파일 검사가 수정 전 실패했고 공식 플러그인 + 중복·순서 교정 플러그인 추가 후8개 회귀 검사가 통과했다. 모바일388검사·타입 검사, 색상 포함24개 검사도 통과했다. 네이티브 시작만 수정한 build9 아카이브·deep strict 서명 검증을 완료하고2026-10-20 00:00KST에 내부 TestFlight 전용으로 업로드했다. build8과 JS 번들·컴파일 로고·Assets.car가 바이트 단위로 같고 네이티브 바이너리는 새로 생성됐다. Apple 처리·암호화 사용 응답 저장 후 기존 소유자1명/3빌드 그룹에서9의 `Testing`을 새로고침으로 재확인했다. 소유자에게9 업데이트 후 홈/오류 화면을 요청했으며 실기기 보안 토큰 획득·홈 진입은 미검증이다. Hermes dSYM 경고는 남았다. 보안 약화·운영 데이터/계정 수정은 없다. [초기화 교정 증거](../evidence/EVD-20261019-021-native-appcheck-bootstrap.json).

폰은 USB 연결 확인됐지만 Developer Mode가 꺼져 있어 CoreDevice 로그 실행은 거절됐다. 이것은 TestFlight 실행의 필수 조건이 아니므로 앱 오류 원인으로 단정하거나 임의로 켜지 않았다. Console에서 `process equals app`·Info 수준으로만 수집을 시도했으나 관련 오류는 아직 잡히지 않았다. Cloud Logging 읽기는 기존 서비스 계정 권한403으로 불가했으며 IAM은 확대하지 않았다.

## 최신 지시 — 공개 출시 보류, 로고 색상 정합성·Firebase·새 디자인 검증

사용자의 후속 지시에 따라 로고 파랑·남색 공통 팔레트를 모바일과 기관 콘솔에 적용하고 Firebase 테스트 계정 교체를 실행했다. 소유자는 현재 디자인을 수락했다. 공개 App Store 심사·출시는 계속 보류하며, 내부 TestFlight 전용 build8을23:12KST에 업로드했다. Apple 처리 완료 후 기존 소유자1명 그룹의 build8 `Testing`을 새로고침으로 재확인했다. 실기기 Firebase 로그인 복구는 아직 미검증이다.

- **디자인:** 공통 `packages/design-tokens/tokens.json`과 생성 CSS/드리프트 검사를 도입했다. 주요 행동·선택 상태를 파랑으로 통일하고 남색 본문·중성 배경·정상 의미색 녹색을 분리했다. 로고·레이아웃은 유지했다. 토큰16, 모바일388, 콘솔79 테스트 및 양쪽 타입 검사 통과. Playwright 최종 재실행14 통과·2 건너뜀, 전후 캡처 오류0. [브라우저 색상 QA](../../design-qa.md), [검증 증거](../evidence/EVD-20261019-019-logo-palette-verification.json), [제품 업데이트](../product-updates/UPD-20261019-19-logo-palette.json).
- **Firebase:** 승인받은 기존 고정 코드10개 매핑만 교체하고, 예약된 가상 번호2개의 실제 인증을 검증했다. 원래 Auth 이용자와 운영 기록은 보존했다. 이용자·수리자 전용 mock tenant에2계정·8문서를 create-only로 만들었으며 운영 tenant membership은0이다. 실제 제품 API는 App Check 없는 요청을401로 거부했다. 코드는 비공개0600 파일에만 있다. [실행 증거](../evidence/EVD-20261019-018-isolated-reviewer-fixture.json), [계정 계획](../../release/reviewer-fixture-plan.json).
- **실기기:** App Store Connect에서 소유자 iPhone12가 TestFlight7을 설치한 상태를 확인했다. build7에는 새 팔레트·SDK 동일 UID 초기화 수정·테스트 tenant 라우팅이 없다. 소유자의 Mac 잠금 해제 후 Xcode로 build8 아카이브·내부 전용 업로드를 완료했다. 실제 로고·색상·격리 기관 bundle marker, deep strict 서명, production AppAttest/APNs, Motion purpose를 확인했다. Hermes dSYM 경고는 남지만 업로드는 성공했다. Apple 처리·암호화 사용 응답 저장 후 기존 내부 그룹1명/2빌드에서8의 `Testing`을 새로고침으로 검증했다. 실제 iPhone 로그인·App Check·GPS 시작/종료는 아직 미검증이고 소유자에게 TestFlight8 업데이트 후 화면을 요청했다. 키체인 보호를 낮추지 않았다. InternalOnly8은 공개 심사에 사용할 바이너리가 아니며 향후 출시에는 새 배포 빌드가 필요하다. [빌드8 증거](../evidence/EVD-20261019-020-internal-build8.json), [초기화 수정 증거](../evidence/EVD-20261019-015-native-auth-initialization.json).
- **기존 보안 적용:** App Attest 등록과 최소 권한 Firestore Rules 배포는 유지한다. 운영 원본·Auth·IAM 삭제/변경 없이 규칙을 좁혔고 독립 API 읽기로 배포 해시를 검증했다. 인시던트01은 완화 상태이며 과거 영향 조사까지 닫힌 것은 아니다. [승인 적용 증거](../evidence/EVD-20261019-017-approved-firebase-security-configuration.json).
- **검증 경계:** 로컬 웹 이동은 모의 동작이며 실제 위치 수집 증거가 아니다. GPS는 사용자의 명시적 시작 후에만 수집한다. 탈퇴7일 실제 삭제 운영 게이트·최종 개인정보 게시·native 인증/GPS 등 출시 조건은 별도로 남는다.

## 2026-10-19 실행 결과 — 이전 날짜 관찰보다 우선

- 옛 아이콘은 별도 Apps 목록에서도 재현됐고 build6의 대체 아이콘은 없다. Apple Developer Support에 표시 불일치를 접수해 **케이스 103001513945** 확인 페이지까지 검증했다. 답변·상단 아이콘 수정은 아직 확인하지 못했다. 인증정보·이용자 자료는 문의에 포함하지 않았다.
- 후속 로그인 후 Apple의 build6 `Validated`를 확인하고 암호화 응답을 저장했다. 출시 버전의 연결을 build5에서 **build6으로 변경·저장·새로고침 검증**했다. Apple `Included Assets` 확대 화면에서 파란색·남색 서비스 로고를 확인했다. 상단 관리 헤더의 옛 보라색 아이콘은 여전히 남아 있어 원인·완료를 단정하지 않는다. GPS·Device ID를 포함한 App Privacy 7항목도 **초안 저장**했지만 게시하지 않았다. 심사는 여전히 미제출이며, 현재 연결된 실기기는 없다. [후속 근거](../evidence/EVD-20261019-008-asc-build6-selection.json).
- 소유자의 두 승인에 따라 `us-central1/gcf-artifacts`에만 기존 배포 계정의 Writer를 추가했고, GPS raw 버킷 soft-delete를 0으로 변경·재조회했다. 다른 버킷·실제 객체·계정은 삭제하지 않았다. 과거 soft-deleted 세대가 즉시 제거됐다는 주장은 하지 않는다.
- Gateway 실제 배포 완료: revision `surisuri-telemetry-gateway-00002-46j`, `/health`·`/ready` 200, 미인증 업로드 401. 전체 Go 테스트 통과. 앱 primary URL은 `https://surisuri-telemetry-gateway-857380792687.us-central1.run.app`이다. [서버 근거](../evidence/EVD-20261019-001-gateway-production.json).
- **iOS 1.0.0(6) 서명 아카이브·Apple 업로드 완료**(2026-10-19 06:47:57 UTC). 실제 아카이브에서 승인 로고·서버 URL·GPS 코드·production 서명을 검사했다. 기존 build5도 승인 아이콘이었다. 관리 화면의 옛 아이콘을 단순 캐시라고 단정하지 않는다. Apple 처리·빌드6 선택·스토어 아이콘 표시는 별도 확인 전이다. [빌드 근거](../evidence/EVD-20261019-003-native-build6-icon.json), [업데이트](../product-updates/UPD-20261019-03-native-build6.json).
- Safari App Store Connect 새로고침은 `authResult=FAILED` 로그인으로 돌아갔다. 소유자에게 재로그인 요청. **App Review는 미제출**이다.
- 7일 자동 탈퇴 flags/worker는 비활성이다. 로컬 export 삭제·재수집 방지 도구 합성 테스트9개, 기존 pure 삭제 테스트27개는 통과했으나 cloud worker의 UID/세대별 영수증·파생 자료 사용 차단은 연결되지 않았다. [삭제 근거](../evidence/EVD-20261019-004-local-export-erasure.json), [활성화 게이트](../../release/account-erasure-activation-gates.json).
- 개인정보 소스 초안은 설치 UUID(Device ID)를 추가해7개 유형이다. 실제 스토어는 아직5개 저장 유형이며 게시하지 않았다. [설치 식별자 근거](../evidence/EVD-20261019-005-installation-privacy.json). 심사자 전화번호 슬롯과 iPhone 실제 인증·GPS 검증도 남아 있다.
- 10월16일의 소유자 요청에 따른 부스 임시 재개 기록은 아래에 보존한다. 이번 iOS/서버 작업에서 해당 배포를 다시 변경하지 않았다.

## 2026-10-16 부스 임시 재개 — 공개 상태 최신 판단

- 소유자가 같은 코드·주소로 잠시 다시 사용하도록 명시 요청해 `surisuri-booth`, `surisuri-booth-console`을 재배포했다. 10월 15일 보관된 static export 39개를 그대로 사용했으며 운영 소스를 rebuild하거나 실제 Firebase 데이터에 연결하지 않았다.
- 이용자/수리자 역할 링크·대시보드·기존 QR 주소가 다시 열려 있다. 공개 주소 5개가 HTTP 200이며 Chromium 3개 역할의 기본 탐색·코드 확인·이용자 정렬과 오류 검사를 통과했다. WebKit은 실행 파일 미설치로 미실행이다.
- `firebase.booth.temporary.json`만 임시 복구 대상으로 추가했다. 원래 종료 설정·일반 build/publish/QR guard는 유지한다. **자동 종료 예약은 없으며**, 사용 종료 요청 시 두 사이트를 다시 비활성화해야 한다. 아래 10월 15일의 404·폐쇄 문장은 역사적 상태다. [복구 증거](../evidence/EVD-20261016-001-booth-temporary-restoration.json), [업데이트](../product-updates/UPD-20261016-01-booth-temporary-restoration.json).

## 2026-10-15 후속 실행 결과 — 아래 이전 관찰보다 우선

- 추가 확인: 소유자가 Apple 업데이트 약관에 직접 동의했고, 새로 고친 App Store Connect에서 관련 경고가 사라졌다. 로그인 차단은 해제됐다. App Privacy의 저장 항목은 여전히 5개이며 GPS 항목은 아직 저장/게시하지 않았다. Registry 권한·GPS 복구 보관 변경은 승인 대기이고 **심사는 미제출**이다. [약관 후속 증거](../evidence/EVD-20261015-007-apple-agreement-followup.json).

- 부스 두 사이트는 원격 비활성화했고 기존 네 도메인이 모두 404다. QR·재배포 명령도 차단했다. 문의·개인정보 사이트와 로컬 검사용 데이터는 보존했다. [부스 폐쇄 증거](../evidence/EVD-20261015-004-booth-retirement.json).
- GPS는 기본 꺼짐·명시적 시작/재개만 허용하도록 구현했다. 재로그인·콜드 시작·부팅으로 수집을 시작하지 않는다. 계정별 저장소·철회 대기열·업로드 차단을 적용했다. 모바일 330개, 동의 결합 Emulator 12개와 타입 검사·unsigned iOS 소스 export 통과. [GPS 증거](../evidence/EVD-20261015-002-explicit-gps-consent.json).
- Cloud Scheduler API 활성화 완료. 동의·설치·주행 시작/종료·탈퇴 HTTP API가 ACTIVE다. 최신 동의/조회/수리 처리 6개를 실제 재배포하고 갱신 시간을 확인했다. 새 HTTP 서비스의 전송 IAM을 기존 Firebase 인증 구조에 맞췄으며 전체 10개 API가 미인증 호출을 401로 거부한다. 자동 탈퇴 worker는 **미배포·비활성**이며 실제 개인정보 삭제는 수행하지 않았다.
- Gateway의 탈퇴 상태 검사는 일반 권한 snapshot과 receipt 예약 transaction에 모두 추가했고 전체 Go 테스트를 통과했다. Linux/amd64 non-root 이미지를 만들고 로컬 health/ready 200·미인증 업로드 401을 확인했다. **이미지 push·Cloud Run 배포는 아직 안 됐다.** Registry 업로드 권한에 대한 소유자 확인 대기다. [서버 실행 증거](../evidence/EVD-20261015-005-release-server-verification.json), [제품 업데이트](../product-updates/UPD-20261015-04-release-server-verification.json).
- 심사 계정은 기존 테스트 전화번호 10개 모두 활성 이용자와 연결되어 있어 임의로 슬롯을 제거하지 않았다. 백업/보존/실제 탈퇴 검증, iPhone 실기기 검증, native gateway URL 연결·새 archive 업로드가 남았다. App Store Connect는 로그인 화면으로 돌아가 있으며 **심사 제출하지 않았다.**
- 삭제 인프라 읽기 검사는 Firestore PITR 비활성·관리 백업/예약 0개를 확인했다. GPS 버킷에는 7일 복구 보관이 남아 있어 탈퇴 7일 후 물리 삭제와 충돌한다. GPS 전용 복구 보관 변경은 소유자 확인 대기이며 미변경이다. 로컬 가명 수리 데이터셋·HMAC 키와 파생 산출물의 탈퇴 연계 삭제, 외부 사본은 미검증이다. [삭제 인프라 증거](../evidence/EVD-20261015-006-erasure-infrastructure-inventory.json). 자동 삭제를 켜거나 App Store 제출 가능으로 표시하지 않는다.
- 아래의 부스 공개·Scheduler/API 미배포·이전 테스트 개수 문장은 그 시점의 역사적 관찰이다. 현재 배포/폐쇄 상태는 위 실행 결과와 연결된 증거를 따른다.

## 2026-10-15 출시 준비 및 기존 데이터 분석

- App Store Connect는 `Prepare for Submission`, 선택 빌드 5 `Validated`다. 제출용 자산의 승인 로고는 확인했지만 관리 화면 상단은 이전 아이콘이다. 암호화 답변 저장 및 개인정보 5개 유형 초안 작성까지 완료했고, 개인정보 게시·심사 제출·새 바이너리 업로드는 하지 않았다. [스토어 증거](../evidence/EVD-20261015-001-store-state.json).
- 앱 내 7일 유예 탈퇴·취소, 인증/기관 연결 실패 계정 진입, 로컬 위치 중지, canonical/legacy 정리·재시도·3개월 보존 만료 처리를 구현했다. 활성화 플래그는 false다. `manageAccountDeletion` 배포 시도는 Cloud Scheduler API 활성화 권한 부족으로 중단했다. 실제 Auth/GCS/native E2E와 보조 export·백업 검증 전 활성화 금지. 새 native 소스는 해당 API에 의존하므로 이를 배포하지 않고 바이너리만 올리지 않는다. [탈퇴 증거](../evidence/EVD-20261015-001-account-withdrawal.json).
- 심사 fixture는 예약 허구 전화번호·본인 기기/배정 업무만 사용하는 구성과 projection 테스트까지 준비했다. 실제 적용은 `TEST_PHONE_LIMIT_EXCEEDED`로 쓰기 전에 중단했고 기존 테스트번호 설정은 변경하지 않았다. 사용자에게 미사용 테스트번호 2자리 확보를 요청했다. 인증코드는 무시 대상 private artifact에만 생성했으며 출력하지 않았다.
- 추가 수집 없이 실제 기존 수리 136건 중 적격 134건/21기기를 분석했다. 사고 표시 26건은 사고율 분모가 아니다. 회귀는 같은 부위의 다음 기록된 수리까지 간격에 대한 탐색 실험이며, 사고 확률·정비 기한·안전 판정으로 사용하지 않는다. [11월 15일까지 계획](../reports/EXISTING_DATA_MODEL_PLAN_2026-10-15.md), [실험 증거](../evidence/EVD-20261015-001-existing-repair-experiment.json).
- 익명 고정 연구 집계·기준선 비교·점검 안내 3분기 화면은 공개 부스 콘솔의 이동 데이터 분석 탭에 배포·확인했다. 실제 이용자별 모델 결과/실시간 기관 자료로 표시하지 않는다. [공개 검증](../evidence/EVD-20261015-003-public-analysis.json).
- 최신 단위 검사: mobile 304, console 56, domain-command 70 통과. backend 일반 실행의 emulator 33개는 skip이므로 전체 E2E 통과로 집계하지 않는다. 삭제 전용 묶음 31개(4 emulator 포함)는 root가 Java 21/demo 프로젝트로 별도 재실행해 통과했다. 분석 화면 Playwright 1개 통과 및 직접 확인한 해당 스냅샷만 갱신했다.
- 사용자 결정 대기: 첫 출시 GPS 포함 여부, Cloud Scheduler API 활성화 승인. GPS 저장소는 삭제 후 7일 soft-delete가 있어 즉시 물리 삭제와 동일시하지 않는다. Store 심사 계정 로그인·native 스크린샷·새 archive/검증·개인정보 최종 선언은 남아 있다.

## 2026-09-10 출시 재검토

최종 native Release Simulator 빌드도 성공했다. Firebase static frameworks는 유지하고 Expo `usePrecompiledModules`를 false로 설정했다. 재현: mobile에서 `pnpm run verify:ios-release-simulator`. [Native 증거](../evidence/EVD-20260910-003-native-release-build.md). 서명·실기기·App Review 제출 완료 아님.

Expo 57.0.21 / RN 0.86.3 권장 정렬과 호환 범위 보안 패치를 추가 적용했다. workspace test/check, Playwright 10 flows, Expo export 재검증 통과; audit high 0, moderate uuid 1. native Release의 초기 헤더 경로 실패와 원인/패치는 [후속 증거](../evidence/EVD-20260910-002-release-dependencies.md)에 구분한다.

App Store 제출은 아직 차단 상태다. 인증·권한 검증, 업로드 timeout, iOS reCAPTCHA config plugin과 위치 안내를 보완했다. 모바일 270 tests, domain pure 43/emulator 29 tests, Playwright 10 flows, 해당 typecheck·Expo export 통과. 신규 수정은 운영 배포하지 않았다. [최신 출시 검토](../plans/APP_STORE_RELEASE_REVIEW_2026-09-10.md), [증거](../evidence/EVD-20260910-001-ios-release-hardening.md)를 먼저 읽는다.

명시적 service-account `cert()`로 실제 `soo-ri` tenant 조회 가능. memberships 31, consentRevisions/consentStates/appInstallations/trips 각 0. 신규 telemetry 함수 3개와 gateway 미배포. 유효 Apple 서명 identity 0, 연결 iPhone 없음. 계정 삭제·동의/철회·세션 복구와 운영 배포, 운영 주체/정책, Apple 서명·실기기 검증이 남아 있다. 아래 기록은 기존 단계의 이력이며 최신 출시 판정으로 읽지 않는다.

이 문서는 새 개발 환경에서 **현재 코드가 어디까지 구현됐고 무엇이 아직 연결되지 않았는지** 판단하는 기준점이다. 계획은 [8개월 로드맵](../ROADMAP.md), 역사적 증분은 [제품 업데이트 인벤토리](../product-updates/README.md), 개별 검증은 [증거 인덱스](../evidence/README.md)를 사용한다.

## 기준점

- 기준일: 2026-09-05 KST
- 기준 commit: local `0a68452` 이후 working tree (`origin/main`보다 3개 commit 뒤); 아직 commit·앱 배포 전
- 작업 환경: Mac, 실제 `soo-ri` Firestore의 기존 데이터와 canonical tenant, local web, Mac/Xcode/iPhone 17 Pro Simulator, deterministic synthetic/test data
- 사람 검토 상태: generated — 저장소 자동검사 결과이며 production·field 승인 아님

## 로드맵 위치

| 게이트 | 현재 코드 상태 | 검증 범위 | 아직 증명하지 않은 것 |
| --- | --- | --- | --- |
| M1~M3 모바일 telemetry | foreground/background capture, SQLite v4, server-bound trip 명령, Firebase 인증 HTTP uploader·recovery 구현 | unit, Go container build, Android emulator development client 일부, static Android/iOS export, Mac iOS Simulator native debug build·제품 흐름 | telemetry Cloud Run 배포, 실제 iPhone upload/ACK·lifecycle·signing·VoiceOver, 장시간·배터리 |
| R07 주행 품질 | 합성 dataset·feature·rules·PyTorch 후보와 field admission/evaluation-only 계약 구현 | local synthetic | field label/data, ONNX 효용, on-device 성능 |
| 수리·지원금 제품 흐름 | 이용자·수리사·복지관 UI, Node 22 Gen2 Firebase HTTP function 5개 운영 배포, verified repair archive, 구조화 items, 센터 검증→지원금 집행 부분 성공 제어 구현; `soo-ri` 데이터를 성동구 canonical tenant와 읽기 전용 콘솔에 연결 | 실제 Firestore 추가형 이관·재실행 검증, Functions 무인증 차단 probe, local/Emulator, web visual | 실제 iPhone Auth/App Check E2E, production Rules, 운영자·수리자 onboarding, 실제 지원금·현장 업무 |
| R09 Digital Twin 기반 | 완료 수리 replay, current-state pure projector, shadow promotion·legacy dry-run 계약 구현 | local synthetic/Emulator | production backfill, GPS·점검·Storage 통합, 전체 twin 운영 |
| R10 신뢰성 baseline | censoring/time-split/abstention 계약과 합성 기준선·콘솔 설명 UI 구현 | local synthetic | 생존모델 field calibration, 실제 고장 예측 성능 |
| R11 calibration 판단 | estimability를 평가하고 표본 부족 시 판단 유보를 표시 | local synthetic | field calibration 완료 또는 위험도 배포 |
| R12 근거형 보고서 | 5-Fact deterministic fallback, source self-hash, tenant/parent binding, generation→review→publication 상태, unsupported claim omission 구현 | local synthetic, Rules/console/unit | LLM worker, Firestore writer/runtime persistence, 사람 승인·외부 발행 |
| R13~R16 | 계획만 존재 | 해당 없음 | pilot, field, production, 정책·최종 발표 성과 전부 |

8월의 수리·지원금 구현은 제품 workstream의 선행 증분이고, 8월 fixed R07/R08의 주 게이트는 ML 품질·온디바이스 판단이다. 계획 월과 실제 조기 구현일을 같은 것으로 보지 않는다.

## 재현된 검사 수치

아래는 2026-08-26 현재 저장소 회귀 기준이다. 과거 EVD의 당시 수치는 덮어쓰지 않는다.

- 모바일: 266 tests
- 복지관 콘솔: 47 tests, production build, Playwright console 8 flows
- legacy importer: 12 tests; 실제 Firestore create-only 적용·verify·무변경 재실행 완료
- domain-command pure: 33 tests; Firestore Emulator 27 tests
- Firebase Rules: 45 tests
- report-evidence: 17 tests
- Android/iOS Expo static export: 성공; 2026-08-15 iOS 재실행 성공
- Mac iOS native: Expo prebuild·CocoaPods·Xcode Simulator debug build·install·launch 성공
- iOS Simulator 제품 감사: deterministic demo 핵심 17단계 통과; 실제 아이콘·danger 버튼·200% 글자 확대 수정 후 재촬영

정확한 재실행 명령은 각 package README와 [Mac/iOS runbook](../development/MAC_IOS_RUNBOOK.md)을 따른다. Mac/Xcode Simulator 성공 근거는 [EVD-20260815-001](../evidence/2026-08-product.md#evd-20260815-001--macios-simulator-native-smoke와-모바일-제품-완성도-보강)이다. 현재 연결된 실제 iPhone과 유효 codesigning identity가 각각 0개라 실제 iPhone 설치·서명·GPS lifecycle·camera·VoiceOver는 `BLOCKED`다.

[2026-08-15 일회성 Mac 인수인계](./MAC_CONTINUATION_HANDOFF_2026-08-15.md)는 이번 세션에서 소비됐다. 최신 실행 판단은 이 문서와 EVD-20260815-001을 사용하며, 일회성 문서는 역사 기록으로만 남아 있다.

## 제품 표면

- 이용자 모바일: 기기 확인, 수리 요청, 진행 상태, 완료 수리 이력, 지원금 상태, 주행 시작·종료 요약.
- 수리사 모바일: 배정 작업, QR/공개코드 기기 확인, 방문 일정, 작업 시작, 1~20개 구조화 항목과 비용 제출.
- 복지관 콘솔: production에서 Firebase Auth/App Check를 사용하고 활성 `case_worker`/`tenant_admin` membership이 있는 configured tenant만 선택한다. 기관 전환은 repository를 교체하고 이전 응답을 폐기한다. 현재 실제 데이터에는 이 운영 역할이 없어 로그인 운영 화면은 아직 차단된다.
- 서버: 기존 command 3개와 projection 2개, 총 5개 Firebase Functions가 `soo-ri`/`us-central1`에서 `ACTIVE`다. 설치 등록·주행 시작·종료 3개는 코드상 완료됐지만 ActAs 권한 부족으로 미배포다. telemetry gateway도 production adapter와 container build까지 완료됐으나 Cloud Build/IAM 권한 부족으로 Cloud Run 미배포다.

## 안전 경계와 다음 작업

1. 실기기 검증 전 iOS/Android background 신뢰성을 완료로 표현하지 않는다.
2. R10/R11 합성 결과를 field 위험도나 예산 절감으로 확대하지 않는다.
3. R12 보고서는 현재 deterministic fallback이며 생성 완료와 사람 검토·발행을 분리한다.
4. `reportRuns/claims` Rules는 구현됐지만 production writer와 persistence는 미연결이다.
5. 다음 인계 우선순위는 운영자·수리자 심사용 membership, production Rules 검토·배포, APNs/App Attest/App Check Console 설정, 실제 iPhone Auth/App Check L3 smoke, release privacy/deletion gate, field admission 순이다.
6. public store 제출은 [2026-08-15 출시 정책 준비도](../plans/RELEASE_POLICY_READINESS_2026-08-15.md)의 signing, production identity, privacy policy, 계정·데이터 삭제, metadata, background location 심사 차단점을 닫기 전 금지한다.
7. 실제 Firestore에는 현재 정밀위치 consent/app installation/trip이 0건이다. 동의를 자동 생성하지 말고, 검토된 동의 문안과 명시적 동의·철회 command/UI를 만든 뒤 iPhone E2E를 수행한다.
8. `firebase-adminsdk-fbsvc`는 Firestore read, project IAM set, Cloud Build create, App Engine runtime ActAs가 거부됐다. 프로젝트 Owner가 최소 권한을 부여하기 전 운영 tenant 명칭 교정, 신규 Functions, telemetry Cloud Run 배포는 완료로 표현하지 않는다.
