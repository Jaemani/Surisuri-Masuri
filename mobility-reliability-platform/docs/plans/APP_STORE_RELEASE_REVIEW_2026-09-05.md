# 수리수리마수리 iOS App Store 출시 검토 — 2026-09-05

- `document_status`: release gate review
- `reviewed_at`: 2026-09-05 KST
- `app`: 수리수리마수리
- `bundle_id`: `com.jaemani.surisurimasuri`
- `firebase_project`: `soo-ri`
- 근거 범위: Apple Developer, App Store Connect Help, Firebase 공식 문서만 사용했다.

## 결론

**현재 상태로 App Store 심사에 제출하면 안 된다.** Native 앱이 실제 Firebase 프로젝트를 사용하도록 하는 클라이언트 코드는 들어갔지만, “운영 연결 완료”를 입증하는 실기기 종단 간 시험과 출시용 Apple/Firebase 설정이 남아 있다. 계정 삭제와 개인정보 처리방침도 아직 구현·게시되지 않아 Apple 심사 차단 사유가 된다.

가장 중요한 판단은 다음과 같다.

1. Firebase 연결은 **운영 Functions 배포 완료, 실기기 종단 간 검증 미완료**다. 전화번호 인증, ID token, App Check token, Functions 요청 코드는 실제 프로젝트를 바라보고, 제품 endpoint 5개는 운영에 배포되어 무인증 요청을 차단한다. 실제 iPhone에서 로그인부터 업무 명령까지 성공한 증거는 아직 없다.
2. 현재 전화번호 로그인은 첫 로그인 시 Firebase 계정을 생성한다. 따라서 Apple의 앱 내 계정 삭제 의무가 적용된다.
3. 로그인 방식이 Firebase 전화번호 인증뿐이라면 Sign in with Apple은 필요하지 않다. Google/Facebook 같은 제3자·소셜 로그인을 추가할 때 다시 판단한다.
4. App Attest/App Check 자체는 App Store 의무가 아니지만, 이 앱은 서버가 App Check token을 요구하도록 구현되어 있으므로 출시 기능의 필수 운영 의존성이다.

## 1. 현재 완료된 코드 범위

| 영역 | 저장소에서 확인한 상태 | 판정 |
| --- | --- | --- |
| 앱 식별 | 표시명 `수리수리마수리`, iOS bundle ID `com.jaemani.surisurimasuri` | 코드 구성 완료 |
| Firebase 앱 설정 | iOS Firebase 설정 파일이 실제 `soo-ri` 프로젝트와 production bundle ID를 가리킨다. | 코드 구성 완료 |
| 인증 | Native runtime이 Firebase Auth의 SMS 전화번호 인증과 세션 복원을 사용한다. | 코드 구성 완료 |
| App Check | iOS는 App Attest + DeviceCheck fallback, Android는 Play Integrity provider를 선택한다. debug token은 환경변수가 있을 때만 사용한다. | 코드 구성 완료 |
| 서버 요청 | Firebase ID token과 `X-Firebase-AppCheck` token을 Functions 요청에 붙이며, 서버는 두 token을 검증한다. | 코드 구성 완료 |
| 기관·이용자 범위 | 인증된 사용자 snapshot에서 서버가 반환한 이용자·기기 command scope를 후속 수리 명령에 사용한다. | 코드 구성 완료 |
| iOS native build | RNFirebase CocoaPods 설치, iPhone 17 Pro simulator Debug build와 실제 Firebase 로그인 첫 화면 실행을 확인했다. | simulator 검증 완료 |
| Functions 배포·접근 제어 | workspace 의존 코드를 bundle한 Node 22 Gen2 Functions 5개를 `soo-ri`/`us-central1`에 배포했다. Cloud Run 진입은 허용하되 함수 내부에서 Firebase ID token과 App Check token을 검증한다. 2026-09-05 무인증 probe에서 5개 endpoint 모두 `401 AUTH_REQUIRED`를 반환했다. | 운영 배포 완료 |
| 로그아웃 | production 설정 화면에 로그아웃 경로가 있다. | 완료 |
| 계정 삭제 | 계정과 연계 개인정보를 삭제하는 앱 내 경로와 서버 명령이 없다. | **차단** |
| 개인정보 처리방침 | 앱 안에서 열 수 있는 처리방침 링크/화면과 공개 URL이 없다. | **차단** |

