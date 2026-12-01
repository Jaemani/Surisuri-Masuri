# 수리수리마수리 — App Store 리젝 사전 예방 검토

- 조사일: 2026-09-20
- 상태: draft — 공식 정책 조사 및 출시 게이트 제안. 구현 완료·심사 통과 보고서가 아니다.
- 대상: 개발 담당자, 서비스 운영 책임자
- 기준: 이날 직접 조회한 Apple 공식 문서. App Review Guidelines 페이지의 최종 갱신 표시는 2026-06-08이다. 제출 직전 다시 대조한다.
- 기존 구현 점검: [2026-09-10 출시 검토](../plans/APP_STORE_RELEASE_REVIEW_2026-09-10.md). 과거 미완료 항목의 현재 상태는 별도 코드·운영 검증으로 갱신해야 한다.

## 결론

회원 탈퇴, 실제 문의 수단, 정식 서비스 수준의 완성도는 모두 맞는 점검 항목이다. 다만 탈퇴 버튼만 추가하거나 화면에서 ‘베타’ 문구만 지우는 것으로 충족되지 않는다. 서버의 실제 삭제, 접근 가능한 지원·정책 페이지, 작동하는 운영 백엔드, 심사자가 모든 핵심 기능을 확인할 수 있는 계정이 필요하다. 아래는 **의무 조건**과 **프로젝트의 권고 구현 방식**을 구분한 체크리스트다. 승인 보장은 아니다.

## 1. 우선 차단해야 할 리젝 사유

