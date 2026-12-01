# ADR-0068 — iOS Expo 모듈 소스 빌드

- 상태: accepted (Release Simulator verified; device archive pending)
- 결정일: 2026-09-10

Firebase CocoaPods의 static frameworks 설정과 Expo 사전 컴파일 모듈을 함께 사용하면 일부 React Native 모듈만 static library로 바뀌어 헤더 경로가 충돌했다. Expo 57 권장 패치 정렬로 배열 문자열 오류를 제거했지만 `RCTTurboModuleWithJSIBindings.h` 오류는 남았으므로, `expo-build-properties`의 `ios.usePrecompiledModules`를 false로 설정해 Expo 모듈을 소스에서 빌드한다.

초기 빌드 시간이 늘지만 생성된 Pods나 node_modules를 수동 수정하지 않고 재현 가능한 설정을 유지한다. App Attest·APNs·static frameworks 설정은 유지한다. 사전 컴파일을 다시 켜려면 unsigned Release Simulator와 signed device archive 양쪽에서 회귀 검증해야 한다.

근거: [EVD-20260910-003](../evidence/EVD-20260910-003-native-release-build.md), [선행 의존성 점검](../evidence/EVD-20260910-002-release-dependencies.md).
