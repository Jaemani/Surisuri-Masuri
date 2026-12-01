# iOS App Store 출시 전 Apple 요구사항 — 2026-08-18 갱신

- `document_status`: draft
- `implementation_scope`: local
- `data_scope`: synthetic
- 범위: iOS App Store/TestFlight 출시 전 Apple 요구사항만 다룬다. 모든 외부 근거는 Apple의 공식 1차 자료이며 2026-08-18에 확인했다.
- 이 문서는 승인·제출·TestFlight·실기기·Apple 계정 준비가 완료됐다고 주장하지 않는다. 정책 요구사항, 저장소에서 확인한 사실, 사람이 제출 전에 확보할 증거를 구분한다.

## 판단

현재 `Mobility Reliability Dev`를 App Store에 제출하지 않는다. 2026-08-15의 Mac Simulator debug smoke는 존재하지만, runbook이 명시하듯 실제 iPhone, signing, release archive, TestFlight는 미검증이다. Mac의 Xcode 26.6은 Apple의 현재 업로드 하한(Xcode 26 이상 + iOS 26 SDK, 2026-04-28부터)을 충족한다([Apple Developer News](https://developer.apple.com/news/upcoming-requirements/)). 이것은 toolchain 증거일 뿐 Apple Developer Program, App Store Connect 역할, App ID, 계약 또는 심사 통과 증거가 아니다.

## 저장소에서 확인한 범위와 출시 증거

| 영역 | 저장소에서 확인한 사실 | 제출 전에 필요한 증거 |
| --- | --- | --- |
| 앱 식별·빌드 | Expo SDK 57, 이름 `Mobility Reliability Dev`, 버전 `0.1.0`, bundle ID `com.jaemani.mobilityreliability.dev`; `eas.json`은 없다. | 소유자가 승인한 production App ID/표시명/버전·build 번호, Apple Team signing, Xcode 26/iOS 26 release archive와 App Store Connect app record. Dev ID를 production ID로 전용하지 않는다. |
| 위치·카메라 | `app.json`은 iOS foreground/background location과 camera 설명을 선언한다. 위치 runtime은 사용자의 명시적 시작 뒤 background task를 시작하며 indicator를 켠다. QR 카메라는 수동입력 fallback을 둔다. | 실제 iPhone에서 권한 허용·거부·정밀 위치 off·Settings 복귀·잠금/background·stop·force-quit, QR camera, 배터리/접근성 결과. 수집·전송·보존·철회·삭제의 실제 동작과 사용자 설명. |
| 개발용 native 설정 | 이전 Expo introspection은 `UIBackgroundModes=fetch,location`, `NSAllowsArbitraryLoads`, Expo Dev Launcher Bonjour/local-network, 기본 microphone/motion usage descriptions를 보였다. `expo-dev-client`가 의존성에 남아 있다. | 최종 **archive**의 Info.plist, entitlements, 모든 privacy manifest와 bundled SDK 목록. 개발용 네트워킹/불필요 권한·설명·ATS 예외를 release artifact에서 제거 또는 정당화한다. Introspection은 archive 검사가 아니다. |
| 데이터·계정 | 기본 product source는 deterministic demo이고 production Firebase/Auth/App Check/HTTP upload는 README상 미연결이다. source search는 HealthKit/Clinical Health Records import를 찾지 못했으며, `expo-crypto`의 UUID/SHA-256 사용은 찾았다. | 출시 binary·서버·SDK별 실제 데이터 흐름, 제3자, TLS/암호화와 export-compliance 판단, privacy policy, 삭제/보존 이행 증거. source 검색은 법적 분류나 binary 부재 증명이 아니다. |
| UI·메타데이터 | Simulator UI 검증은 있으나 runbook은 VoiceOver, physical device, screenshots, App Review/TestFlight를 미검증으로 둔다. | 각 지원 기기 screenshot, 한국어/출시 지역 metadata, support URL, privacy URL, age-rating questionnaire, content-rights 답변, reviewer contact/note, review credential 또는 demo mode. |

## 필수 제출·심사 게이트

1. **완성된 심사용 build와 review access.** App Review 제출물은 최종본, 완전한 metadata·동작 URL, 실기기 bug/stability 테스트가 필요하다. 로그인이 있으면 동작하는 demo account와 backend를 제공해야 하며, 법적/보안상 불가하면 Apple 사전승인 아래 full-feature demo mode를 제공할 수 있다. 불완전·crash binary는 거절된다([App Review 2.1(a)](https://developer.apple.com/app-store/review/guidelines/#app-completeness)). 현재 production login/backend가 없다는 기록은 심사 가능성을 뜻하지 않는다. 로그인 출시 여부를 먼저 확정하고, 해당하면 credential·계정 생성/삭제·backend uptime을 Review Notes에 제출할 증거로 준비한다.

2. **App Store Connect 필수 metadata.** Apple은 제출 전 required metadata와 build 선택을 요구한다([Submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app)). 공식 required-properties 표에는 최소 Age Rating, Content Rights, Support URL, Privacy Policy URL, Description이 required로 표시된다([required properties](https://developer.apple.com/help/app-store-connect/reference/app-information/required-localizable-and-editable-properties)). iOS product page에는 지원 기기/locale에 맞는 실제 screenshot 1–10장을 upload하고, app preview는 optional(기기 크기/언어별 최대 3개)이다([screenshots](https://developer.apple.com/help/app-store-connect/manage-app-information/upload-app-previews-and-screenshots)). 현재 이 console metadata와 capture artifact는 확인되지 않았다.

3. **Age rating.** App Information questionnaire의 모든 content-frequency 질문을 답하고 계산 rating을 저장해야 한다. Unrated app은 App Store에 publish할 수 없으며, Apple의 새 age-rating questionnaire 전환은 2026-01-31 이후 submission-blocking이다([Set an app age rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating), [Apple Developer News](https://developer.apple.com/news/upcoming-requirements/)). Kids category/상향 override는 별도이며 Kids를 고르면 승인 후 되돌릴 수 없고 후속 업데이트도 Kids rules를 따른다. 한국 출시 시 Apple이 GRAC rating 차이를 통지하면 RCN과 새 version submission이 필요할 수 있다. 이 앱의 rating/지역/대상연령은 source만으로 결정하지 않는다.

4. **App Privacy nutrition label과 privacy policy.** App Store 배포 앱은 App Store Connect에서 data handling을 설명해야 하고, 앱 및 통합한 third-party partner의 practices를 모든 platform에서 포괄·정확하게 답해야 한다. iOS privacy-policy URL도 필수다([Manage app privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy)). 별도로 App Review 5.1.1(i)는 App Store Connect **및 앱 안의 쉽게 찾을 수 있는 위치**에 policy link를 두고, data collection/use, third parties의 동등한 보호, retention/deletion, consent revoke/data deletion request를 명시하도록 한다([Guidelines](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage)). 현재 policy URL, in-app route, final data inventory, third-party inventory, label answers는 증거가 없다.

5. **Privacy manifest와 required-reason APIs는 label과 별개다.** Required-reason API를 쓰는 app code 또는 third-party SDK는 해당 executable/dynamic library의 bundle privacy manifest에 API category와 정확한 approved reason을 선언해야 한다. 이유 없는 upload는 2024-05-01부터 App Store Connect가 받지 않으며, declared reason 밖의 사용·tracking은 금지된다([Apple required-reason API](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)). Apple이 지정한 common third-party SDK가 포함되면 privacy manifest와 SDK signature 요구도 적용된다([third-party SDK requirements](https://developer.apple.com/support/third-party-SDK-requirements/)). `ios.privacyManifests` 설정이 없다는 사실만으로 bundled Expo/RN SDK manifest의 적합성을 판정할 수 없다. final `.ipa`를 열어 모든 `PrivacyInfo.xcprivacy`, required-reason API, tracking domain, collected-data declaration, listed SDK signature를 inventory하고 App Privacy answer와 대조한다.

6. **Location, camera, consent.** Location은 app feature에 직접 관련될 때만 쓰고, 수집·전송·사용 전에 알리고 consent를 얻으며 앱 안에서 목적을 설명해야 한다. location API를 emergency service 또는 vehicle autonomous control에 쓰면 안 된다([5.1.5](https://developer.apple.com/app-store/review/guidelines/#location)). Background service도 본래 목적에만 쓸 수 있다([2.5.4](https://developer.apple.com/app-store/review/guidelines/#software-requirements)). 따라서 이 앱은 ‘사용자가 시작한 이동 기록’과 background tracking이 직접 필요한 이유, 정확도/cadence, 표시 indicator, stop/withdraw 경로를 iPhone evidence와 review note로 입증해야 한다. Camera 설명도 final Info.plist와 실제 prompt에서 QR public-code 목적과 일치해야 한다. 일반 OS permission prompt만으로 privacy policy/consent/retention 설명을 대체했다고 판단하지 않는다.

7. **Account deletion과 login.** 출시판이 account creation을 지원하면 in-app account deletion을 제공해야 한다. 삭제는 법적으로 보존해야 하는 data를 제외한 account-associated data를 제거해야 하며, 일반 앱은 phone/email/support escalation을 deletion 조건으로 삼지 않아야 한다([Offering account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/), [5.1.1(v)](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage)). Primary account에 third-party/social login을 쓰면 Apple이 정한 privacy-preserving equivalent login option을 제공해야 하며, 해당 4.8 예외인지도 확인해야 한다([4.8](https://developer.apple.com/app-store/review/guidelines/#login-services)). 현재 source는 production primary login을 구현한 증거가 없으므로 위는 **조건부** gate다. 출시 로그인 방식·account origin·삭제 대상(backend/third party 포함)과 Review demo access를 사람 소유자가 확정해야 한다.

8. **Health/medical research와 legal consent는 조건부.** 현재 source에는 Apple health API import가 확인되지 않았고 ‘health’라는 화면 문구는 기기 상태를 뜻한다. 이를 HealthKit/medical data가 없다는 최종 binary 판정으로 사용하지 않는다. HealthKit, Motion/Fitness health data, medical data 또는 health human-subject research를 출시판에 추가하면 health data의 advertising/data-mining 금지, 구체 data disclosure, iCloud personal-health storage 금지, research consent와 independent ethics review rules가 적용된다([5.1.3](https://developer.apple.com/app-store/review/guidelines/#health-and-health-research)). 위치·계정·개인정보에도 applicable law 및 Apple Developer Program License Agreement 준수가 필요하다([privacy preamble](https://developer.apple.com/app-store/review/guidelines/#privacy)). 법적 consent 문구/연령/지역 적법성은 source code가 아닌 책임 있는 privacy/legal owner의 검토 증거가 필요하다.

9. **Export compliance/encryption.** Apple은 encryption을 사용·접근·포함·구현한 app을 upload/test/distribute하려면 App Store Connect에서 export-compliance requirements를 판단하도록 한다. 새 version마다 encryption 질문이 있으며, 필요하면 documentation approval 뒤 beta/release build에 attach한다([Export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance)). `expo-crypto` UUID/hash 또는 미래 TLS endpoint만으로 exempt/non-exempt·CCATS 필요 여부를 추정하지 않는다. final binary, server communication, SDK encryption inventory와 authorized legal/export 답변(필요시 Info.plist setting/approved document)을 보관한다.

10. **EU DSA trader status.** Apple은 EU 배포 여부와 관계없이 모든 developer가 trader status를 선언하도록 한다. EU App Store에서 trader로 배포하면 verified display contact information(address/phone/email), payment details(미입력 시), EU-law-compliance certification이 필요하다. Account Holder/Admin이 status를 관리하며 trader product page에는 Labels and Markings URL도 넣을 수 있다([EU DSA trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements)). 개인/조직 여부만으로 결론 내리지 말고 owner/legal counsel이 status와 EU availability를 확정한다.

## TestFlight와 접근성: 제출 전 확인하지만 다른 성격의 게이트

- **External TestFlight.** External tester는 최대 10,000명이며, external group/build/invitation이 필요하다. TestFlight App Review에 처음 내는 build는 full review를 받고, 같은 version의 뒤 build는 받지 않을 수 있다. feedback email/contact information도 필요하다([Invite external testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers)). 따라서 external pilot 전에 build, test information, export-compliance answer, reviewer access 및 approval evidence를 준비한다. Internal-only distribution과 App Store submission은 별도로 관리한다.
- **Accessibility Nutrition Labels.** 이 label은 현재 voluntary이며 향후 new app/update에 required가 될 예정이라고 Apple이 안내한다. iOS 26+ product page에 표시되며, label support를 선언하기 전에는 device별 audit가 필요하다. 선언한 feature로 사용자가 first launch, login, purchase, settings를 포함한 app의 모든 common task를 완료할 수 있어야 하고, 응답은 정확·최신이어야 한다([Accessibility Nutrition Labels](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels)). 그러므로 label을 제출하려면 VoiceOver, Voice Control, Larger Text, contrast, Reduce Motion 등 해당 claim별 actual-device matrix가 필요하다. 현재 runbook의 VoiceOver/physical iPhone 미검증 상태에서는 support claim을 만들지 않는다.

## 제출 순서와 최소 증거 묶음

1. Owner가 Apple Developer membership/agreements, Account Holder·Admin·App Manager 권한, production App ID와 EU distribution/trader 판단을 확인한다.
2. Release-only native config를 만들고 signed archive를 생성한다. Archive에서 Info.plist/ATS/entitlements/permissions, all SDK privacy manifests/required reasons, encryption inventory를 검토한다.
3. 실제 iPhone에서 location/camera/background lifecycle·accessibility common tasks를 실행하고 redacted 결과를 남긴다. Simulator 결과로 대체하지 않는다.
4. Final data map를 기반으로 privacy policy(in-app + URL), App Privacy label, consent/withdrawal/retention/deletion procedure, conditional account deletion/login path를 privacy/legal owner가 승인한다.
5. App Store Connect에서 required metadata, screenshots, age rating, content rights, export compliance, review contact/notes 및 reviewer demo access를 완성하고 build를 선택해 review에 제출한다.
6. External TestFlight를 쓸 경우에는 그 review가 승인된 build와 test information으로 시작한다. Production App Review와 별개의 status/message를 보존한다.

## Sources and recheck rule

All sources in this document are Apple official primary materials, accessed **2026-08-18**: App Review Guidelines; Apple Developer News; Apple Developer Documentation; App Store Connect Help. Apple changes policies, accepted API reasons, OS/SDK floors, and required metadata; recheck these exact pages immediately before each TestFlight external-review or App Review submission.
