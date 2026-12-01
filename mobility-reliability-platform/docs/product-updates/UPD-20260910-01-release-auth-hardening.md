# UPD-20260910-01 — 출시 전 인증·위치 안내 보완

- 기준일: 2026-09-10
- 상태: implemented / local verified / not deployed
- 대상: 모바일 이용자, 소속 기관 운영자

## 변경

- iOS 전화 인증의 reCAPTCHA 복귀 URL을 Firebase Auth 플러그인으로 생성한다.
- 위치 권한 안내에 소속 기관의 이동 분석을 위한 서버 전송을 명시한다.
- 알 수 없는 인증 오류를 내부 SDK 메시지 대신 한국어 복구 안내로 표시한다.
- 출시 runtime은 App Check debug provider를 사용하지 않으며, 계정 전환 중 완료된 이전 계정 토큰을 폐기한다.
- 업로드 transport가 취소 신호에 응답하지 않아도 제한 시간 후 재시도 상태를 저장한다.
- 서버 권한 기간·기기 배정·명령 재사용의 인증 주체 검사를 강화한다. 보안 영향은 별도 인시던트에 기록한다.
- Expo 57 권장 패치와 React Native 0.86.3을 정렬하고 범위 제한 보안 패치를 적용했다. audit high 30→0, moderate 9→1; [의존성 검증과 잔여 경고](../evidence/EVD-20260910-002-release-dependencies.md)를 분리 기록한다.

## 검증과 남은 경계

Expo 모듈 소스 빌드 설정으로 native 헤더 충돌을 해결했고, iOS Release Simulator 빌드도 성공했다. [EVD-20260910-003](../evidence/EVD-20260910-003-native-release-build.md), [설정 결정](../decisions/ADR-0068-ios-source-expo-modules.md). 제출 가능한 signed archive는 아니다.

모바일 270 tests, 서버 pure 43 tests 및 Firestore 29 tests, Playwright 10 flows 통과. 이 결과는 계정 삭제·동의 철회·서버 배포·실기기 검증 완료를 뜻하지 않는다. 출시 가능 판정은 아직 보류다.

관련: [EVD-20260910-001](../evidence/EVD-20260910-001-ios-release-hardening.md), [출시 차단 목록](../plans/APP_STORE_RELEASE_REVIEW_2026-09-10.md), [권한 경계 조사](../incidents/2026-09-10-sev1-authorization-boundary.md), [ADR-0067](../decisions/ADR-0067-identity-bound-command-replay.md).
