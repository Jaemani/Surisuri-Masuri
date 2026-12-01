# EVD-20260910-001 — iOS 출시 전 인증·설정 보완 검증

- 생성: 2026-09-10 KST / Codex
- 상태: verified (자동검사); 사람·현장 승인 아님
- 기준: `0a68452` 이후 dirty working tree. 이번 변경은 commit·운영 배포하지 않음.
- 환경·데이터: local/test; 별도 production/field 읽기 전용 집계는 아래에 구분
- 위치·접근: 저장소의 테스트 소스와 본 문서, 로컬 Playwright 보고서. 인증파일·원본 GPS·개인정보 원문은 증거에 포함하지 않음.
- 사용처: [제품 업데이트](../product-updates/UPD-20260910-01-release-auth-hardening.md), [출시 검토](../plans/APP_STORE_RELEASE_REVIEW_2026-09-10.md), [권한 검증 조사](../incidents/2026-09-10-sev1-authorization-boundary.md)

## 로컬 재현 결과

명령은 monorepo 루트에서 실행한다.

| 검사 | 결과 | 한계 |
| --- | --- | --- |
| `rtk proxy pnpm --filter @mobility-reliability/mobile test` | 23 files / 270 tests 통과 | React Native 실기기 동작 아님 |
| mobile / domain-command `check` | 각각 TypeScript 통과 | 정적 검사 |
| domain-command `test` | 43 tests 통과; emulator tests 별도 | 서버 운영 배포 아님 |
| domain-command `test:emulator` | 3 files / 29 tests 통과 | demo-domain-command Firestore |
| `rtk proxy pnpm exec playwright test` | 모바일 2 + 콘솔 8 = 10 flows 통과; snapshot 갱신 없이 기존 기준 비교 | 웹 demo 저장소, iOS/Firebase E2E 아님 |
| mobile `build` | Android/iOS Expo export 성공 | 서명된 native archive 아님 |
| mobile에서 `rtk proxy pnpm exec expo prebuild --platform ios --no-install` | 성공; Encoded App ID scheme 및 서버 전송 위치 안내 생성 확인 | generated ios 디렉터리 재생성; 실기기 reCAPTCHA 미검증 |

추가 회귀 시나리오: 잘못된 유효기간·동의 만료값 거절, 중복 기기 배정 및 배정 ID 불일치 거절, 다른 UID/앱과 과거 소유자 미상 영수증의 재사용 거절, release debug provider 차단, 계정 전환 중 이전 토큰 폐기, abort를 무시하는 transport의 timeout 복구.

초기 새 테스트에는 Firestore DocumentReference 경로 호출과 Promise 타입 오류가 있었다. 이를 교정하고 typecheck·unit·emulator를 재실행하여 위 최종 결과를 얻었다. 테스트 통과를 운영 복구 완료로 보지 않는다.

## 운영 읽기 전용 확인

루트의 서비스 계정 JSON을 `firebase-admin`의 `cert()`에 명시적으로 전달했다. 개인 ADC를 사용한 과거 권한 오류와 구분한다. 비밀키·토큰·개별 이용자 정보는 출력하지 않았다.

- Firebase 프로젝트 `soo-ri`, 현재 tenant 존재·active 확인.
- 해당 tenant: memberships 31, consentRevisions 0, consentStates 0, appInstallations 0, trips 0.
- `gcloud functions list`: 신규 플랫폼의 기존 제품 함수 5개 ACTIVE. 설치 등록·주행 시작·종료 함수는 목록에 없음. 별도 과거 함수도 있으나 이번 작업에서 수정하지 않음.
- `gcloud run services list`: 신규 telemetry gateway 없음.
- 위 집계는 실제 수집 성과가 없음을 보여줄 뿐, Auth 전체 계정 수나 다른 경로의 GPS 존재 여부를 의미하지 않음.

## Apple 환경

- `rtk proxy xcodebuild -version`: Xcode 26.6 (17F113).
- `rtk proxy security find-identity -v -p codesigning`: 유효 identity 0.
- `rtk proxy xcrun devicectl list devices`: 연결 기기 없음.
- 그러므로 서명·App Store 업로드·APNs·App Attest·실기기 background GPS는 검증하지 못함.

Emulator Java 환경: `JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home`, PATH 앞에 `/opt/homebrew/opt/openjdk@21/bin`을 추가해 실행. 운영 데이터 쓰기·삭제·테스트 계정 생성은 하지 않았다.
