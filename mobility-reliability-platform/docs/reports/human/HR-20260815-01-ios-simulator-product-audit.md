# iOS Simulator 모바일 제품 경험 감사

- 리포트 ID: `HR-20260815-01`
- 감사일: 2026-08-15 KST
- 상태: `generated` — 사람 검토 전
- 대상: `apps/mobile`, iPhone 17 Pro Simulator / iOS 26.5 / Expo development client
- 기준: `origin/main` `0a68452`와 이 리포트가 설명하는 local working tree
- 데이터: deterministic synthetic demo
- 감사 방식: 새로 실행한 앱을 단계별로 직접 조작하고 각 화면을 캡처한 뒤, 발견한 문제를 수정하고 같은 상태를 재확인
- 증거: [EVD-20260815-001](../../evidence/2026-08-product.md#evd-20260815-001--macios-simulator-native-smoke와-모바일-제품-완성도-보강)
- 판정 경계: 이 리포트는 Simulator의 시각 위계·레이아웃·상태 전이만 평가한다. 실제 iPhone, VoiceOver, 카메라, background GPS, 현장 사용자 반응 또는 WCAG 준수를 증명하지 않는다.

## 결과

이용자와 수리사의 핵심 deterministic demo 흐름은 iOS Simulator에서 끝까지 진행됐다. 최초 감사에서 확인한 세 가지 제품 완성도 문제인 문자·이모지 아이콘, 주행 종료 버튼의 잘못된 글자색, 최대 글자 크기에서의 홈·하단 내비게이션 파손을 수정했다. 수정 후 홈은 200% 글자 확대에서도 읽기 순서와 스크롤을 유지했고, 고정 하단 내비게이션은 다섯 탭을 잘림 없이 표시했다.

Expo Dev Client의 `Tools` 버튼은 감사 화면 일부를 가리지만 release UI가 아니다. public store archive에서는 dev launcher와 관련 local-network 설정을 분리해야 한다.

## 수용한 화면 단계와 건강 상태

1. **이용자 홈 — healthy after fix.** 수리 상태, 다음 약속, 지원금, 기기 상태, 이동 기록 CTA의 우선순위가 유지된다. [기본 글자 크기](../../evidence/design-audit/2026-08-15-ios-simulator/22-home-icons-fixed.png)
2. **수리 현황 — healthy.** 현재 단계, 다음 약속, 새 접수 진입을 한 화면 흐름으로 확인했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/02-repair.png)
3. **수리 접수 폼 — healthy.** 증상 선택과 상세 입력의 단계 구조를 확인했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/03-repair-intake.png)
4. **내 기기 — healthy after fix.** 보장구 문자 기호를 실제 icon-library 자산으로 교체하고 상태·타임라인 위계를 유지했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/04-device.png)
5. **복지지원 — healthy after fix.** 하트·전화·일정·정보 기호를 실제 아이콘으로 교체했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/05-support.png)
6. **설정·알림 — healthy after fix.** 위치·시간·알림·도움·역할 전환을 실제 아이콘과 텍스트로 구분했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/06-settings.png)
7. **수리사 작업 목록 — healthy after fix.** 작업 수, 상태, 기기 대조 안내와 역할 전환이 유지된다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/07-repairer-list.png)
8. **공개코드 확인 — healthy.** 미확인 상태와 일치 상태가 문장과 아이콘으로 함께 전달된다. [일치 화면](../../evidence/design-audit/2026-08-15-ios-simulator/09-repairer-device-verified.png)
9. **일정 선택 — healthy.** 공개코드 gate 뒤 일정 picker로 진입하고 선택 상태를 확인했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/11-repairer-schedule-picker.png)
10. **일정 확정 — healthy.** 확정 뒤 방문 예정 상태와 다음 CTA가 갱신됐다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/12-repairer-scheduled.png)
11. **작업 시작 — healthy.** 일정 완료 상태에서 작업 공간으로 전이했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/13-repairer-workspace.png)
12. **구조화 수리 항목 — healthy after fix.** 항목 추가의 `+` 문자를 실제 아이콘으로 바꾸고 부위·처리·수량·금액 구조를 유지했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/14-repairer-work-items.png)
13. **제출 전 검토 — healthy.** 항목 합계와 제출 전 읽기 전용 요약을 확인했다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/15-repairer-submit-review.png)
14. **위치 권한 — simulator-only healthy.** 사용자 행동 뒤 iOS 권한 흐름이 나타났다. 실제 iPhone의 When In Use→Always, Precise off, Settings 복구는 미검증이다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/16-location-permission.png)
15. **주행 기록 중 — healthy after fix.** 실제 check icon과 흰색 danger-button 글자를 확인했다. [수정 화면](../../evidence/design-audit/2026-08-15-ios-simulator/24-trip-recording-fixed.png)
16. **종료 확인 — healthy after fix.** danger CTA가 시스템 확인과 일관된 의미를 갖고, 기저 화면의 붉은 버튼은 흰 글자로 표시된다. [수정 화면](../../evidence/design-audit/2026-08-15-ios-simulator/23-trip-stop-confirmation-fixed.png)
17. **저장 완료 요약 — healthy.** 종료 뒤 저장 완료와 휴대폰 보관 상태가 남는다. [화면](../../evidence/design-audit/2026-08-15-ios-simulator/19-trip-saved-summary.png)

