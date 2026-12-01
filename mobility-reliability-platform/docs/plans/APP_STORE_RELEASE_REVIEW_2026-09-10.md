# 수리수리마수리 — iOS 제출 준비 판정 (2026-09-10)

## 결론

최종 로컬 native 결과: **iOS Release Simulator 빌드 성공**. Expo 모듈을 소스 빌드하도록 전환해 헤더 충돌을 해결했다. [재현 명령·검증 한계](../evidence/EVD-20260910-003-native-release-build.md). 서명된 실기기 archive는 아직 없다.

**아직 App Review 제출 불가.** 로컬 인증·권한·iOS 설정 결함을 보완했지만 계정 삭제, 위치 동의와 수집 복구, 운영 배포, 공개 정책, Apple 서명·실기기 검증은 미완료다. 테스트 통과나 Firebase 데이터 조회를 출시 완료로 간주하지 않는다.

현재 이용 기관은 성동구장애인종합복지관이다. 앱의 법적 운영 주체가 이 기관과 같다고 가정하지 않는다. 법정 보존 대상·기간과 고객지원/개인정보 담당 연락처는 운영 주체의 확인이 필요하다.

## 이번에 보완한 부분

- 만료 날짜가 잘못된 기관 소속·수리자·기기 배정·위치 동의는 권한을 허용하지 않는다.
- 요청 결과 재사용을 UID·App Check 앱·기관에 묶고, 주체 정보가 없는 과거 영수증은 거절한다. 배포 전에 기존 기록 호환성을 확인해야 한다.
- 주행 시작 시 기기 배정이 중복되거나 문서 ID와 내부 ID가 다르면 거절한다. 종료 시 주행 문서 경로와 내부 ID도 확인한다.
- release에서 App Check debug provider를 선택하지 않는다. 이전 계정의 비동기 토큰 결과를 새 계정에 반환하지 않는다.
- GPS 업로드가 abort에 반응하지 않아도 timeout 후 재시도 상태를 저장한다.
- Firebase Auth config plugin으로 iOS reCAPTCHA 복귀 scheme을 생성한다. APNs용 Background fetch/Remote notifications는 공식 지침에 따라 유지했다.
- 위치 권한 문구에 실제 서버 전송 목적을 포함하고 내부 인증 오류 원문 노출을 줄였다.

[검증 근거](../evidence/EVD-20260910-001-ios-release-hardening.md): mobile 270 tests, domain pure 43 / emulator 29 tests, Playwright 10 flows, mobile/domain typecheck, Android/iOS Expo export 통과. 이는 웹 demo·로컬 코드 결과이며 실기기 운영 E2E가 아니다. [권한 경계 조사](../incidents/2026-09-10-sev1-authorization-boundary.md)는 운영 영향 확인·배포가 남아 investigating 상태다.

## 제출 차단 목록과 완료 조건

추가 의존성 검토: Expo 57 권장 패치 9개를 정렬했고 audit high 30→0, moderate 9→1로 줄였다. 남은 uuid advisory는 조사한 경로에서 v4만 사용하지만 최종 공급망 검토가 필요하다. native Release 빌드에서 발견한 헤더 경로 생성 오류의 원인과 패치 후 검사 범위는 [EVD-20260910-002](../evidence/EVD-20260910-002-release-dependencies.md)에 기록했다. native 빌드 결과를 Expo export 성공과 혼동하지 않는다.