Firebase client API key와 앱 설정 값은 Firebase 클라이언트 구성이다. 서비스 계정 private key를 앱 binary, 환경변수, 저장소 또는 심사 메모에 넣어서는 안 된다.

## 2. 출시 차단 항목

### P0 — 심사 전에 반드시 해결

| 차단 항목 | 현재 증거 | 완료 조건 |
| --- | --- | --- |
| 운영 Functions 실기기 검증 | `appendSubsidyTransaction`, `createRepairRequest`, `getConsoleOperationsSnapshot`, `getMobileProductSnapshot`, `transitionRepairRequest`는 Node 22 Gen2로 `ACTIVE`다. 올바른 HTTP 방식의 무인증 probe는 모두 `401 AUTH_REQUIRED`를 반환했다. 실제 Firebase Auth/App Check token을 사용한 업무 성공 경로는 아직 실기기에서 확인하지 않았다. | 실제 iPhone에서 로그인 → snapshot → 수리 접수/조회 요청의 성공 증거를 남기고, 심사 기간 내 backend를 계속 켜 둔다. |
| Apple signing/App ID | production bundle ID는 정했지만 Apple Developer Team, App ID, 배포 인증서·프로비저닝 프로파일, App Store Connect app record의 완료 증거가 없다. | Apple Developer portal과 App Store Connect에 동일 bundle ID를 만들고 Xcode 26+/iOS 26 SDK로 signed Release archive를 업로드한다. Apple은 2026-04-28부터 이 toolchain 하한을 적용한다.[^apple-upcoming] |
| iOS 전화 인증 설정 | source에 production APNs entitlement와 background fetch/remote notification mode는 반영했다. 그러나 Apple App ID capability, Firebase APNs key 업로드와 Encoded App ID URL scheme은 확인되지 않았다. | Apple Developer portal에서 Push Notifications capability를 켜고 APNs key/certificate를 Firebase에 업로드한다. Firebase Console의 Encoded App ID URL scheme을 추가하고 reCAPTCHA용 API key restriction도 `${PROJECT_NAME}.firebaseapp.com`을 허용하는지 확인한다.[^firebase-phone] |
| App Attest production 설정 | source에 App Attest production entitlement와 SDK 선행 초기화는 반영했다. Firebase App Check provider 등록·metrics·운영 token 성공 증거는 없다. | Apple App ID에서 App Attest capability를 확인하고 Firebase App Check에 iOS 앱을 등록한다. 실기기에서 유효 token을 확인한 뒤 metrics를 보고 enforcement 정책을 확정한다.[^firebase-app-attest] |
| 계정 삭제 | Firebase phone auth는 첫 로그인 후 새 user account를 생성하지만 앱에는 로그아웃만 있다.[^firebase-phone] | 설정에서 쉽게 찾는 삭제 진입점, 재인증·명시적 확인, Firebase Auth 계정 삭제, 기관 membership/개인정보/위치·수리 데이터의 삭제 또는 법정 보존 처리, 처리 기간·완료 통지를 구현한다. 단순 비활성화는 불충분하다.[^apple-account-delete] |
| 개인정보 처리방침·App Privacy | 공개 policy URL, 앱 내 policy 경로, 최종 데이터 목록과 App Store Connect 답변이 없다. | 수집 항목·목적·제3자·보존/삭제·동의 철회 절차가 실제 동작과 일치하는 처리방침을 공개하고 앱 안과 App Store Connect에 연결한다. App Privacy 답변을 publish한다.[^apple-privacy-guideline][^apple-app-privacy] |
| 실제 iPhone E2E | Simulator/debug 검증은 release, APNs, App Attest, background lifecycle을 증명하지 못한다. | 아래 실기기 matrix를 모두 통과하고 개인정보가 가려진 결과를 보관한다. |
| 심사 접근 수단 | 기관 등록 전화번호가 필요한데 reviewer용 계정·membership과 안내가 없다. | Firebase fictional phone number + 고정 6자리 code를 만들고, canonical tenant에 심사용 membership/기기를 연결한다. Review Notes에 번호, code, 단계와 특수 기능 설명을 제공한다. Firebase도 이를 App Review에서 SMS throttling을 피하는 방법으로 안내한다.[^firebase-phone] |

