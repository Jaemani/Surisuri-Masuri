# 프로젝트 문서 인덱스

이 문서는 Mobility Reliability Platform의 문서 진입점이자 기준 문서 지도다. 같은 사실을 여러 문서에 복제하지 않고, 질문별 원문과 현재 상태를 연결한다.

## 1. 프로젝트를 처음 읽는 순서

1. [현재 구현 상태](./handoffs/CURRENT_STATUS.md) — 기준 commit, 로드맵 게이트, 검증 환경, 미연결 범위
2. [프로젝트 상세 개요](./PROJECT_OVERVIEW.md) — 배경, 사용자, 제품 흐름, 기술 목표
3. [프로젝트 헌장](./PROJECT_CHARTER.md) — 승인된 범위, 비목표, 성공 조건, 재사용 경계
4. [시스템 아키텍처](./architecture/SYSTEM_ARCHITECTURE.md) — 런타임 경계와 신뢰 경계
5. [8개월 로드맵](./ROADMAP.md) — 2026년 5월~12월 월별 기술 게이트
6. [마스터 실행계획](./plans/MASTER_EXECUTION_PLAN.md) — 작업흐름, 의존성, 반월 단위 실행과 완료 조건
7. [검증·증거 계획](./plans/VALIDATION_AND_EVIDENCE_PLAN.md) — 테스트 수준, KPI, 실기기·현장 증거 규칙
8. [Telemetry 복구 실행계획](./plans/TELEMETRY_RECOVERY_PLAN.md) — lease, fencing, sweeper, generation-pinned recovery
9. [정기보고·회의 운영계획](./plans/REPORTING_AND_MEETING_PLAN.md) — 월 2회, 총 16회 계획 보고와 실제 기록 방법
10. [리포트 운영 인덱스](./reports/README.md) — fixed 사전작성본과 human 요청 리포트의 상태·발행 경계
11. [데이터·ML·AI 실행계획](./plans/DATA_ML_AI_PLAN.md) — 데이터 계보, 두 모델, 근거형 보고서 에이전트
12. [릴리스·파일럿·최종 데모 계획](./plans/RELEASE_PILOT_DEMO_PLAN.md) — 환경 승격, 현장 도입, 발표·포트폴리오 증거
13. [위험 등록부](./plans/RISK_REGISTER.md) — 현재 위험, 탐지 신호, 대응과 차단 조건
14. [모바일·운영 콘솔 제품 경험 방향](./plans/PRODUCT_EXPERIENCE_DIRECTION.md) — 두 표면의 사용자 과업, 정보구조, 개인정보·시각 원칙
15. [Firebase 제품 연결 handoff](./handoffs/FIREBASE_PRODUCT_CONNECTION.md) — command endpoint, projection 공백, 다른 환경 실행 경계
16. [Mac·iOS Runbook](./development/MAC_IOS_RUNBOOK.md) — clean Mac, Simulator/iPhone, signing, 실기기 증거 경계
17. [2026-08-15 Mac 일회성 인수인계](./handoffs/MAC_CONTINUATION_HANDOFF_2026-08-15.md) — 이번 Mac 세션에서 소비된 역사 기록; 최신 판단은 CURRENT_STATUS와 EVD-20260815-001 사용
18. [스토어 출시 정책 준비도](./plans/RELEASE_POLICY_READINESS_2026-08-15.md) — Apple·Google 정책, signing·privacy·deletion·background location 출시 차단 게이트
19. [iOS App Store 출시 검토](./plans/APP_STORE_RELEASE_REVIEW_2026-09-05.md) — 실제 Firebase 연결·native build와 현재 제출 차단 항목

## 2. 질문별 기준 문서

