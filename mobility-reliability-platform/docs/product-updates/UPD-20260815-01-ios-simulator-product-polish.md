---
id: UPD-20260815-01
date: 2026-08-15
status: draft
version_or_deployment: origin/main 0a68452 + local working tree
roadmap_month: M1
owner: project owner
reviewed_at: pending
---

# 제품 업데이트: iOS Simulator 제품 완성도·큰 글씨 보강

## 요약

모바일 이용자·수리사 화면의 문자·이모지 기호를 실제 아이콘 자산으로 교체하고, 주행 종료 danger 버튼의 글자를 흰색으로 고쳤다. 공통 텍스트 확대 경계와 큰 글씨 전용 세로 배치를 추가해 iOS 최대 접근성 글자 크기에서 파손되던 홈·하단 탭을 200% 확대 범위에서 다시 사용할 수 있게 했다.

## 변경 전 문제

- 관측된 문제: `⌂`, `♡`, `♿`, `☎`, `⚙` 같은 글자 기호가 아이콘으로 사용됐고, 붉은 주행 종료 버튼의 글자가 짙은 청록색이었다.
- 영향을 받은 사용자·업무: 큰 글씨를 쓰는 이용자의 홈 탐색, 주행 종료 행동, 이용자·수리사 화면의 시각적 신뢰도.
- 기준선 또는 이전 동작: iOS Simulator 최대 글자 크기에서 헤더·수리 카드·하단 탭이 잘리거나 화면 밖으로 넘쳤다.

## 변경 후 동작

- 실제 사용 가능한 변화: SDK 57 호환 `@expo/vector-icons`를 사용해 탭·상태·도움·보장구·작업 아이콘을 일관된 자산으로 표시한다.
- 사용자에게 보이는 차이: danger 버튼은 흰 글자, 최대 글자 크기 홈은 세로 배치, 하단 탭은 고정 영역 안에서 다섯 라벨을 유지한다.
- 운영상 차이: 공통 `Text`·`TextInput` wrapper가 200% 확대 경계를 적용하고, 제품 버튼은 명시적 접근성 라벨을 제공한다.

## 범위

- 포함: 이용자 홈·수리·기기·복지지원·설정, 수리사 공개코드·작업 항목, 공통 버튼·하단 탭, native/web 날짜 선택 텍스트.
- 제외: production 디자인 시스템 재정의, 실제 iPhone VoiceOver·카메라·GPS lifecycle, Android 재촬영, 현장 사용자 조사, store release 구성.
- 배포 환경: `local` iOS Simulator development client
- 데이터 유형: `synthetic` demo / `test`

## 검증

| 완료 조건 | 검증 방법 | 결과 | 증거 ID·링크 |
| --- | --- | --- | --- |
| 모바일 회귀 유지 | Vitest 21 files / 258 tests | `pass` | [EVD-20260815-001](../evidence/2026-08-product.md#evd-20260815-001--macios-simulator-native-smoke와-모바일-제품-완성도-보강) |
| TypeScript 계약 유지 | `tsc --noEmit` | `pass` | EVD-20260815-001 |
| iOS JS bundle 생성 | Expo SDK 57 static export | `pass` | EVD-20260815-001 |
| Mac native 경로 | Expo iOS prebuild, CocoaPods, Xcode Simulator debug build·install·launch | `pass` | EVD-20260815-001 |
| 핵심 제품 흐름 | 새 실행 화면 17단계 조작·캡처 | `pass` — Simulator/synthetic 범위 | [HR-20260815-01](../reports/human/HR-20260815-01-ios-simulator-product-audit.md) |
| 200% 글자 확대와 danger 버튼 | 수정 전후 동일 Simulator 상태 재촬영 | `pass` — 시각 확인 범위 | HR-20260815-01 |

## 배포와 롤백

- 배포 방식·식별자: 배포하지 않음. `origin/main` `0a68452` 기반 local working tree다.
- 기능 플래그 또는 점진 배포: 해당 없음.
- 롤백 조건: 실제 기기나 Android에서 아이콘 font 로딩 실패, 핵심 CTA 접근성 라벨 회귀, 200% 글자 확대의 새 차단 문제.
- 롤백 절차: 해당 UI·dependency 변경을 별도 review 단위로 되돌리고 기존 텍스트 UI로 복귀한 뒤 mobile check/test/export를 다시 수행한다.

## 알려진 제한과 후속 작업

- 제한: Simulator 화면 증거는 실제 iPhone, VoiceOver, camera QR, background GPS, 배터리, production 또는 field 결과가 아니다.
- 후속 작업: 승인된 Apple Team과 dev bundle-ID 정책으로 실제 iPhone L3 smoke를 수행하고, release archive에서 dev launcher·권한·PrivacyInfo를 다시 검사한다.
- 후속 검증 시점: TestFlight 준비 전과 실제 iPhone 첫 설치 직후.

## 관련 기록

- 결정: [ADR-0043](../decisions/ADR-0043-welfare-center-repair-operations-product-core.md), [ADR-0049](../decisions/ADR-0049-mobile-session-completion-summary.md)
- 증거: [EVD-20260815-001](../evidence/2026-08-product.md#evd-20260815-001--macios-simulator-native-smoke와-모바일-제품-완성도-보강)
- 인시던트: 해당 없음
- 사람 대상 리포트: [HR-20260815-01](../reports/human/HR-20260815-01-ios-simulator-product-audit.md)
- 대체하는 업데이트: 해당 없음 — [UPD-20260813-37](./UPD-20260813-37-web-visual-validation.md)의 native 후속 증분

## 검토

- 검토자: 사람 검토 대기
- 실제 주장과 근거 일치 여부: 자동검사·Simulator 시각 증거 범위에서만 일치
- 검토 메모: 앱스토어·TestFlight·실제 iPhone 준비 완료로 확대 해석하지 않는다.