### P1 — archive 업로드 전에 해결

| 항목 | 현재 위험 | 완료 조건 |
| --- | --- | --- |
| Dev client 제거 검증 | `expo-dev-client` dependency를 제거했고 재생성한 Info.plist에서 Dev Launcher Bonjour/local-network 문구와 `exp+...` scheme이 사라졌다. | App Store profile로 만든 최종 archive에서도 해당 개발 항목이 없음을 다시 확인한다. |
| 불필요 권한 제거 | microphone/motion permission 설정을 제거했고 재생성한 Info.plist에는 위치와 QR 카메라 purpose string만 남는다. | 최종 archive에서 같은 상태인지, 위치·카메라 문구가 실제 수집·사용 범위와 일치하는지 확인한다. |
| Privacy manifest/SDK signature | Pods에는 FirebaseCore/FirebaseAuth 등 일부 manifest가 있으나 앱 자체와 모든 transitive SDK를 합친 release archive 보고서를 검토하지 않았다. Apple 목록에 FirebaseAuth와 FirebaseCore가 포함된다. | 최신 SDK로 archive를 만들고 Xcode privacy report에서 모든 `PrivacyInfo.xcprivacy`, required-reason API와 approved reason, tracking domain, binary SDK signature를 검토한다.[^apple-sdk-requirements][^apple-required-reason] |
| Firebase iOS dependency 방식 | Expo static framework와 RNFirebase SPM 구성이 충돌해 현재 CocoaPods mode를 사용한다. Firebase는 CocoaPods 배포에 2026년 10월 이후 신규 version을 발행하지 않는다고 설치 로그에서 경고한다. 기존 version은 계속 동작하지만 보안·호환성 update 경로가 제한된다. | 첫 출시 직후 RNFirebase/Expo가 지원하는 SPM dynamic linkage 조합을 별도 branch에서 검증하고, 전환 전까지 현재 Firebase SDK version과 보안 advisory를 추적한다. |
| Export compliance | 앱은 HTTPS/Firebase 및 암호 기능을 사용하지만 App Store Connect 답변과 Info.plist 결론이 없다. | 최종 binary의 암호 사용을 inventory하고 App Store Connect 질문에 답한다. 면제일 때만 그 근거로 `ITSAppUsesNonExemptEncryption` 값을 설정하며, 문서가 필요하면 승인 후 build에 연결한다.[^apple-export] |
| iPad 지원 범위 | `supportsTablet: true`다. iPad 레이아웃과 screenshot 증거가 없다. | iPad를 실제 지원해 테스트·screenshot을 준비하거나, 제품 범위가 iPhone 전용이면 제출 전에 지원 설정을 의도적으로 변경한다. |
| App Store metadata | description, support URL, privacy URL, screenshot, age rating, content rights, review contact/notes 등의 완료 증거가 없다. | 아래 metadata 체크리스트를 App Store Connect에서 완료한다.[^apple-submit][^apple-review-info] |

## 3. 정책별 판정

### 계정 삭제

Apple은 계정 생성을 지원하는 앱이 앱 안에서 계정 삭제를 시작할 수 있게 요구한다. 전체 계정과 연계 개인정보를 삭제해야 하고, 법적으로 보존해야 할 정보만 예외가 될 수 있다. 일반 앱은 전화·이메일·고객센터 연락을 필수 단계로 강제할 수 없다. 재인증과 사고 방지 확인은 허용되며, 수동 처리가 필요하면 예상 기간과 완료를 알려야 한다.[^apple-account-delete]

