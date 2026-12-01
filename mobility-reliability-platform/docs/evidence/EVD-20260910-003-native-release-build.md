# EVD-20260910-003 — iOS native Release Simulator 빌드

- 생성: 2026-09-10 KST / Codex
- 환경·데이터: local/test, Xcode 26.6 / iPhoneSimulator 26.5 SDK
- 상태: verified (build only; device and store submission not verified)
- 출처: xcodebuild 프로세스 종료 코드 0, 생성된 app.app
- 위치: 로컬 Xcode DerivedData의 `app-cefkvbtbvzshqrhaohpygacwqhoz/Build/Products/Release-iphonesimulator/app.app`; 로컬 개발자 접근
- 사용처: [제품 업데이트](../product-updates/UPD-20260910-01-release-auth-hardening.md), [출시 검토](../plans/APP_STORE_RELEASE_REVIEW_2026-09-10.md), [ADR-0068](../decisions/ADR-0068-ios-source-expo-modules.md)

## 재현 명령

mobile 루트에서 iOS prebuild와 pod install을 완료한 후:

```sh
rtk proxy pnpm run verify:ios-release-simulator
```

이번 실행은 같은 명령을 ios 디렉터리에서 `xcodebuild -workspace app.xcworkspace -scheme app -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO -quiet build`로 수행했다.

## 실패에서 성공까지

1. 기존 Expo/RN: DebugStringConvertible 헤더 누락으로 실패. 단일 React-rendererdebug target에서도 동일 실패.
2. Expo 57.0.21 / RN 0.86.3으로 정렬: 첫 오류는 제거됐으나 혼합 링크 모듈에서 RCTTurboModuleWithJSIBindings 헤더 누락. 재실행에서도 같은 오류.
3. `usePrecompiledModules: false`, iOS 재생성, CocoaPods 117 pods 설치: 동일 전체 Release Simulator 빌드 종료 코드 0.

SDK 소스에서 deprecated/nullability 등 다수 경고가 출력됐다. 경고를 0건으로 주장하지 않으며, 이번 검사는 모든 SDK 경고를 해결했다는 의미가 아니다. [초기 의존성 기록](./EVD-20260910-002-release-dependencies.md)의 미확정 native 결과는 이 후속 실행으로 보완한다.

## 검증 한계

생성된 app.app의 Info.plist도 읽기 전용으로 확인했다: bundle ID `com.jaemani.surisurimasuri`, version `0.1.0`, fetch/location/remote-notification 모드, Firebase 인증 복귀 scheme, 서버 전송 위치 안내가 존재했다. microphone/motion 권한 문구와 개발 서버용 Local Network 문구는 없고 앱 privacy manifest는 존재했다. manifest 존재만으로 내용의 최종 적합성이 승인되지는 않는다.

서명 인증서가 없는 환경에서 CODE_SIGNING_ALLOWED=NO로 빌드했다. 이 app.app은 App Store 제출용 IPA가 아니다. 실제 iPhone의 APNs, App Attest, Firebase 로그인, 백그라운드 GPS, 배터리, VoiceOver 및 iPad UX는 여전히 별도 시험 대상이다. 최종 signed archive의 privacy report와 App Privacy 답변 대조도 남아 있다.
