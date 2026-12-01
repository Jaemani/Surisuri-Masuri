# Legacy Importer

기존 Firestore 데이터를 tenant-scoped canonical 구조로 추가 이관하는 Admin 전용 도구다. 원본 collection을 수정·삭제하지 않으며 기본 명령은 dry-run이다.

## 구조

- `src/index.js`: 기존 순수 정규화·hash 함수
- `src/canonical-plan.js`: UUIDv7 ID, 관계 해석, canonical write plan, reconciliation
- `src/firestore-cli.js`: 실제 source read, Auth 대조, create-only apply, verify
- `test/`: 개인정보 없는 단위 fixture

## 실행 순서

```bash
export GOOGLE_APPLICATION_CREDENTIALS=/secure/path/service-account.json

pnpm --filter @mobility-reliability/legacy-importer firebase plan \
  --project soo-ri \
  --tenant-id <UUIDv7> \
  --institution-name 성동구

pnpm --filter @mobility-reliability/legacy-importer firebase apply \
  --project soo-ri \
  --tenant-id <UUIDv7> \
  --institution-name 성동구 \
  --expected-manifest-hash <DRY_RUN_HASH>

pnpm --filter @mobility-reliability/legacy-importer firebase verify \
  --project soo-ri \
  --tenant-id <UUIDv7> \
  --institution-name 성동구 \
  --expected-manifest-hash <DRY_RUN_HASH>
```

CLI 출력에는 collection별 count, hash, conflict count만 포함한다. source record, 이름, 전화번호, 메모, 좌표는 출력하지 않는다. 기존 target path에 다른 `migration_content_hash`가 있으면 덮어쓰지 않고 중단한다.

## 데이터 경계

- 이름·전화번호: `privatePeople`
- 기기와 이용자: `deviceAssignments`
- 과거 완료 수리: `repairs/items`, `source_quality=legacy_unverified`
- 과거 자가점검 false: `not_observed`
- 고아 관계·잘못된 날짜: server-only `importRecords`
- legacy ID crosswalk: server-only `externalIdentifiers`
- GPS 원본·지원금 거래·수리자 membership: 근거 없이 생성하지 않음

현재 성동구 실행 결과는 [Firebase 표준 구조 교정 결과](../../docs/data/CANONICAL_FIREBASE_MIGRATION_2026-08-26.md)에 고정되어 있다.