이 앱의 전화번호 인증은 등록되지 않은 번호라도 Firebase 인증을 먼저 시도한다. Firebase 공식 문서는 첫 로그인 후 phone credential과 연결된 새 Firebase user account가 생성된다고 명시한다.[^firebase-phone] 기관 membership이 없어 product API가 거절되더라도 Auth 계정은 생길 수 있으므로 다음을 함께 해결해야 한다.

- SMS 요청 전 기관 등록 여부를 안전하게 검증할 것인지, 인증 후 orphan Auth 계정을 즉시 정리할 것인지 결정한다.
- 삭제 대상을 Firebase Auth user, tenant membership, 이용자와 연결된 수리·점검·이동 기록으로 구분한다.
- 기관 기록 보존 의무가 있으면 삭제 대신 보존해야 하는 항목, 근거, 기간, 접근 제한을 처리방침과 화면에 명시한다.
- 삭제를 재시도해도 안전한 server command와 audit event를 만들고, 앱에서 완료 상태를 확인할 수 있게 한다.

### 개인정보 처리방침과 App Privacy

모든 앱에 공개 privacy policy URL이 필요하며, Apple Guideline은 앱 안의 쉽게 찾을 수 있는 위치에도 policy link를 요구한다. App Store Connect 답변은 앱 자체뿐 아니라 Firebase와 포함된 모든 제3자 SDK의 실제 데이터 관행을 포함해야 한다.[^apple-privacy-guideline][^apple-app-privacy]

현재 build에서 최소 검토할 후보는 다음과 같다. 이는 제출 답변의 확정값이 아니라 **최종 data map 입력 목록**이다.

| 후보 데이터 | 근거·확인 사항 |
| --- | --- |
| 전화번호 | Firebase Auth phone login에 제공되며 Google로 전송·저장된다. Firebase는 spam/abuse 방지를 위한 Google 서비스 사용과 적절한 사용자 동의를 안내한다.[^firebase-phone] |
| 사용자 식별자 | Firebase Authentication은 인증용 식별자를 생성·저장한다.[^firebase-data] |
| App Check 증명 정보 | provider에 따라 DeviceCheck token 또는 App Attest attestation/assertion을 수집한다.[^firebase-data] |
| 정확한 위치·이동 기록 | 앱은 foreground/background GPS를 기록한다. 실제 release에서 서버로 전송되는지, 어떤 좌표·정확도·시간을 얼마나 보존하고 누가 보는지 확정해야 한다. |
| 수리·점검·기기 정보 | Functions snapshot과 수리 명령으로 기관 backend와 교환한다. 이용자와 연결되는지, 목적과 보존 기간을 확정한다. |
| IP/네트워크·SDK 정보 | Firebase/Functions 및 서버 log가 수집하는 값을 final SDK와 backend 설정에서 확인한다. |

Firebase는 FirebaseAuth가 phone auth 사용 시 전화번호를 수집하고, App Check가 provider별 증명 값을 처리한다고 설명한다. 다만 Firebase 표만으로 App Privacy label을 복사하면 안 되며, 최종 archive의 모든 transitive target와 앱 자체의 동작을 합쳐 답해야 한다.[^firebase-data]

### Sign in with Apple

현재처럼 전화번호 credential만으로 primary account를 인증하면 Guideline 4.8의 제3자·소셜 로그인 조건에 해당하지 않으므로 Sign in with Apple 추가는 필요하지 않다. Firebase가 SDK 공급자라는 사실만으로 전화번호 로그인이 Google Sign-In 같은 federated login으로 바뀌지는 않는다. 이후 Google, Facebook, Kakao 등 제3자 계정 로그인을 primary login으로 추가하면 4.8의 동등한 privacy-preserving login option과 예외 조건을 다시 검토한다.[^apple-login]

### Firebase 전화번호 인증