## 수정 전후 핵심 비교

### 최대 글자 크기

수정 전에는 헤더, 수리 카드, 하단 내비게이션이 수평으로 넘치거나 잘렸다.

![수정 전 최대 글자 크기](../../evidence/design-audit/2026-08-15-ios-simulator/20-home-max-text.png)

공통 `Text`·`TextInput`의 200% 확대 경계, 큰 글씨에서의 세로 배치, 하단 탭 라벨 보호를 적용한 뒤 핵심 정보와 탭이 viewport 안에 남았다.

![수정 후 최대 글자 크기](../../evidence/design-audit/2026-08-15-ios-simulator/21-home-max-text-fixed.png)

### 실제 아이콘과 위험 행동

하단 탭과 제품 화면의 문자 기호를 Material Community Icons로 교체했다. 주행 종료 버튼은 붉은 배경에 흰 글자를 사용한다.

![수정 후 주행 기록 화면](../../evidence/design-audit/2026-08-15-ios-simulator/24-trip-recording-fixed.png)

## 남은 출시 전 UX·접근성 게이트

- 실제 iPhone에서 VoiceOver 읽기 순서, 포커스, QR 카메라, 권한 거부·Settings 복구, background·잠금·강제종료를 확인해야 한다.
- 200% 글자 확대 화면은 시각적으로 수용했지만, 이것만으로 WCAG 또는 Apple 접근성 준수를 주장하지 않는다.
- 실제 사용자·보호자·수리사의 과업 성공률, 이해도, 한 손 조작, 피로도는 측정하지 않았다.
- release archive에서 Expo Dev Client 오버레이와 local-network/Bonjour 설정을 제거하거나 개발 구성으로 격리해야 한다.
- privacy policy, 데이터·계정 삭제, production Auth/App Check, store metadata와 background-location 심사 자료는 [출시 정책 준비도](../../plans/RELEASE_POLICY_READINESS_2026-08-15.md)의 차단 항목이다.

## 관련 기록

- 제품 업데이트: [UPD-20260815-01](../../product-updates/UPD-20260815-01-ios-simulator-product-polish.md)
- 제품 경험 기준: [PRODUCT_EXPERIENCE_DIRECTION](../../plans/PRODUCT_EXPERIENCE_DIRECTION.md)
- 선행 주행 종료 결정: [ADR-0049](../../decisions/ADR-0049-mobile-session-completion-summary.md)
- 선행 Android 감사: [HR-20260813-04](./HR-20260813-04-mobile-ui-audit.md)