| 질문 | 기준 문서 | 보조 문서 |
| --- | --- | --- |
| 왜 새로 만드는가 | [상세 개요](./PROJECT_OVERVIEW.md) | [ADR-0001](./decisions/ADR-0001-greenfield-boundary.md) |
| 사용자·수리사·복지관이 어떤 업무를 연결하는가 | [상세 개요](./PROJECT_OVERVIEW.md) | [ADR-0043](./decisions/ADR-0043-welfare-center-repair-operations-product-core.md), [Target Domain Model](./data/TARGET_DOMAIN_MODEL.md) |
| 무엇을 만들고 무엇을 만들지 않는가 | [프로젝트 헌장](./PROJECT_CHARTER.md) | [로드맵](./ROADMAP.md) |
| 5~12월에 언제 무엇을 판단하는가 | [마스터 실행계획](./plans/MASTER_EXECUTION_PLAN.md) | [정기리포트 16개](./reports/fixed/README.md) |
| Firebase, Go, domain command와 worker의 책임은 무엇인가 | [시스템 아키텍처](./architecture/SYSTEM_ARCHITECTURE.md) | [ADR-0007](./decisions/ADR-0007-firebase-first-hybrid.md), [ADR-0011](./decisions/ADR-0011-domain-command-worker-boundaries.md) |
| pending receipt를 누가 어떻게 복구하는가 | [Telemetry 복구 실행계획](./plans/TELEMETRY_RECOVERY_PLAN.md) | [ADR-0017](./decisions/ADR-0017-fenced-ingest-recovery.md), [ADR-0018](./decisions/ADR-0018-generation-pinned-read-only-classifier.md), [ADR-0019](./decisions/ADR-0019-current-forward-recovery-authorization.md), [ADR-0020](./decisions/ADR-0020-two-pass-forward-reconciliation.md), [ADR-0021](./decisions/ADR-0021-bounded-forward-recovery-worker.md), [ADR-0022](./decisions/ADR-0022-atomic-cleanup-transition-attempt-closure.md), [ADR-0023](./decisions/ADR-0023-fenced-cleanup-lease-claim.md), [ADR-0024](./decisions/ADR-0024-immutable-cleanup-dry-run-target.md), [ADR-0025](./decisions/ADR-0025-generation-pinned-cleanup-delete-and-audit.md), [ADR-0026](./decisions/ADR-0026-fenced-cleanup-execution-ledger-and-expiry-finalization.md), [ADR-0027](./decisions/ADR-0027-paired-read-only-cleanup-absence-attestation.md), [ADR-0028](./decisions/ADR-0028-progress-aware-expired-cleanup-takeover.md), [ADR-0029](./decisions/ADR-0029-durable-artifact-phase-cleanup-execution.md), [ADR-0030](./decisions/ADR-0030-atomic-cleanup-expiry-finalization.md), [ADR-0031](./decisions/ADR-0031-phase-preserving-cleanup-retry-hold-disposition.md), [ADR-0032](./decisions/ADR-0032-bounded-cleanup-terminal-orchestration.md), [forward path 리포트](./reports/human/HR-20260721-09-fenced-forward-admission.md), [claim·cleanup transition 리포트](./reports/human/HR-20260721-10-recovery-claims-cleanup-transition.md), [action outcome·attempt failure 리포트](./reports/human/HR-20260722-17-forward-recovery-outcome.md), [authorization disposition 리포트](./reports/human/HR-20260722-18-authorization-disposition.md), [bounded worker 리포트](./reports/human/HR-20260722-20-bounded-forward-recovery-worker.md), [cleanup attempt closure 리포트](./reports/human/HR-20260722-21-cleanup-transition-attempt-closure.md), [cleanup lease 리포트](./reports/human/HR-20260722-22-fenced-cleanup-lease-claim.md), [cleanup target 리포트](./reports/human/HR-20260722-23-immutable-cleanup-dry-run-target.md), [cleanup delete 리포트](./reports/human/HR-20260722-24-generation-pinned-cleanup-delete.md), [cleanup ledger 리포트](./reports/human/HR-20260722-25-cleanup-execution-ledger.md), [signed absence 리포트](./reports/human/HR-20260722-26-signed-cleanup-absence-audit.md), [cleanup takeover 리포트](./reports/human/HR-20260722-27-progress-aware-cleanup-takeover.md), [durable phase execution 리포트](./reports/human/HR-20260722-28-durable-cleanup-phase-execution.md), [cleanup expiry finalization 리포트](./reports/human/HR-20260722-29-atomic-cleanup-expiry-finalization.md), [cleanup retry·hold 리포트](./reports/human/HR-20260723-30-cleanup-retry-hold-disposition.md), [ADR-0016](./decisions/ADR-0016-immutable-telemetry-artifact-lineage.md) |
| 데이터 구조와 이관 기준은 무엇인가 | [Target Domain Model](./data/TARGET_DOMAIN_MODEL.md) | [Legacy Inventory](./data/LEGACY_DATA_INVENTORY.md), [Migration Gates](./data/MIGRATION_GATES.md) |
| 성동구 Firebase 데이터는 어떻게 교정됐는가 | [표준 구조 교정 결과](./data/CANONICAL_FIREBASE_MIGRATION_2026-08-26.md) | [Target Domain Model](./data/TARGET_DOMAIN_MODEL.md), [Migration Gates](./data/MIGRATION_GATES.md) |
| ML·AI가 무엇을 판단하고 무엇을 하지 않는가 | [데이터·ML·AI 계획](./plans/DATA_ML_AI_PLAN.md) | [ADR-0006](./decisions/ADR-0006-model-and-llm-responsibility.md), [R07 dataset 결정](./decisions/ADR-0040-r07-quality-dataset-contract.md), [R07 실행 Runbook](./development/ML_R07_RUNBOOK.md) |
| 어떤 결과를 완료로 인정하는가 | [검증·증거 계획](./plans/VALIDATION_AND_EVIDENCE_PLAN.md) | [증거 인덱스](./evidence/README.md) |
| 정기보고와 회의록을 어떻게 작성하는가 | [보고·회의 계획](./plans/REPORTING_AND_MEETING_PLAN.md) | [리포트 운영 인덱스](./reports/README.md), [문서 운영 정책](./DOCUMENTATION_POLICY.md) |
| 실제 제품에서 무엇이 바뀌었는가 | [현재 구현 상태](./handoffs/CURRENT_STATUS.md) | [제품 업데이트](./product-updates/README.md), [7월 증거](./evidence/2026-07.md), [8월 기반 증거](./evidence/2026-08.md), [8월 제품·ML·AI 증거](./evidence/2026-08-product.md) |
| 심각한 장애가 있었는가 | [인시던트 정책](./incidents/README.md) | 해당 `INC-*` 문서 |
| 배포 전 native smoke에서 어떤 중대한 실패를 고쳤는가 | [개발 실패 기록](./development/DEVELOPMENT_FAILURE_LOG.md) | [ADR-0038](./decisions/ADR-0038-cold-launch-background-service-reconciliation.md), [EVD-20260723-051](./evidence/2026-07.md#evd-20260723-051--android-background-gps-native-lifecycle-smoke와-cold-launch-복구) |
| WSL과 실기기에서 어떻게 실행하는가 | [WSL Runbook](./development/WSL_RUNBOOK.md) | 앱·서비스별 README |
| 모바일 UI를 웹에서 어떻게 빠르게 확인하는가 | [Web·Playwright Runbook](./development/WEB_PLAYWRIGHT_RUNBOOK.md) | [ADR-0042](./decisions/ADR-0042-web-ui-preview-boundary.md), [현재 모바일 UX 감사](./reports/human/HR-20260813-04-mobile-ui-audit.md) |
| 교수 미팅·노션에 어떤 제품 화면을 사용하는가 | [콘솔 발표용 2x 화면](./evidence/EVD-20260820-003-console-presentation-2x.md) | [승인 브랜드 전체 화면 세트](./evidence/EVD-20260820-002-corrected-brand-screenshot-set.md), [브랜드 결정 ADR-0067](./decisions/ADR-0067-approved-product-brand-source.md), [Web·Playwright Runbook](./development/WEB_PLAYWRIGHT_RUNBOOK.md) |
| 모바일과 복지관 대시보드는 각각 무엇을 보여주는가 | [제품 경험 방향](./plans/PRODUCT_EXPERIENCE_DIRECTION.md) | [현재 모바일 UX 감사](./reports/human/HR-20260813-04-mobile-ui-audit.md), [콘솔 README](../apps/console/README.md) |
| 복지관 콘솔 완료 수리 타임라인은 무엇을 읽는가 | [ADR-0051](./decisions/ADR-0051-console-completed-repair-timeline-read-time-replay.md) | [R09](./reports/fixed/2026-09-15.md), [UPD-20260813-21](./product-updates/UPD-20260813-21-console-completed-repair-timeline-plan.md) |
| device current state를 어떻게 재현하는가 | [ADR-0052](./decisions/ADR-0052-device-current-state-deterministic-replay.md) | [R09](./reports/fixed/2026-09-15.md), [UPD-20260813-22](./product-updates/UPD-20260813-22-device-current-state-replay-plan.md), [EVD-20260813-018](./evidence/2026-08-product.md#evd-20260813-018--device-current-state-deterministic-pure-replay) |
| device current state를 Firestore에 어떻게 승격하는가 | [ADR-0053](./decisions/ADR-0053-firestore-shadow-projection-promotion.md) | [R09](./reports/fixed/2026-09-15.md), [UPD-20260813-23](./product-updates/UPD-20260813-23-firestore-shadow-promotion-plan.md), [EVD-20260813-019](./evidence/2026-08-product.md#evd-20260813-019--firestore-shadow-projection-atomic-promotion) |
| legacy 수리 데이터를 state event로 어떻게 dry-run 변환하는가 | [ADR-0054](./decisions/ADR-0054-legacy-repair-device-state-event-dry-run.md) | [R09](./reports/fixed/2026-09-15.md), [UPD-20260813-24](./product-updates/UPD-20260813-24-legacy-repair-dry-run-bridge-plan.md), [EVD-20260813-020](./evidence/2026-08-product.md#evd-20260813-020--legacy-repairdevice-state-event-local-dry-run-bridge) |
| 신뢰성 baseline의 censoring·time-split·abstention을 어떻게 고정하는가 | [ADR-0055](./decisions/ADR-0055-reliability-baseline-result-contract.md) | [R10](./reports/fixed/2026-09-30.md), [UPD-20260813-25](./product-updates/UPD-20260813-25-reliability-baseline-result-contract.md), [EVD-20260813-021](./evidence/2026-08-product.md#evd-20260813-021--reliability-baseline-time-splitcensoringabstention-contract) |
| 합성 time-to-inspection episode와 기준선을 어떻게 검증하는가 | [ADR-0056](./decisions/ADR-0056-r10-synthetic-reliability-baseline.md) | [R10](./reports/fixed/2026-09-30.md), [UPD-20260813-26](./product-updates/UPD-20260813-26-r10-synthetic-reliability-baseline.md), [EVD-20260813-022](./evidence/2026-08-product.md#evd-20260813-022--r10-local-synthetic-reliability-baseline) |
| 복지관 예방점검 화면에서 근거와 판단 유보를 어떻게 설명하는가 | [ADR-0057](./decisions/ADR-0057-console-inspection-evidence-ui.md) | [R10](./reports/fixed/2026-09-30.md), [UPD-20260813-27](./product-updates/UPD-20260813-27-console-inspection-evidence-ui.md), [EVD-20260813-023](./evidence/2026-08-product.md#evd-20260813-023--console-예방점검-근거유보-ui) |
| 합성 reliability 비교 수치와 화면 계보를 어떻게 고정하는가 | [ADR-0058](./decisions/ADR-0058-r10-synthetic-reliability-presentation.md) | [R10](./reports/fixed/2026-09-30.md), [UPD-20260813-28](./product-updates/UPD-20260813-28-r10-synthetic-reliability-presentation.md), [EVD-20260813-024](./evidence/2026-08-product.md#evd-20260813-024--r10-합성-reliability-비교-presentation) |
| 센터 검증과 지원금 집행의 부분 성공을 어떻게 처리하는가 | [ADR-0059](./decisions/ADR-0059-center-verification-subsidy-authority-loop.md) | [UPD-20260813-29](./product-updates/UPD-20260813-29-center-verification-subsidy-authority-loop.md), [EVD-20260813-025](./evidence/2026-08-product.md#evd-20260813-025--센터-검증지원금-집행-authority-loop), [HR-20260813-22](./reports/human/HR-20260813-22-center-verification-subsidy-authority-loop.md) |
| calibration 표본이 부족할 때 어떻게 판단을 유보하는가 | [R11](./reports/fixed/2026-10-15.md) | [EVD-20260813-026](./evidence/2026-08-product.md#evd-20260813-026--r11-calibration-estimability와-판단-유보) |
| 근거형 보고서의 생성·검토·발행을 어떻게 분리하는가 | [R12](./reports/fixed/2026-10-31.md) | [EVD-20260813-027](./evidence/2026-08-product.md#evd-20260813-027--r12-fact-bundle과-근거-연결형-fallback-보고서), [EVD-20260813-032](./evidence/2026-08-product.md#evd-20260813-032--unsupported-candidate-claim-disposition) |
| 모바일·콘솔을 Firebase에 어떻게 연결하는가 | [Firebase 제품 연결 handoff](./handoffs/FIREBASE_PRODUCT_CONNECTION.md) | [Domain Command README](../services/domain-command/README.md), [ADR-0043](./decisions/ADR-0043-welfare-center-repair-operations-product-core.md) |
| iOS·Android 스토어 출시 전에 무엇이 차단되는가 | [스토어 출시 정책 준비도](./plans/RELEASE_POLICY_READINESS_2026-08-15.md), [iOS App Store 출시 검토](./plans/APP_STORE_RELEASE_REVIEW_2026-09-05.md) | [릴리스 계획](./plans/RELEASE_PILOT_DEMO_PLAN.md), [Mac·iOS Runbook](./development/MAC_IOS_RUNBOOK.md), [위험 등록부](./plans/RISK_REGISTER.md) |
| telemetry orphan·stale receipt를 어떻게 분류하는가 | [Reconciliation Runbook](./development/TELEMETRY_RECONCILIATION_RUNBOOK.md) | [ADR-0017](./decisions/ADR-0017-fenced-ingest-recovery.md) |

## 3. 계획과 실제의 분리

다음 세 층을 섞지 않는다.

| 층 | 의미 | 기록 위치 |
| --- | --- | --- |
| 기준 계획 | 8개월 동안 검토할 순서와 기대 산출물 | `ROADMAP.md`, `plans/`, `reports/fixed/` |
| 실제 변경 | 코드·제품에서 검증된 변화 | `product-updates/`, 커밋, 배포 기록 |
| 실제 증거 | 테스트·화면·측정·사람 확인 결과 | `evidence/`, `reports/human/`, 필요 시 `incidents/` |

계획이 실제보다 앞서거나 뒤처져도 계획 문서를 성취 기록처럼 고쳐 쓰지 않는다. 차이는 해당 회차 정기리포트의 `실제 진행 입력란`과 증거 링크에 남긴다.

## 4. 2026-08-15 현재 검증된 구현 경계

현재 상태의 단일 기준은 [CURRENT_STATUS](./handoffs/CURRENT_STATUS.md)다. 요약하면 제품·데이터·AI의 local 선행 구현은 R12까지 존재하고 Mac의 iOS Simulator native development build와 제품 흐름을 확인했지만, production Firebase wiring, 실제 iPhone lifecycle, field data·calibration, LLM worker, report writer/persistence, store release와 pilot은 아직 완료되지 않았다. 과거 시점의 상세 기록은 아래 historical snapshot으로 보존한다.

## 4.1 2026-08-11 모바일 업로드 historical snapshot

기준일은 2026-08-11이다. 8개월 로드맵에서 M3는 7월에 계획된 모바일 업로드
복구 게이트로 분리해 관리하며, 아래 구현의 실제 완료일은 2026-08-11이다. 계획 월을
실제 완료일로 소급하지 않는다. 코드 기준점은 commit `a9a57cc`이며 모바일 테스트는
229건이다.

- SQLite schema v4와 v1→v2→v3→v4 atomic migration을 구현했다. v4는 active FIFO·expired
  lease 조회 인덱스, terminal outbox 무결성, batch item의 정수·연속 position 감사와
  malformed nested JSON fail-closed migration audit를 포함한다.
- lease된 batch의 disposition을 `acknowledged`·`retry`·`hold`로 원자 적용하고, retry
  backoff를 최대 15분으로 제한한다. parent batch와 child delivery의 terminal metadata가
  서로 일치하지 않으면 전이를 거부한다.
- bounded 100-row FIFO integrity scan 뒤에 due-row SQL fallback을 두어 앞의 future
  retry/lease가 뒤의 actionable batch를 starvation시키지 않게 했다. fallback 후보도
  기존 canonical JS 검사와 CAS를 통과해야만 lease 권한을 얻는다.
- `BEGIN IMMEDIATE`·`COMMIT` 응답 유실은 mutation 재호출 없이 fresh query-only
  connection에서 `committed`·`not_committed`·`unverifiable`로 상관한다. 확인 불가능한
  결과는 fail-closed persistence error로 닫는다.
- 이는 local SQLite component와 Node 테스트에서 검증한 상태다. 실제 HTTP uploader,
  Firebase ID token/App Check, 서버 ACK endpoint, Expo native multi-connection 경쟁,
  offline→reconnect와 Android/iPhone 실기기 E2E는 아직 미연결·미검증이다.

관련 문서: [ADR-0039](./decisions/ADR-0039-atomic-mobile-upload-disposition.md),
[ADR-0036](./decisions/ADR-0036-fail-closed-mobile-upload-lease.md),
[UPD-20260811-01](./product-updates/UPD-20260811-01-mobile-upload-disposition.md),
[EVD-20260811-001](./evidence/2026-08.md#evd-20260811-001--모바일-upload-disposition과-v4-state-integrity),
[HR-20260811-01](./reports/human/HR-20260811-01-mobile-upload-disposition.md).

## 4.2 2026-08-11 R07-A historical snapshot

8월 R07의 첫 증분으로 모델을 학습하기 전 label·dataset·split 계약을 고정했다. 코드
기준점은 commit `a20a85b`이다.

- `quality-label.v1`은 네 known class와 review/abstain을 분리한다.
  `unknown_review_required`는 학습 class가 아니다.
- `quality-dataset-manifest.v1`과 Python loader가 version, seed, source, count,
  dataset/trace hash, label/batch linkage와 benchmark eligibility를 함께 검사한다.
- Seed `20260811`의 합성 trace 48개·sample 576개를 train/validation/test 각 16개로
  생성한다. 같은 seed에서 두 번 생성한 artifact가 byte equality를 만족했다.
- 모든 sample 시간과 scenario group을 기준으로 split 누수를 막고, developer-device,
  중복 identity, provenance 변조와 malformed input을 fail-closed 처리한다.
- Python 26 tests, contract 11 fixture cases, workspace check/build/test가 local에서
  통과했다. 이는 synthetic pipeline 증거이며 rules baseline, PyTorch, 모델 성능,
  ONNX·실기기, 현장·배포 결과가 아니다.

관련 문서: [ADR-0040](./decisions/ADR-0040-r07-quality-dataset-contract.md),
[R07 Runbook](./development/ML_R07_RUNBOOK.md),
[UPD-20260811-02](./product-updates/UPD-20260811-02-r07-synthetic-dataset-contract.md),
[EVD-20260811-002](./evidence/2026-08.md#evd-20260811-002--r07-합성-품질-데이터셋-계약과-결정론적-split),
[HR-20260811-02](./reports/human/HR-20260811-02-r07-dataset-foundation.md).

## 4.3 2026-08-11 R07-B historical snapshot

R07-A와 동일한 frozen synthetic manifest에 coordinate-free feature extractor와
rules baseline을 연결했다. 코드 기준점은 commit `a9b20d9`이다.

- `quality-features.v1`은 nested trace/batch/dataset/feature lineage와 feature hash를
  포함하며 raw 좌표·PII·label·prediction을 반환하지 않는다.
- malformed sample, 부족한 accuracy, 비합성 source는 `review_required`와 단일
  value-free `reasonCode`로 닫힌다.
- `r07-rules-baseline.v1`은 feature hash와 frozen dataset lineage를 확인한 뒤에만
  prediction을 생성한다. 결과는 `quality-baseline-result.v1`로 다시 검증한다.
- synthetic 48 trace를 split별 16건으로 평가했으며 각 split macro-F1 1.0,
  abstain rate 0이었다. 이는 synthetic-only 규칙 기준선이며 실제·현장 성능이 아니다.
- Python 49 tests, contract 16 fixture cases, workspace test와 docs link check가
  통과했다.

관련 문서: [ADR-0041](./decisions/ADR-0041-r07-feature-and-rules-contract.md),
[UPD-20260811-03](./product-updates/UPD-20260811-03-r07-feature-rules-baseline.md),
[EVD-20260811-003](./evidence/2026-08.md#evd-20260811-003--r07-feature-contract와-synthetic-rules-baseline),
[HR-20260811-03](./reports/human/HR-20260811-03-r07-feature-rules-baseline.md).

## 4.4 2026-07-23 당시 검증된 구현 경계 (historical)

다음은 문서 작성 시점에 로컬·클린 러너 증거가 연결된 범위다.

- 신규 monorepo, 문서 스트림, 계약·Firebase Rules 테스트 기반
- React Native 앱의 foreground 위치 수집 코드와 SQLite outbox를 구현했다. Android 11 local emulator와 Expo Go 57에서 foreground 권한, synthetic GPS 4건의 native SQLite 저장과 process 재시작 뒤 active session·count 복구를 [EVD-20260723-048](./evidence/2026-07.md#evd-20260723-048--android-foreground-gps와-sqlite-재시작-복구-smoke)로 확인했다. 이어 development client에서 background foreground-service·notification, 화면 밖 synthetic callback 저장, force-stop 뒤 app-open service 복구와 명시적 종료를 [EVD-20260723-051](./evidence/2026-07.md#evd-20260723-051--android-background-gps-native-lifecycle-smoke와-cold-launch-복구)로 확인했다. 이는 Android 실기기·iPhone, 장시간·재부팅, 기존 DB migration이나 server sync 증거가 아니다.
- [ADR-0037](./decisions/ADR-0037-fail-closed-background-gps-capture.md)에 따라 전역
  TaskManager, 명시적 2단계 권한, foreground fallback, bounded callback queue,
  SQLite transaction의 timestamp 단조 증가와 좌표 없는 durable failure marker를
  구현했다. Android foreground-service와 iOS background-location 설정을
  [EVD-20260723-050](./evidence/2026-07.md#evd-20260723-050--백그라운드-gps-정적-구현-경계)의
  unit·typecheck·static export·config introspection으로 확인했지만 Android/iPhone
  source/static 경계를 먼저 확인했다. Android emulator native lifecycle의 후속 현재
  상태는 [ADR-0038](./decisions/ADR-0038-cold-launch-background-service-reconciliation.md)과
  EVD-20260723-051에 분리하며, Android 실기기·iPhone·배터리·재부팅과 multi-runtime
  contention은 미검증이다.
- [ADR-0034](./decisions/ADR-0034-immutable-mobile-upload-body.md)에 따라 모바일 `telemetry-batch.v2` canonical body와 strict ACK·retry·hold 판정 protocol을 local pure component로 구현했다. 입력 key 순서·extra field가 wire bytes를 바꾸지 않으며 정확한 ID·count·state가 일치한 응답만 ACK한다. [EVD-20260723-045](./evidence/2026-07.md#evd-20260723-045--모바일-immutable-telemetry-upload-protocol)의 unit·typecheck 근거이며 SQLite batch 영속화, Firebase token, HTTP transport와 실기기·server E2E는 미구현이다.
- 같은 ADR의 후속 local 증분으로 SQLite v2와 v1→v2 atomic migration, non-promotable local scope, append-only event, immutable batch body/item과 retry·ACK state invariant를 구현했다. Canonical JSON의 각 sample은 같은 position의 event ID·sequence·시간·좌표·sensor와 결합된다. [EVD-20260723-046](./evidence/2026-07.md#evd-20260723-046--모바일-sqlite-upload-ledger-v2)의 Node SQLite·local bundle 근거이며 materializer·digest runtime·Firebase token·HTTP·Expo native migration과 실기기 E2E는 미구현이다.
- [ADR-0035](./decisions/ADR-0035-single-flight-mobile-batch-materialization.md)에 따라 한 server-bound session의 pending GPS를 최대 500개 canonical body로 만들고 exact SHA-256, batch와 item을 원자 저장하는 single-flight materializer와 SQLite v3 fail-closed migration을 구현했다. 기존 active batch는 body 재생성 없이 reference로 재발견한다. [EVD-20260723-047](./evidence/2026-07.md#evd-20260723-047--모바일-single-flight-upload-materializer와-sqlite-v3)의 Node SQLite·static bundle 근거이며 current flow는 local-only다. Firebase scope 발급, lease·HTTP·ACK, Expo native migration과 실기기 E2E는 미구현이다.
- [ADR-0036](./decisions/ADR-0036-fail-closed-mobile-upload-lease.md)에 따라 stored body를 전송권한 발급 직전에 exact bytes로 다시 hash하고, canonical retry/lease epoch와 safe attempt count를 통과한 pending·expired batch에만 최대 5분 lease를 발급하는 local runtime을 구현했다. Digest·control metadata mismatch는 parent/child atomic hold, provider·authority error는 rollback한다. [EVD-20260723-049](./evidence/2026-07.md#evd-20260723-049--모바일-exact-body-upload-lease와-control-metadata-hold)의 Node SQLite·static bundle 근거이며 actual two-connection native contention, retry·ACK, HTTP와 Firebase scope는 미구현·미검증이다.
- `telemetry-batch.v2` 계약과 raw telemetry에서 Firebase UID를 분리한 identity 경계
- Go telemetry ingest kernel의 strict decode, 멱등성·receipt·object 저장 인터페이스, fail-closed HTTP 경계
- Firebase Admin SDK dual-token verifier·App ID allowlist·production emulator guard factory의 local synthetic 검증. executable에는 미연결
- active tenant·beneficiary·installation·trip·assignment·current consent를 교차 검사하는 pure authorization policy와 Firestore exact-read adapter의 local synthetic 검증. executable에는 미연결
- 위 authorization을 replay·conflict 조회보다 먼저 재평가하고 두 uniqueness index와 최초 receipt를 같은 Firestore transaction에서 생성하는 admission adapter의 local fake-seam 및 Firestore Emulator concurrent same-batch 검증. ADC/IAM·production은 미검증이며 executable에는 미연결
- raw deterministic gzip과 canonical manifest를 `DoesNotExist`로 저장하고 exact hash·CRC·size·generation을 Firestore receipt에 고정하는 artifact adapter/finalizer의 local race·official testbench 검증. staging IAM·lifecycle·runtime은 미검증
- ADR-0017 recovery 중 R1 immutable reservation input, R2 lease/fence contract와 R3의 최초 lease·active replay 차단·expired takeover·fenced `MarkStored`/`MarkRejected`·safe release forward path는 local unit·Firestore Emulator와 clean CI 범위에서 구현·검증됐다. [EVD-20260721-017](./evidence/2026-07.md)은 `verified`이지만 staging·runtime 증거는 아니다.
- 다음 증분의 `RenewLease`, sweeper 전용 `ClaimRecoveryLease`, HTTP/sweeper takeover와 같은 transaction의 `started` attempt+count, reserved-origin `BeginCleanupTransition`, replay authorization 재평가·read-time coherence, revision/clock/invariant fail-closed와 Emulator 경쟁 test가 local·clean CI에서 검증됐다. [EVD-20260721-018](./evidence/2026-07.md)은 `verified`이지만 staging·runtime 증거는 아니다. 해당 증거 시점의 6분 grace는 provisional이었고 현재 정책은 아래 ADR-0023 증분이 대체한다.
- ADR-0018 R5의 provider-neutral classification request/result/inventory 계약, purpose별 opaque read grant와 strict manifest shape decoder는 WSL2 Docker의 local synthetic gate와 clean CI에서 구현·검증됐다. [EVD-20260721-019](./evidence/2026-07.md)은 `verified`이지만 provider·staging 증거는 아니다. 해당 증분에 포함되지 않았던 current authorizer와 classification orchestration의 후속 현재 상태는 아래 ADR-0019·0020 항목에 분리하며 runtime 연결은 여전히 미구현이다.
- Forward recovery의 current-state 권한 경계는 [ADR-0019](./decisions/ADR-0019-current-forward-recovery-authorization.md)에 따라 구현됐다. Authoritative receipt에서 request를 만들고 같은 Firestore transaction snapshot의 tenant·beneficiary membership·installation·trip·assignment·동의를 검증한 뒤 30초 이하 opaque grant를 발급한다. Claim 뒤 current consent withdrawal denial을 포함한 local/Emulator 근거는 [EVD-20260721-024](./evidence/2026-07.md#evd-20260721-024--current-state-forward-recovery-authorization)이며 runtime·staging 증거는 아니다.
- [ADR-0020](./decisions/ADR-0020-two-pass-forward-reconciliation.md)의 phase-aware planner와 manifest-only repair 경계도 구현됐다. Pass-1 `valid_raw_only` private evidence와 fresh current request가 같을 때만 short-lived write capability를 발급하고, GCS adapter는 raw surface 없이 canonical manifest만 `DoesNotExist` create한다. Unit-level exact replay, deadline/cancel·renewal·consent withdrawal은 [EVD-20260722-025](./evidence/2026-07.md#evd-20260722-025--two-pass-forward-recovery-planner와-manifest-only-repair-boundary)에서 확인했다. Staging GCS soft-delete/version 의미와 runtime은 아직 미검증이다.
- 같은 R6의 Firestore terminal action도 구현됐다. stored·rejected·hold·release는 receipt와 exact started attempt를 한 transaction에서 완료하며, bounded attempt-only failure, expired prior attempt closure와 commit-response loss용 fresh outcome capability가 exact fence·revision·action hash·lineage를 다시 검증한다. Local/Emulator/clean CI 근거는 [EVD-20260722-026](./evidence/2026-07.md#evd-20260722-026--forward-recovery-action-outcome과-attempt-failure-원자-경계)이며 startup·worker·scheduler·staging 증거는 아니다.
- Current authorization denied/unavailable disposition도 별도 capability로 구현됐다. Denied hold와 readable-malformed unavailable release는 transaction 안에서 exact receipt·fence·attempt·current relation을 다시 평가하고 receipt+attempt를 원자 commit하며, decision-domain-bound fresh outcome이 응답 유실을 read-only로 상관한다. [EVD-20260722-027](./evidence/2026-07.md#evd-20260722-027--current-authorization-disposition-원자-경계)의 local/Emulator 근거이며 reconciler runtime·staging 증거는 아니다.
- 위 R6 component를 이미 claim된 receipt 하나의 bounded protocol로 합성하는 reconciler도 구현됐다. Complete/raw-only 2-pass, renewal hard epoch, 5초 outcome tail, NotCommitted failure barrier·old-query late-commit 재조회와 cancellation finalizer가 local test로 고정됐고 Firestore control adapter conformance도 확인했다. [EVD-20260722-028](./evidence/2026-07.md#evd-20260722-028--bounded-forward-reconciler-composition)의 local/Emulator/testbench 근거이며 candidate worker·startup·staging 증거는 아니다.
- [ADR-0021](./decisions/ADR-0021-bounded-forward-recovery-worker.md)의 tenant-scoped due query, `(next_recovery_at, document_id)` cursor, 고정 scan cutoff epoch와 advisory CAS checkpoint, fresh transactional claim 뒤 R6 handoff를 합성한 bounded outer worker component도 구현됐다. Malformed advisory candidate·claim unknown·item panic을 격리하고 page/item/run budget과 fixed-cardinality observation을 둔다. [EVD-20260722-029](./evidence/2026-07.md#evd-20260722-029--bounded-forward-recovery-worker와-cross-run-checkpoint)의 local/Emulator 증거이며 startup·scheduler·metrics exporter·staging index/IAM을 연결한 runtime 증거는 아니다.
- [ADR-0022](./decisions/ADR-0022-atomic-cleanup-transition-attempt-closure.md)에 따라 reserved expiry cleanup은 만료된 forward lease의 exact prior attempt를 transaction에서 함께 읽는다. `started`이면 `failed/lease_expired`로 닫고 receipt를 `cleanup_pending`으로 함께 commit하며, missing·foreign token·completed attempt는 write 0으로 거부한다. Application·receipt·attempt clock 전체의 최솟값으로 조기 transition을 차단하는 local/Emulator 근거는 [EVD-20260722-030](./evidence/2026-07.md#evd-20260722-030--cleanup-transition의-expired-forward-attempt-원자-종료)이다.
- [ADR-0023](./decisions/ADR-0023-fenced-cleanup-lease-claim.md)의 immutable transition metadata, `11m > max lease 5m + complete StoreBatch 5m` quiet policy와 cleanup-only fenced claim도 구현됐다. First claim과 expired takeover는 cleanup `started` attempt를 transaction으로 만들며 concurrent winner가 1명으로 수렴한다. GCS adapter는 cancellation 뒤 추가 create와 trusted late-success를 차단한다. [EVD-20260722-031](./evidence/2026-07.md#evd-20260722-031--immutable-quiescence와-fenced-cleanup-lease-claim)의 local/Emulator/testbench/clean CI 근거다. Cleanup lease 자체는 artifact read·target create·delete 권한이 아니다.
- [ADR-0024](./decisions/ADR-0024-immutable-cleanup-dry-run-target.md)의 `cleanup_dry_run` purpose와 별도 issuer/fence, current receipt·exact started attempt 재검증, full classification evidence seal과 create-once Firestore target도 구현됐다. Concurrent same command는 target 1개와 created/replayed 각 1개로 수렴하고 conflicting target은 receipt·attempt를 포함해 write 0이다. Client direct read/write deny와 target 생성까지의 local/Emulator 근거는 [EVD-20260722-032](./evidence/2026-07.md#evd-20260722-032--sealed-classification과-immutable-cleanup-dry-run-target)에 기록한다.
- [ADR-0025](./decisions/ADR-0025-generation-pinned-cleanup-delete-and-audit.md)의 concrete Firestore delete grant와 generation+metageneration-pinned GCS executor도 local component로 구현됐다. Raw-first complete-empty audit, missing counterpart path audit, soft-deleted/late generation과 incomplete inventory fail-closed, delete/inspect 404·timeout·permission·quota·412 분리를 [EVD-20260722-033](./evidence/2026-07.md#evd-20260722-033--generation-pinned-cleanup-delete와-complete-empty-audit)에서 local/Emulator/pinned testbench/clean CI로 확인했다. 해당 증거의 full success observation은 non-authoritative shape이며, durable signed persistence의 후속 현재 상태는 아래 ADR-0027 증분에 분리한다.
- [ADR-0026](./decisions/ADR-0026-fenced-cleanup-execution-ledger-and-expiry-finalization.md)의 pure execution ledger와 Firestore persistence foundation도 구현됐다. Canonical plan과 target/fence/receipt revision을 exact cleanup attempt에 고정하고 pure domain에서 전체 dispatch·delete outcome·audit phase/revision을 검증한다. [EVD-20260722-034](./evidence/2026-07.md#evd-20260722-034--fenced-cleanup-execution-ledger와-firestore-progress-persistence)는 planned와 non-audit dispatch/delete outcome progress, generic API의 absence phase 차단까지의 역사적 증분을 기록한다.
- [ADR-0027](./decisions/ADR-0027-paired-read-only-cleanup-absence-attestation.md)의 fresh read-only audit authorization, paired GCS auditor의 Ed25519 opaque evidence와 Firestore raw·manifest absence phase persistence도 local component로 구현됐다. Exact replay는 `AuditedAt`과 attempt `UpdateTime`까지 write 0이고 wrong key·binding, stale receipt/fence/ledger drift는 control write 없이 거부된다. [EVD-20260722-035](./evidence/2026-07.md#evd-20260722-035--서명된-read-only-cleanup-absence-audit와-firestore-persistence)의 local/Emulator/clean CI 근거다. Regular generation과 soft-deleted generation listing은 순차 관측이므로 atomic snapshot이 아니며 staging IAM/write exclusion 전에는 production readiness가 아니다. 이 증분 당시 남았던 phase executor는 아래 ADR-0029에서, local success-only finalizer와 response-loss correlation은 ADR-0030에서 구현했다.
- [ADR-0028](./decisions/ADR-0028-progress-aware-expired-cleanup-takeover.md)의 progress-aware expired cleanup takeover도 local component로 구현됐다. Historical binding과 live authority를 분리하고 old ledger를 phase persisted time에서 검증한 뒤 prior progress를 보존한 `failed/lease_expired` closure, receipt fence·revision·attempt count +1과 pristine new attempt create를 한 transaction으로 commit한다. [EVD-20260722-036](./evidence/2026-07.md#evd-20260722-036--progress-aware-expired-cleanup-takeover)의 local/Emulator/clean CI 근거이며 old target·outcome·absence는 새 fence에 상속되지 않는다. 이 증분 이후 artifact phase executor는 아래 ADR-0029에서, local success-only finalizer와 response-loss correlation은 ADR-0030에서 구현했다.
- [ADR-0029](./decisions/ADR-0029-durable-artifact-phase-cleanup-execution.md)의 R8g durable artifact-phase executor도 local component로 구현됐다. Firestore dispatch를 provider mutation보다 먼저 commit하고 `applied` winner만 single-artifact grant를 받으며, known outcome만 paired signed absence audit로 전진한다. Replay dispatch와 durable `unknown`은 각각 `dispatch_pending`과 안전 정지로 수렴하고 raw absence 전 manifest 호출은 0이다. [EVD-20260722-037](./evidence/2026-07.md#evd-20260722-037--durable-artifact-phase-cleanup-execution)의 local/Emulator/testbench/clean CI 근거이며 성공 종점은 `ready_for_finalization`이다. 이 terminal success 경계의 후속 현재 상태는 아래 ADR-0030에 분리한다.
- [ADR-0030](./decisions/ADR-0030-atomic-cleanup-expiry-finalization.md)의 R8h local success-only finalizer와 read-only response-loss correlation도 구현됐다. Exact `manifest_absence_confirmed/revision 7`만 attempt `completed`, receipt `expired`, 두 uniqueness index의 동일 `purge_eligible_at`으로 한 transaction에서 전이하고 immutable cleanup target은 write하지 않는다. Commit 응답 유실 뒤에는 mutation을 반복하지 않고 `committed|not_committed|unverifiable`을 fresh read로 구분한다. [EVD-20260722-038](./evidence/2026-07.md#evd-20260722-038--atomic-cleanup-expiry-finalization과-response-loss-correlation)의 local unit·Firestore Emulator 근거이며 사람 대상 범위는 [HR-20260722-29](./reports/human/HR-20260722-29-atomic-cleanup-expiry-finalization.md)에 기록한다.
- [ADR-0031](./decisions/ADR-0031-phase-preserving-cleanup-retry-hold-disposition.md)의 R8i local failure control도 구현됐다. Durable unknown error class와 10-class exhaustive policy, allowed phase/revision을 보존한 `cleanup_retry|cleanup_hold`, attempt+receipt 2문서 commit, immutable target·두 index write 0, old-fence-bounded retry claim·pristine attempt와 hold auto-claim 0을 local race와 Firebase demo Emulator에서 확인했다. 실제 commit 뒤 응답 유실도 보존된 query로 `committed`를 read-only 재확인한다. [EVD-20260723-039](./evidence/2026-07.md#evd-20260723-039--phase-preserving-cleanup-retryhold-disposition)와 [HR-20260723-30](./reports/human/HR-20260723-30-cleanup-retry-hold-disposition.md)에 범위를 기록한다.
- [ADR-0032](./decisions/ADR-0032-bounded-cleanup-terminal-orchestration.md)의 R8j local composition도 구현됐다. `PhaseExecutor`의 public signature를 유지하면서 package-private sealed intent만 success finalizer 또는 retry·hold disposition을 invocation당 합계 한 번 호출할 수 있다. Durable unknown은 저장된 class를 복원하고, persistence ambiguity·generic/internal error·복수 class·위조 sentinel은 terminal mutation 0으로 닫는다. Commit 응답 유실은 parent cancellation과 분리한 최대 5초 read-only correlation만 수행하며 mutation을 반복하지 않는다. Direct·correlated 결과의 lineage와 bounded DTO도 재검증한다. [EVD-20260723-040](./evidence/2026-07.md#evd-20260723-040--bounded-cleanup-terminal-orchestration)과 [HR-20260723-31](./reports/human/HR-20260723-31-cleanup-terminal-orchestration.md)에 local unit/race와 terminal-store Firestore Emulator 경쟁 범위를 기록한다. Operator hold release, accepted/held/rejected cleanup, nested purge, scheduler/startup/readiness, staging/production Firebase·GCS와 actual object delete runtime은 계속 미구현·미연결이다.
- [ADR-0033](./decisions/ADR-0033-fenced-resumable-receipt-linkage-purge.md)의 R8k-a/b와 R8k-c cleanup-target 경로를 local gate로 구현했다. R8k-a는 deterministic job/key/hash, strict codec, receipt writer fence와 create-once admission을 제공한다. R8k-b는 nested `recoveryAttempts`를 bounded `page_size+1`로 발견하고 transaction 안에서 current page·lookahead와 exact child를 다시 읽어 검증한 뒤 attempt delete와 cursor/count/revision을 원자 commit한다. R8k-c는 새 cleanup target+inverse link atomic create, tenant-wide legacy target create-only backfill에 이어 등록된 cleanup target+link를 bounded transaction으로 삭제하고 `link_cursor`, `target_deleted_count`, revision을 함께 전진시킨다. Poison 한 건이나 finding link는 whole-page hold이며 response loss 뒤 mutation을 재호출하지 않는다. Client Rules는 nested link와 finding get/list/write를 거부한다. 근거는 [EVD-20260723-043](./evidence/2026-07.md#evd-20260723-043--cleanup-target-inverse-registry와-legacy-backfill), [EVD-20260723-044](./evidence/2026-07.md#evd-20260723-044--bounded-linked-cleanup-target-purge), [UPD-20260723-10](./product-updates/UPD-20260723-10-linked-cleanup-target-purge.md), [HR-20260723-35](./reports/human/HR-20260723-35-linked-cleanup-target-purge.md)이다. ADR은 integrity finding writer/backfill/delete, fresh global verification, `ready`, final linkage, production Rules/index readiness와 runtime이 남아 `proposed`이며 production purge는 미구현·미연결이다.
- HTTP-only GCS reader, 분리된 `Versions`/`SoftDeleted` exact-path inventory, bounded `limit+1` 관찰, generation+metageneration read precondition, raw compressed-byte flag와 typed provider error 경계가 `main`에 구현됐다. local synthetic 계약은 [EVD-20260721-020](./evidence/2026-07.md), exact raw·manifest HTTP read와 metageneration precondition의 pinned official testbench 결과는 [EVD-20260721-021](./evidence/2026-07.md)에서 `verified`됐다. version·soft-delete staging 의미와 runtime은 미검증이다.
- strict canonical manifest·receipt cross-lineage, exact compressed digest, 2MiB bounded single-stream gzip, strict telemetry v2 payload와 explicit validator·codec registry가 pure content boundary로 구현돼 전체 local gate·독립 재리뷰·clean CI를 통과했다. [EVD-20260721-022](./evidence/2026-07.md)은 `verified`이지만 GCS orchestration·열 classification·log privacy scan·runtime 증거는 아니다.
- server-only current consent projection의 Firebase client direct read/write 차단
- Firestore client read를 own-person 또는 `case_worker`·`tenant_admin` 운영 범위로 제한하고 tenant/person query constraint를 고정한 local Rules Emulator 검증. production Rules에는 미배포
- adapter 미구성 상태에서 `/healthz=200`, `/readyz`와 ingest는 `503`

다음은 아직 운영 완료로 주장하지 않는다.

- background GPS 실기기 검증과 모바일 업로드
- 실제 Firebase ID token/App Check가 연결된 실행 경로
- production Firebase Rules 배포와 실제 mobile/admin query·index 검증
- production transaction·ADC/IAM, composite index `READY`, Cloud Storage lifecycle과 실제 receipt/object/manifest 복구 실행 검증. `status` 또는 `next_recovery_at`이 누락된 receipt는 due query에 보이지 않으므로 별도 bounded control-integrity audit도 필요
- 수리데이터 실제 이관, ML 학습, ONNX 배포, 생존분석
- 기관 콘솔, field pilot, 운영 SLO, AI report agent

최신 실제 상태는 [제품 업데이트](./product-updates/README.md)와 [증거 인덱스](./evidence/2026-07.md)를 우선한다.

## 5. 변경 규칙

- 범위 또는 성공 조건을 바꾸면 `PROJECT_CHARTER.md`와 ADR을 함께 갱신한다.
- 월별 순서를 바꾸면 `ROADMAP.md`와 `MASTER_EXECUTION_PLAN.md`의 차이를 기록한다.
- 저장·권한·신뢰 경계를 바꾸면 아키텍처, Target Domain Model, 관련 ADR을 갱신한다.
- 검증 기준을 바꾸면 Validation Plan에 이유와 적용 시작 버전을 남긴다.
- 미래 정기리포트의 계획 문구는 바꿀 수 있지만 실제 수행처럼 표현하지 않는다.
- [ADR-0060 — R11 calibration estimability gate](./decisions/ADR-0060-r11-calibration-estimability-gate.md)
- [UPD-20260813-30 — calibration readiness presentation](./product-updates/UPD-20260813-30-calibration-readiness-presentation.md)
- [HR-20260813-23 — 보정 가능성 화면 사람 검토](./reports/human/HR-20260813-23-calibration-readiness-review.md)
- [ADR-0061 — R12 근거 연결형 결정론적 보고서](./decisions/ADR-0061-r12-grounded-report-fallback.md)
- [UPD-20260813-31 — R12 근거 연결형 fallback 보고서](./product-updates/UPD-20260813-31-r12-grounded-report.md)
- [ADR-0062 — R12 source assessment 무결성 재검증](./decisions/ADR-0062-r12-source-assessment-integrity.md)
- [UPD-20260813-32 — R12 source assessment 무결성 gate](./product-updates/UPD-20260813-32-r12-source-integrity.md)
- [HR-20260813-24 — R12 source 무결성 경계 검토](./reports/human/HR-20260813-24-r12-source-integrity-review.md)
- [ADR-0063 — R12 완전한 Fact·claim profile](./decisions/ADR-0063-r12-complete-fact-claim-profile.md)
- [UPD-20260813-33 — R12 완전한 Fact·claim profile](./product-updates/UPD-20260813-33-r12-complete-profile.md)
- [ADR-0064 — report claim persistence binding](./decisions/ADR-0064-report-claim-persistence-binding.md)
- [UPD-20260813-34 — report claim Rules binding](./product-updates/UPD-20260813-34-report-claim-rules-binding.md)
- [HR-20260813-25 — report claim 저장 경계 검토](./reports/human/HR-20260813-25-report-claim-binding-review.md)
- [ADR-0065 — 보고서 생성·검토·발행 상태 분리](./decisions/ADR-0065-report-generation-review-publication-states.md)
- [UPD-20260813-35 — R12 report run lifecycle](./product-updates/UPD-20260813-35-report-run-lifecycle.md)
- [HR-20260813-26 — R12 생성·검토·발행 상태 화면 검토](./reports/human/HR-20260813-26-report-run-lifecycle-review.md)
- [ADR-0066 — unsupported candidate claim 기본 제외](./decisions/ADR-0066-unsupported-claim-disposition.md)
- [UPD-20260813-36 — unsupported claim 자동 제외](./product-updates/UPD-20260813-36-unsupported-claim-omission.md)