Firebase 공식 iOS 절차는 silent APNs를 우선 사용하고, 수신할 수 없으면 reCAPTCHA로 fallback한다. 따라서 다음은 선택 사항이 아니라 이 로그인 방식을 정상 운영하기 위한 설정이다.[^firebase-phone]

1. Xcode의 Push Notifications capability를 켠다.
2. Apple APNs authentication key 또는 certificate를 Firebase에 업로드한다. 하나 이상이 필요하다.
3. Background Modes의 Background fetch와 Remote notifications를 켠다.
4. Firebase console에서 확인한 Encoded App ID를 custom URL scheme으로 등록한다.
5. reCAPTCHA가 쓰는 API key가 `${PROJECT_NAME}.firebaseapp.com`을 허용하는지 확인한다.
6. 실제 iPhone에서 Background App Refresh ON/OFF를 각각 시험한다. OFF에서는 reCAPTCHA 완료 후 로그인되어야 한다. Simulator는 항상 reCAPTCHA 경로를 사용한다.

Silent APNs에는 사용자 알림 권한 prompt가 필요하지 않다. Firebase app delegate swizzling을 끈다면 APNs token, notification, reCAPTCHA redirect URL을 코드에서 직접 전달해야 한다.[^firebase-phone]

### App Check와 App Attest

App Check는 Apple 심사 자체의 필수 조건은 아니다. 그러나 현재 backend가 `X-Firebase-AppCheck`를 검증하므로 이 제품에서는 로그인 후 API 사용을 위한 필수 구성이다.

- Firebase App Check console에 production iOS app을 App Attest provider로 등록한다.
- Xcode에 App Attest capability를 추가하고 entitlement environment를 `production`으로 설정한다. Firebase는 sandbox App Attest token을 받지 않는다.
- iOS 14 미만 지원 시 DeviceCheck fallback을 유지한다.
- simulator/CI에는 등록된 debug provider만 사용하고 App Store archive에 debug token을 넣지 않는다.
- enforcement 전 request metrics를 확인한다. custom Functions endpoint는 서버 token 검증 성공/실패 지표와 함께 검증한다.

공식 절차는 App Check 초기화를 다른 Firebase SDK보다 먼저 하도록 안내한다.[^firebase-app-attest] Native runtime은 App Check provider를 Auth 인스턴스보다 먼저 초기화하도록 수정했으며, 실제 기기에서 production token 발급 순서를 다시 확인한다.

### Privacy manifest와 SDK signature

Apple은 지정한 commonly used third-party SDK가 포함된 새 앱에 privacy manifest를 요구하고, binary dependency인 경우 signature도 요구한다. 목록에는 FirebaseAuth, FirebaseCore 등 Firebase 구성요소가 포함된다.[^apple-sdk-requirements] Required-reason API를 사용하는 앱·SDK는 각각 정확한 approved reason을 manifest에 선언해야 한다.[^apple-required-reason]

판정은 `package.json`이나 Pods 디렉터리의 파일 존재만으로 끝내지 않는다. **App Store용 signed archive**를 기준으로 Xcode privacy report, embedded frameworks, SDK signature validation, 모든 manifest 병합 결과를 App Privacy 답변과 대조한다.

### Export compliance

Apple은 encryption을 사용·접근·포함하는 앱을 upload/test/distribute할 때 App Store Connect에서 export compliance를 판단하도록 한다. 새 version마다 질문에 답해야 하며, 결과에 따라 문서가 필요할 수도 있다.[^apple-export]

이 앱은 Firebase HTTPS와 플랫폼 암호 기능을 사용하므로 “암호 없음”으로 추정하지 않는다. 반대로 HTTPS를 쓴다는 이유만으로 문서 제출이 반드시 필요하다고 단정하지도 않는다. 최종 binary/SDK와 배포 지역을 기준으로 질문에 답하고, 면제 근거 또는 승인 문서를 release evidence로 보관한다.

## 4. 실제 기기 출시 시험

Simulator 결과로 대체할 수 없는 항목이다.

