# App Review 준비 메모 — 2026-10-15

상태: 초안. 제출 여부, 테스트 계정, 실제 빌드 작동 검증 완료를 뜻하지 않는다. 개인정보나 인증 코드는 이 파일에 저장하지 않는다.

## Review Notes 입력용 핵심 설명

수리수리마수리는 참여 기관에 연결된 전동보장구 이용자와 수리 담당자의 수리 요청 및 이력 관리 앱입니다. 현재 대상 기관은 성동구장애인종합복지관입니다. 역할과 소속 기관은 서버에서 승인하며, 앱에서 임의 변경하지 않습니다.

이용자 흐름: 전화번호 인증 → 등록된 보장구 정보 확인 → 수리 메뉴에서 고장 증상과 요청 입력 → 접수 상태 및 수리 이력 확인.

수리 담당자 흐름: 별도 승인 계정으로 인증 → 배정된 수리 요청 확인 → 기기 QR 또는 식별 코드 확인 → 수리 업무와 항목 기록. QR 촬영 권한은 코드 인식에 사용됩니다.

지원 페이지: https://surisuri-support.web.app/
개인정보 처리방침: https://surisuri-support.web.app/privacy.html
문의: leejaeman0227@gmail.com

계정 삭제와 위치 기능의 안내 문구는 최종 빌드와 운영 E2E 확인 후 추가한다. 아직 작동하지 않는 자동 삭제·GPS 기능이 작동한다고 적지 않는다. 이 앱을 베타라고 바꾸어 부르는 것으로 완성도 요건을 대신하지 않는다.

## 심사 로그인 구성안 — 실서비스 인증, 별도 안전한 데이터

현재 release 파일과 사전검사 문서에는 사용 가능한 심사 전화번호/고정 코드가 없다. Auth의 실제 사용자 번호를 출력하거나 운영 이용자 계정을 심사에 재사용하지 않았다.

Firebase 공식 iOS Phone Auth 문서에 따른 설정: Firebase Console → Authentication → Sign-in method → Phone → Phone numbers for testing. 허구의 테스트 전화번호와 6자리 고정 코드를 등록한다. 일반 사용자 번호를 등록하지 않는다. 고정 코드는 비공개 심사 정보에만 전달하고 저장소에 커밋하지 않는다. 전화 인증 테스트 사용자도 실제 서명된 Firebase ID token을 가지므로 권한 격리를 생략하면 안 된다.

2026-10-15 읽기 전용 Auth 검사: 사용자 43명, displayName에 심사/reviewer 표시가 있는 사용자 0명. 표시가 없다고 심사 계정이 없다는 뜻은 아니다. 전화번호/이름/UID/인증 코드 원문은 출력하지 않았으며, 테스트 전화번호 설정 여부는 미확인이다.

현재 `normalizeKoreanPhoneNumber`는 +82 및 국내 0 시작 번호만 허용한다. 미국 허구 번호를 쓰려면 명시적으로 국제 E.164 입력을 지원하는 수정과 회귀검사가 필요하다. 사용 여부를 모르는 국내 실번호를 임의로 테스트 번호에 등록하지 않는다.

운영 바이너리에 `appVerificationDisabledForTesting`나 AppCheck debug provider를 넣지 않는다. AppAttest/DeviceCheck는 최종 실기기 환경에서 계속 검증해야 한다. 테스트 Phone 번호가 AppCheck를 자동으로 면제하지 않는다.

필요한 두 인증 주체: 이용자용 UID, 수리자용 UID. 각각 서버 membership에 단일 모바일 역할을 배정한다. 이용자는 안전한 심사 전용 person/device/assignment 및 요청 데이터에만 연결하고, 수리자는 그 기기에 관한 요청만 배정받는다. 운영 개인정보 열람 권한을 주지 않는다. 기관 관리자/감사자 권한은 부여하지 않는다.

현재 모바일은 하나의 `EXPO_PUBLIC_FIREBASE_TENANT_ID`를 사용한다. 심사 전용 tenant를 만들기만 하면 기존 바이너리가 자동으로 선택하지 않는다. 안전한 선택지는 다음과 같다.

1. 일반 계정의 승인 membership을 서버에서 해결하고, 테스트 UID에는 심사 tenant만 반환하는 tenant discovery를 구현해 새 빌드로 검증한다. 테스트 사용자뿐 아니라 정상 기관 계정도 회귀검사한다.
2. 기존 단일 기관을 유지한다면, 같은 기관 내 심사 전용 person/device/assignment를 생성하고 beneficiary/repairer projection이 해당 데이터만 내보내는지 검증한다. 기관 전체 권한을 가진 계정은 사용하지 않는다. 운영 오접수 방지를 위해 심사 fixture 업무를 실제 수리 배정 대상과 분리한다.

어느 방식을 채택하든 테스트 UID 생성과 권한 부여는 실제 외부 상태 변경이다. root 담당자가 승인된 범위에서 실행하며, 이 메모 작성 중에는 생성하지 않았다. 독립된 심사 데이터 삭제/복구와 고정 코드 회전도 준비한다. 회원 탈퇴 검사는 재생성 가능한 별도 테스트 UID로 한다.

심사 정보 입력 후 최소 검증: 새 설치 → 고정 코드 로그인 → 이용자 정보 확인/요청 저장/재로그인 후 유지 → 수리자 계정 전환/배정된 요청 처리 → 다른 이용자·기관 자료 접근 거부. 두 계정 모두 Apple 심사 기간에 만료되지 않도록 관리한다.

## 스크린샷과 기능 범위

`artifacts/approved-logo-screenshots`는 Expo Web 부스 화면 캡처다. 화면 크기를 iPhone/iPad와 같게 맞춰도 native Firebase 로그인 및 작동 증거가 되지 않는다. App Store에는 최종 native 빌드를 iPhone 및 지원 iPad 시뮬레이터/실기기에 실행하여 캡처한다. 복지관 웹 대시보드를 iOS 앱 스크린샷으로 올리지 않는다. 개인정보는 심사 전용 자료로 대체한다.

현재 위치 소스는 수동 시작과 서버 동의 revision 검사를 갖지만, 동의 생성/철회와 서버 배포·업로드를 확인하지 못했다. 출시 전 완성하려면 동의 안내/선택/철회, UID별 녹화 종료, 로그아웃 중지, 오프라인 복구 및 삭제까지 검증한다. 이번 버전에서 제외하려면 미완성 버튼과 서버 업로드 경로를 실제로 비활성화하고 소개/개인정보 답변도 그 범위와 맞춘 새 빌드를 만들어야 한다. 소스만 남은 기능을 모델 발표 성과나 출시 작동 기능으로 표현하지 않는다.

## 근거

- Apple App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Apple App Privacy: https://developer.apple.com/app-store/app-privacy-details/
- Firebase iOS phone authentication / fictional test numbers: https://firebase.google.com/docs/auth/ios/phone-auth
- Firebase SDK disclosure: https://firebase.google.com/docs/ios/app-store-data-collection
- 소스: `apps/mobile/src/product/firebaseRuntime.native.ts`, `repository.ts`, `apps/mobile/src/telemetry/useTripRecorder.ts`, `services/domain-command/src/projection-store.ts`, `firebase-store.ts`.
- 미완료 게이트: `release/app-store-readiness.json`; 오래된 사전검사: `docs/evidence/EVD-20260920-001-review-preflight.md`.
