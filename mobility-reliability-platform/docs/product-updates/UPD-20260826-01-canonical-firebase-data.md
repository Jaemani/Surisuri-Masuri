# UPD-20260826-01 — 성동구 Firebase 표준 데이터 연결

- 기준일: 2026-08-26
- 상태: implemented / live Firebase migration verified
- 대상: 성동구 기관 운영자

## 변경

- 기존 `soo-ri` 최상위 컬렉션을 삭제하거나 덮어쓰지 않고 UUIDv7 tenant 아래 표준 구조로 추가 이관했다.
- 이용자를 핵심 관리대상으로 두고 보호자는 검증된 관계가 있을 때만 이용자 정보에 연결하도록 고정했다.
- 이용자 32명, 기기 106대, 유효한 기기 배정 32건, 과거 수리 135건, 점검 18건, 수리기관 40곳을 canonical projection에서 읽는다.
- 미배정 기기 74대, 날짜 오류 수리 1건, 고아 점검 1건, 고아 보호자 1건은 가상 관계나 현재 시각으로 보정하지 않았다.
- 과거 수리는 현재 수리 요청과 분리된 `legacy_unverified` 완료 이력으로 표시하고 읽기 전용으로 제한했다.
- 과거 수리비는 지원금 거래로 만들지 않았고, GPS가 없으므로 주행·좌표·이동거리도 만들지 않았다.
- 이관기는 개인정보를 출력하지 않는 dry-run, expected manifest hash, create-only 적용, 충돌 검증, 동일 실행 무변경 확인을 제공한다.

## 검증과 경계

- 실제 `soo-ri` 적용: 계획 문서 1,585개, 충돌 0, 적용 후 1,585개 동일 hash 검증, 두 번째 적용 변경 0
- live local console: canonical source, 이용자 32·기기 106·수리 135·점검 18·수리기관 40·보고서 1, browser console error 0
- importer 12 tests, console 27 tests, TypeScript, production build, 문서 검사, Playwright console 8 flows 통과
- Firestore Rules Emulator는 이 Mac에 JDK 21이 없어 실행하지 못했다. 기존 catch-all deny에 더해 import/private station path를 명시적으로 deny했지만 emulator 재검증과 production Rules 배포는 남아 있다.
- 과거 보고서 1건과 작업 11건은 원본 참고자료로만 유지하며 검증된 evidence fact나 발행 보고서로 승격하지 않았다.
- 실제 GPS 수집, 지원금 정책·원장, 수리기관 tenant onboarding, 수리자 Auth/membership, 운영자 계정, App Check와 production command API는 아직 연결되지 않았다.

관련: [표준 구조 교정 결과](../data/CANONICAL_FIREBASE_MIGRATION_2026-08-26.md), [EVD-20260826-001](../evidence/2026-08-product.md#evd-20260826-001--성동구-firebase-표준-구조-이관과-console-연결)