| 시험 | 필수 확인 |
| --- | --- |
| 전화 인증 — APNs | 실제 iPhone, Background App Refresh ON, production APNs/app signature에서 SMS 요청·인증·재실행 세션 복원 |
| 전화 인증 — reCAPTCHA | 실제 iPhone의 Background App Refresh OFF와 Simulator에서 reCAPTCHA 열림, app 복귀, SMS 인증 완료 |
| App Attest | release/debug가 아닌 배포 signing 상태에서 production App Attest token 발급, custom backend 검증 성공 |
| Firebase 기능 | 로그인 → 기관 membership 확인 → product snapshot → 수리 접수 → 재조회가 실제 `soo-ri` 데이터에서 일관되게 동작 |
| 권한 거부 | 위치 When In Use/Always 거부, 정밀 위치 OFF, 카메라 거부 후 수동 QR code 입력으로 복구 |
| background location | 사용자가 기록 시작 후 화면 잠금·background·foreground·중지·강제 종료를 거치는 동안 표시와 저장 범위가 설명과 일치 |
| 네트워크 장애 | 로그인, snapshot, 수리 명령, 위치 기록 중 offline/timeout/retry에서 중복 명령·데이터 손실·무한 loading이 없음 |
| 계정 삭제 | 재인증, 취소, 성공, 재시도, 처리 중, 법정 보존 안내, 삭제 뒤 재로그인·접근 차단을 검증 |
| 접근성 | VoiceOver, Dynamic Type, 충분한 contrast, focus order, SMS 키보드와 오류 읽기, 주요 버튼 44pt 이상 |
| 지원 기기 | iPhone 최소/최대 화면과, `supportsTablet`을 유지할 경우 지원 iPad 크기·회전·screenshot |
| release artifact | Dev Launcher/개발 서버 탐색 없음, debug App Check token 없음, production endpoint만 사용, crash/obvious bug 없음 |

Background location은 앱의 본래 목적과 직접 관련된 기능에만 사용해야 하며, 수집 전에 목적을 설명하고 동의를 받아야 한다. background service도 의도한 기능에만 써야 한다.[^apple-background][^apple-location]

## 5. App Store Connect 제출 자료

다음 항목은 코드와 별개의 외부 작업이다.

- Apple Developer Program 계약·유료 membership, Account Holder/Admin/App Manager 권한
- production App ID, distribution certificate/profile, App Store Connect app record
- Xcode 26 이상 + iOS 26 SDK로 만든 signed Release archive[^apple-upcoming]
- 앱 이름, subtitle, description, keywords, primary/secondary category
- support URL, privacy policy URL, copyright, content rights
- 새 age-rating questionnaire의 모든 질문과 출시 지역
- iPhone screenshot 1–10장, iPad 지원 시 iPad screenshot; app preview는 선택 사항
- App Privacy data types, 데이터 연결 여부, tracking 여부, 사용 목적과 privacy responses publish
- export compliance 답변과 필요한 문서
- App Review 담당자 이름·이메일·전화번호, Review Notes, 테스트 절차
- reviewer용 Firebase fictional phone number, 6자리 code, 활성 tenant membership, 연결 기기·수리 기록
- 위치 기록 시작/중지, background 사용 이유, QR 수동 입력, 계정 삭제처럼 발견하기 어려운 동작 설명
- support/backend를 심사 전체 기간 동안 정상 운영

Apple은 final build, 완전하고 동작하는 metadata/URL, 실기기 안정성, 로그인 앱의 demo access와 켜진 backend를 요구한다. 법적·보안 이유로 계정을 줄 수 없다면 Apple의 사전승인을 받은 full-feature demo mode가 필요하다.[^apple-completeness] Review contact는 필수이고, 로그인 정보와 추가 설정은 Review Notes에 넣는다.[^apple-review-info]

## 6. 권장 완료 순서