| 항목 | 공식 의무·근거 | 이 프로젝트의 제출 게이트 |
| --- | --- | --- |
| 회원 탈퇴 누락 | 5.1.1(v), [계정 삭제 안내](https://developer.apple.com/support/offering-account-deletion-in-your-app/): 계정 생성 지원 앱은 앱 안에서 삭제를 시작할 수 있어야 한다. 자동 생성·게스트 계정도 포함된다. | 설정에서 삭제 접근 가능. 전화 인증 후 기관에 연결되지 않은 계정도 삭제 가능. Firebase Auth만 지우거나 소속만 비활성화하지 않고 연계 개인정보·GPS 처리까지 완료해야 한다. |
| 탈퇴를 문의로 대체 | 같은 안내: 일반 앱은 전화·이메일·고객센터를 반드시 거치게 하면 안 된다. 고도로 규제된 산업에만 추가 고객지원 흐름 예외가 있다. | 수리 앱을 임의로 의료 서비스 예외로 간주하지 않는다. 필요 시 재인증·최종 확인은 가능하나 불필요한 반복 단계는 금지한다. |
| 개인정보처리방침 누락 | [5.1.1(i)](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage): 앱 안의 쉬운 접근 경로와 App Store Connect 정책 URL 모두 필요하다. | 로그인 전 및 설정에서 공개 HTTPS 정책 열기. 수집 항목·목적·수집 방식·제3자 보호·보존·삭제·동의 철회를 실제 동작과 맞춘다. |
| 문의 수단 부재 | [1.5](https://developer.apple.com/app-store/review/guidelines/#developer-information), [Support URL 필드](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/): 앱과 지원 URL에 쉽게 연락할 수 있는 실제 최신 연락처가 필요하다. Support URL은 필수다. | 앱 내 문의 진입 및 로그인 없이 열리는 지원 웹페이지. 실제 수신되는 운영 이메일 등 연락 수단과 운영 주체 표시. 비어 있는 문의 폼·존재하지 않는 주소 금지. 별도 티켓 시스템이나 문의 폼 자체가 필수라는 뜻은 아니다. |
| 미완성·베타·가짜 동작 | [2.1, 2.2](https://developer.apple.com/app-store/review/guidelines/#performance): 최종 버전·작동 URL·실기기 안정성 필요. 데모·베타·체험판은 App Store 대신 TestFlight 대상이다. | 부스 웹 목업과 제출 바이너리를 분리한다. 운영 앱에 새로고침 시 사라지는 수리 기록, 무동작 버튼, 가짜 알림 토글, 미구현 분석의 결과값을 넣지 않는다. 미완성 기능은 출시 범위에서 제거하고 설명·스크린샷도 함께 수정한다. |
| 심사자가 로그인·조회 불가 | Before You Submit 및 2.1: 심사에 전체 접근을 제공하고 백엔드를 켜 둔다. 로그인 정보·샘플 QR 등 필요한 자료 제공. | 실제 이용자 정보 없는 심사용 기관·이용자/수리자 계정·기기·수리 기록을 제공. SMS 인증이 개발자 휴대폰이나 현장 승인을 기다리지 않게 준비하고, QR 없이 코드 입력 경로도 검증한다. |
| 위치 수집 설명·동의 부족 | [5.1.1(ii–iv), 5.1.2(i), 5.1.5](https://developer.apple.com/app-store/review/guidelines/#privacy): 기능에 직접 관련된 위치만, 수집·전송·사용 전 고지·동의, 이해하기 쉬운 철회 경로, 불필요한 권한 강요 금지. | OS 권한 외에 기관에 전달되는 위치의 목적·범위·보존을 설명. 거부해도 수리 조회·접수 사용. 철회·로그아웃 시 기록 중지와 대기 전송 처리까지 검증. |
| 과도한 백그라운드 사용 | [2.5.4](https://developer.apple.com/app-store/review/guidelines/#software-requirements): 백그라운드 모드는 정해진 목적에만 사용한다. | 주행 시작 후 위치 기록, 종료 후 중지를 실기기에서 확인하고 Review Notes에 필요성을 설명. Firebase 전화 인증용 모드와 위치 기록용 모드를 구분한다. ‘항상 수집’을 보장하지 않는다. |
| 개인정보 표시·SDK 누락 | [App Privacy](https://developer.apple.com/app-store/app-privacy-details/), [SDK 요건](https://developer.apple.com/support/third-party-SDK-requirements/), [Required Reason API](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api): 실제 앱 및 SDK의 수집과 manifest가 일치해야 한다. | 최종 archive의 SDK manifest·API 사유를 검사. 전화번호·식별자·정밀 위치·수리 입력·사진 등 실제 전송하는 항목, 사용자 연결 여부, 목적을 조사하여 App Privacy 응답. 정책 URL과 manifest는 서로를 대체하지 않는다. |
| 기관 경계·개인정보 노출 | [1.6](https://developer.apple.com/app-store/review/guidelines/#data-security): 무단 사용·공개·접근 방지 조치 필요. | 다른 기관의 이용자·수리 기록·GPS에 접근 불가. 역할 위조·탈퇴 후 토큰·기관 변경 시 캐시 누출까지 테스트. 심사 자료에 실제 이용자 연락처·위치를 넣지 않는다. |

계정 삭제는 즉시 자동 처리만 허용되는 것은 아니다. Apple은 지연·수동 처리도 허용하지만 **예상 기간과 완료 확인**을 안내하도록 한다. 법률상 보존 의무가 있는 데이터만 예외로 유지하고, 그 범위·기간을 사용자에게 알린다. ‘기관 운영에 필요하므로 전부 영구 보관’은 법적 근거를 대신하지 못한다. 삭제 실패를 성공으로 표시하거나 Firebase Auth 삭제 후 남은 데이터 작업을 유실하면 안 된다. 이 문서는 보존 의무 자체에 대한 법률 판단은 하지 않는다. [계정 삭제 FAQ](https://developer.apple.com/support/offering-account-deletion-in-your-app/)

## 2. 심사용 로그인과 기능 설명

Apple은 만료되지 않는 심사용 계정을 요구하며 추가 계정은 Notes에 적도록 안내한다. 이 앱은 이용자와 수리자의 권한이 다르므로 각각의 로그인 방법, 기관 연결 상태, 샘플 보장구 QR/입력 코드, 수리 접수·처리 경로를 제공하는 것이 적절하다. 기관 관리자 웹 대시보드가 모바일 기능 확인에 꼭 필요하면 접근 방법도 설명한다. [플랫폼 버전 정보 — App Review Information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)

Firebase의 별도 심사용 전화번호·검증 코드 구성을 선택한다면 운영 관리자나 실제 이용자 권한을 주지 않고 제한된 심사용 데이터만 연결해야 한다. 이는 **권고 구현 방식**이며 Apple이 Firebase 고정 코드를 의무화한 것은 아니다. 앱 전체 인증이나 App Check를 해제하는 방식으로 심사 접근성을 해결하지 않는다.

법적·보안상 심사 계정을 줄 수 없어 내장 데모 모드로 대신하려면 **2.1(a)에 따른 Apple 사전 승인**을 받아야 하며 전체 기능을 보여줘야 한다. 부스 데모 URL만 제출하거나 심사자에게만 오류를 숨기는 것은 대체책이 아니다. [2.1](https://developer.apple.com/app-store/review/guidelines/#app-completeness)

## 3. Apple 로그인, 위치 분석, 건강 관련 오해 방지

- **전화번호 인증만으로 Apple 로그인이 자동 의무화되지는 않는다.** 4.8은 제3자·소셜 로그인을 주 계정 인증에 사용하는 경우를 규정하며 자체 계정 시스템과 기존 교육·기업 계정 등 예외가 있다. Firebase를 인증 인프라로 쓴다는 사실과 Google 계정 로그인을 제공한다는 것은 다르다. 전화 OTP만 제공하는 현재 설계에는 이 조항만을 이유로 Apple 로그인을 추가할 필요가 없다는 해석이다. 향후 Google·카카오 등 소셜 로그인을 추가하면 다시 판단한다. [4.8](https://developer.apple.com/app-store/review/guidelines/#login-services)
- **GPS 기관 분석이 곧 광고 추적은 아니다.** Apple의 tracking 정의에 해당하는 교차 서비스 광고 목적 연결·데이터 브로커 공유 등이 있는지 별도 확인한다. 위치 수집 동의와 ATT는 다른 문제다. tracking이 없더라도 위치 수집·서버 저장은 App Privacy에 신고해야 한다. [App Privacy](https://developer.apple.com/app-store/app-privacy-details/)
- **수리 이력 앱을 의료기기로 단정하지 않는다.** 다만 건강 진단·사고 예측·안전 보장 등 입증되지 않은 주장을 넣으면 정확성·신체 위해 조항 검토가 필요하다. 분석 기능이 미구현이면 마케팅에서도 완성 기능처럼 소개하지 않는다. [1.4, 2.3](https://developer.apple.com/app-store/review/guidelines/)
- **제출 주체는 별도 확인이 필요하다.** 5.1.1(ix)는 고도로 규제된 서비스 또는 민감한 사용자 정보를 요구하는 앱을 서비스 제공 법인이 제출하도록 규정한다. 장애 관련 정보·정밀 위치·복지관 이용자 정보를 다루는 범위를 고려해 개인 개발자 명의와 실제 운영 주체가 맞는지 확인해야 한다. 모든 수리 앱이 개인 계정으로 거절된다는 단정은 하지 않지만, 개인 가입 결제만으로 해결됐다고 간주해서도 안 된다. [5.1.1(ix)](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage)

## 4. 성동구 기관 대상 배포 방식 결정

| 방식 | 적합한 상황 | 유의점 |
| --- | --- | --- |
| 일반 공개 App Store | 여러 기관의 일반 이용자가 검색·설치할 서비스 | 현재 한 기관만 지원한다는 점과 가입·기관 연결 절차를 정확히 설명. 제한된 이용 대상이라는 이유만으로 무조건 리젝되는 규칙은 아니다. |
| Unlisted App | 기관 이용자 개인 휴대폰에 링크로 배포하고 검색 노출이 불필요할 때 | 별도 신청·정식 App Review 필요. 링크를 아는 누구나 다운로드하므로 기관 권한 검사는 필수. 베타·출시 전 상태는 허용되지 않는다. |
| Private / Custom App | 지정 기관의 Apple Business 또는 Apple School Manager를 통한 배포 | 기관 Organization ID 등 운영 기반 필요. 승인 뒤 공개↔비공개 전환에는 새 앱 레코드와 재제출이 필요하다. |

현재 서비스 대상만 보고 비공개 배포를 임의로 선택하지 않는다. 기관 담당자뿐 아니라 이용자 개인 휴대폰에도 배포할지, 향후 다른 기관을 추가할지 확인하여 결정한다. [배포 방식 공식 안내](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/set-distribution-methods/) · [Unlisted 안내](https://developer.apple.com/support/unlisted-app-distribution/)

## 5. 제출 전 검증 게이트

아래 체크는 아직 완료 표시가 아니다. 각 항목은 최종 release 빌드와 운영 환경에서 증거를 남긴 뒤 닫는다.

- [ ] 신규 전화 인증, 기존 계정 로그인, 소속 없는 계정 안내와 탈퇴, 세션 만료 후 복구.
- [ ] 이용자 접수 → 권한 있는 수리자 조회·처리 → 이력 재조회까지 서버에 영속 저장.
- [ ] 탈퇴 확인·재인증·재시도, 연계 데이터 처리, 완료 알림, 기존 토큰과 로컬 GPS 재사용 차단.
- [ ] 위치 거부·한 번 허용·정확도 제한·앱 전환·화면 잠금·오프라인·재접속·동의 철회 테스트.
- [ ] QR 카메라 거부 시 코드 입력 가능, 잘못된 코드·다른 기관 코드·존재하지 않는 기기의 안전한 처리.
- [ ] 작은 iPhone, 키보드, 큰 글자, VoiceOver, 오류·빈 화면·느린 네트워크 점검. iPad 지원을 선언한다면 해당 레이아웃·스크린샷 검증.
- [ ] 운영 바이너리에 mock 전환·가짜 성공·미완성 메뉴·내부 디버그 인증이 없고, 부스 웹 빌드와 분리됨.
- [ ] 로그인 전/후 정책·지원 URL 정상 접근, 실제 문의 수신 확인, 설명과 서버 보존·삭제 동작 일치.
- [ ] 최종 signed archive의 개인정보 manifest, SDK 서명 적용 여부, Required Reason API 사유, App Privacy, 암호화 수출 규정 응답 대조.
- [ ] 현재 SDK 하한 충족: 2026-04-28부터 Xcode 26 이상 및 iOS/iPadOS 26 SDK 이상. 최신 연령등급 질문·출시 지역도 작성. [Apple 제출 요구사항](https://developer.apple.com/news/upcoming-requirements/)
- [ ] reviewer 계정·기기 코드·QR·역할별 설명, 개인정보 없는 실제 앱 스크린샷, 지원 연락처와 서비스 대상 안내 준비.

SDK 목록에는 FirebaseAuth, FirebaseCore, FirebaseFirestore, FirebaseInstallations, FirebaseMessaging, hermes 등이 포함된다. 목록에 있는 SDK는 privacy manifest가 필요하며, **SDK 서명 의무는 해당 SDK를 바이너리 의존성으로 사용하는 경우**에 적용된다. manifest에 승인된 API 사유 코드를 아무 값이나 복사하는 대신 실제 사용과 일치시킨다. [SDK 요건](https://developer.apple.com/support/third-party-SDK-requirements/) · [Required Reason API](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)

## 6. 운영 책임자가 결정해야 할 사항

1. **법적 운영 주체와 제출 계정**: 성동구장애인종합복지관은 현재 이용 기관이다. 앱 운영 주체·개인정보처리자가 자동으로 그 기관인 것은 아니다. 서비스 제공 주체와 Apple 개인/법인 계정 적합성을 확인한다.
2. **실제 지원·개인정보 연락처**: 담당자가 읽는 이메일, 필요한 법적 주소·전화번호, 공개 정책/지원 도메인. 임의 생성·기관 연락처 무단 차용 금지.
3. **삭제·보존 정책**: 이용자/수리자 계정과 기관 공동 수리 이력의 관계, 법률상 보존 대상·근거·기간, 위치 원본·집계·로그·백업 삭제 방식. 계정 삭제를 이유로 기관 전체 기록을 무조건 삭제해서도 안 된다.
4. **위치정보 제공·분석 목적**: 기관별 열람자, 원본 또는 집계 제공 범위, Firebase 등 수탁/국외 처리, 동의 철회 효과. 법적 위치정보 의무는 국내 운영 전문가 검토가 별도로 필요하다.
5. **배포 대상·방식**: 현재 기관만인지, 개인 휴대폰 설치가 필요한지, 일반 공개/Unlisted/Private 중 어떤 방식을 채택할지, 출시 국가와 미성년 이용 여부.
6. **심사 계정 승인과 실기기 검증 담당자**: 실제 개인정보 없이 심사에 필요한 권한·데이터를 제공하고 이동·백그라운드 동작을 점검할 사람.

이 결정이 없으면 기술적으로 화면을 만들 수 있어도 사실에 맞는 개인정보처리방침·지원 안내·App Store 개인정보 신고를 최종 확정할 수 없다. Apple 개발자 등록 승인 대기와 별개로 코드·테스트·자료 초안은 준비할 수 있지만, 최종 제출 가능 판정은 위 게이트를 통과한 뒤 내린다.