| 항목 | 현재 상태 | 제출 전 완료 조건 |
| --- | --- | --- |
| 계정 삭제 | 앱 내 진입·실제 삭제 처리 없음 | 기관 소속이 없는 Auth 계정에서도 접근, 최근 재인증·취소·재시도, Auth/연계 개인정보/GPS 삭제 또는 정당한 법정 보존, 완료 확인 |
| 개인정보 정책 | 법적 운영 주체·연락처·공개 URL 미확정 | 로그인 전 및 설정에서 읽기, 수집 항목·목적·제공처·국외 처리·보존·삭제·철회 설명과 실제 동작 일치 |
| 정확한 위치 동의 | 운영 consent 0, 앱에서 동의·철회 불가 | 서버 버전 동의·현재 상태 갱신, 거부해도 수리 기능 사용, 철회 시 즉시 수집 중지·전송 차단 |
| GPS 세션 복구 | 시작/종료 요청 및 local session 복구가 완전하지 않음 | 시작 응답 유실 시 같은 의도로 재시도; 로컬 중지 후 서버 실패를 durable outbox로 복구; logout/계정 변경 시 이전 기록 수집·재개 차단 |
| GPS 전송 운영 | 주행 명령 3개 및 gateway 미배포, 운영 trips 0 | 최소 IAM으로 배포, 실제 token·동의·기기 배정으로 저장/ACK, 500건 초과·offline·재접속·background·동의철회·보존/삭제 검증 |
| 기관 권한 운영 | 현재 tenant memberships 31; 운영 담당 역할·다기관 실로그인 미검증 | 승인된 담당자 계정 onboarding, 다른 기관 목록/수리자 접근 거절, 기관 변경 시 이전 화면·요청 상태 폐기 |
| Apple 서명 | Xcode 26.6, 유효 코드 서명 identity 0, 연결 iPhone 없음 | 유료 Team/App ID/App Store Connect 앱, 배포 서명·프로파일, signed archive 및 TestFlight 설치 |
| 전화 인증·App Check | reCAPTCHA scheme은 생성 확인, 실제 APNs/App Attest 미검증 | APNs 키·capability·Firebase App Check 등록; 실제 iPhone에서 APNs/브라우저 인증 양쪽 성공 |
| UI 완성도 | 웹 흐름 통과; native 접근성·iPad 미검증 | 실기기 Dynamic Type/VoiceOver/키보드/작은 화면, supportsTablet 유지 시 iPad; 동작 없는 알림·도움 항목 정리 |
| 아카이브 개인정보·암호 | 최종 signed archive 없음 | 모든 SDK manifest·required reason·tracking 여부·App Privacy·export compliance 실제 코드와 대조 |
| 심사 자료 | reviewer 인증/기관 연결, 공개 지원 URL·스크린샷·메타데이터 미완료 | reviewer용 승인된 fictional phone+고정 code, 연결 기기·기록, 검증된 Review Notes와 지원 연락처, 연령등급·출시 지역 |

서버 수정은 로컬에만 있다. 기존 제품 함수 5개는 운영에서 ACTIVE지만 신규 주행 함수와 gateway는 확인되지 않았다. 루트 JSON을 명시적 `cert()`로 사용하면 Firestore 조회는 가능하다. 과거 개인 ADC 조회 실패와 서비스 계정의 배포 권한을 혼동하지 않는다. 이번 읽기 전용 `testIamPermissions`에서는 runtime ActAs와 Cloud Run 생성/수정 권한이 허용됐지만 Cloud Build 생성·프로젝트 IAM 변경은 반환되지 않았다. 과거 ActAs 거절을 현재 차단 사유로 반복하지 않는다. 현재 대상 기관의 commandIdempotency 기록은 0건이다. 권한 확대·운영 재배포는 수행하지 않았다.

## 필요한 사용자 결정

1. 법적 운영 주체명, 고객지원 이메일, 개인정보 담당 연락처와 게시할 정책/지원 도메인.
2. 기관 기록의 삭제·법정 보존 범위와 기간. GPS bucket 30일 lifecycle만으로 앱/기록 전체의 보존 정책이 완성되는 것은 아니다.
3. Apple Developer Team 연결 및 실제 iPhone 제공, 심사 담당자와 reviewer용 계정 승인.

출시 지역·iPad 지원 여부·심사용 데이터는 운영 주체와 확정한다. 실제 이용자 계정/연락처/위치를 심사 자료에 넣지 않는다. 심사 계정과 기관 담당자의 권한을 임의로 부여하지 않는다.

## 공식 정책 재확인

2026-09-10 확인:

- [Apple SDK 최소 요구사항](https://developer.apple.com/news/upcoming-requirements/): 2026-04-28부터 Xcode 26 및 iOS 26 SDK 이상. 이 Mac의 Xcode는 하한 충족.
- [Apple 계정 삭제](https://developer.apple.com/support/offering-account-deletion-in-your-app/): 자동 생성 계정도 삭제 진입 필요. 단순 로그아웃/비활성화는 불충분. 처리 지연 시 기간과 완료 안내 필요.
- [Firebase iOS 전화 인증](https://firebase.google.com/docs/auth/ios/phone-auth): silent APNs와 reCAPTCHA fallback, Encoded App ID scheme, Background fetch/Remote notifications 필요.
- [Expo 57 Location](https://docs.expo.dev/versions/v57.0.0/sdk/location/): iOS Always 권한과 location background mode 필요. Allow Once와 영구 When In Use를 구별할 수 없고 앱 강제 종료 후 상시 수집을 보장하지 않음.

기타 심사 항목의 상세 기준은 [9월 5일 정책 검토](./APP_STORE_RELEASE_REVIEW_2026-09-05.md)를 참고하되 위 최신 구현/운영 확인 결과를 우선한다. 실제 제출 전 정책·최종 archive·App Store Connect 입력은 다시 대조한다.