1. 배포 권한을 확보해 production Functions 상태와 logs를 확인한다.
2. Apple production App ID/signing을 만들고, 전화 인증 APNs/reCAPTCHA와 App Attest capability를 release config에 반영한다.
3. 계정 삭제 command와 앱 UI를 구현하고 기관 기록 보존 정책을 확정한다.
4. 실제 iPhone에서 phone auth/App Attest/Functions E2E를 통과시킨다.
5. final data map을 승인하고 privacy policy, 앱 내 link, App Privacy 답변을 완성한다.
6. Dev Launcher와 불필요 권한을 제거한 Release archive를 만들고 privacy manifest/signature/export compliance를 검사한다.
7. 실제 기기 접근성·background GPS·camera·offline 시험을 완료한다.
8. reviewer용 fictional phone account와 App Store metadata/screenshot/Review Notes를 완성한 뒤 TestFlight external review, 이후 App Review 순으로 진행한다.

## 공식 출처

모든 외부 자료는 2026-09-05에 확인했다.

[^apple-account-delete]: Apple, [Offering account deletion in your app](https://developer.apple.com/support/offering-account-deletion-in-your-app/) 및 [App Review Guidelines 5.1.1(v)](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage).
[^apple-privacy-guideline]: Apple, [App Review Guidelines 5.1.1](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage).
[^apple-app-privacy]: Apple, [Manage app privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/) 및 [App privacy details](https://developer.apple.com/app-store/app-privacy-details/).
[^apple-login]: Apple, [App Review Guidelines 4.8 — Login Services](https://developer.apple.com/app-store/review/guidelines/#login-services).
[^firebase-phone]: Firebase, [Authenticate with Firebase on Apple Platforms using a Phone Number](https://firebase.google.com/docs/auth/ios/phone-auth).
[^firebase-app-attest]: Firebase, [Get started using App Check with App Attest on Apple platforms](https://firebase.google.com/docs/app-check/ios/app-attest-provider) 및 [DeviceCheck provider](https://firebase.google.com/docs/app-check/ios/devicecheck-provider).
[^firebase-data]: Firebase, [Prepare for Apple's App Store data disclosure requirements](https://firebase.google.com/docs/ios/app-store-data-collection) (공식 페이지 최종 갱신 2026-09-01 UTC).
[^apple-sdk-requirements]: Apple, [Third-party SDK requirements](https://developer.apple.com/support/third-party-SDK-requirements/).
[^apple-required-reason]: Apple, [Describing use of required reason API](https://developer.apple.com/documentation/bundleresources/privacy_manifest_files/describing_use_of_required_reason_api) 및 [Privacy manifest deadline notice](https://developer.apple.com/news/?id=3d8a9yyh).
[^apple-export]: Apple, [Overview of export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/) 및 [Complying with encryption export regulations](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations).
[^apple-completeness]: Apple, [App Review Guidelines 2.1 — App Completeness](https://developer.apple.com/app-store/review/guidelines/#app-completeness).
[^apple-review-info]: Apple, [App Review information](https://developer.apple.com/help/app-store-connect/reference/app-review-information/).
[^apple-submit]: Apple, [Submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app), [Required properties](https://developer.apple.com/help/app-store-connect/reference/app-information/required-localizable-and-editable-properties), [Upload app previews and screenshots](https://developer.apple.com/help/app-store-connect/manage-app-information/upload-app-previews-and-screenshots), [Set an app age rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating).
[^apple-upcoming]: Apple, [Upcoming Requirements](https://developer.apple.com/news/upcoming-requirements/).
[^apple-background]: Apple, [App Review Guidelines 2.5.4](https://developer.apple.com/app-store/review/guidelines/#software-requirements).
[^apple-location]: Apple, [App Review Guidelines 5.1.5](https://developer.apple.com/app-store/review/guidelines/#location).

## 재검토 규칙

App Store 정책, accepted required-reason API, SDK 하한과 Firebase SDK 데이터 수집 표는 바뀔 수 있다. TestFlight 외부 심사와 App Review 제출 직전에 위 공식 페이지, final archive, App Store Connect 질문을 다시 확인한다.
