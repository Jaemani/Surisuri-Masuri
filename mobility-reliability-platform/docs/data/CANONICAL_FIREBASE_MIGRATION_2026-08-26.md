# 성동구 Firebase 표준 구조 교정 결과

## 결과

2026-08-26 `soo-ri` Firestore의 기존 최상위 컬렉션은 수정·삭제하지 않고, 성동구 운영 tenant 아래 표준 구조를 추가했다.

- Firebase project: `soo-ri`
- tenant ID: `01a03b5d-d400-76ea-a478-7c676b7ca817`
- import run ID: `01a03b5d-d400-795f-a478-2391e4d68d09`
- mapping version: `soo-ri-firestore-to-canonical.v1`
- manifest SHA-256: `445166889f9ea7fc5724aab918399471ab55aedfc55df05794da553bb3d132de`
- source manifest SHA-256: `5ea1fa746a218cedf01c1916a5e74d44a30c0e283369b9b61ef168e7f1c8bd52`
- 생성·검증 문서: 1,585개
- 충돌: 0건
- 재실행 시 변경: 0건

## 이관 결과

| 영역 | 원본 | 표준 구조 | 별도 검토 |
|---|---:|---:|---:|
| 이용자 | 32 | people 32, privatePeople 32 | Auth 미확인 1 |
| 로그인 membership | Firebase UID 32 | active beneficiary 31 | Auth에 없는 UID 1 |
| 기기 | 106 | devices 106 | 미배정 74 |
| 기기 배정 | userId 값 34 | active assignments 32 | 고아 참조 2 |
| 수리 | 136 | completed legacy repairs 135, items 164 | 날짜 오류 1 |
| 자가점검 | 19 | inspections 18, observations 288 | 기기 참조 오류 1 |
| 수리기관 | 40 | repairStations 40 | service tenant 승격 0 |
| 보호자 | 1 | 관계 0 | 이용자 연결 근거 없음 1 |
| 과거 보고서·작업 | 1·11 | 원본 보존 | 검증된 근거 보고서로 승격 0 |

## 지속 구조

```text
/tenants/{tenant UUIDv7}
  /memberships/{Firebase UID}
  /people/{person UUIDv7}
  /privatePeople/{person UUIDv7}
  /personRelationships/{relationship UUIDv7}
  /devices/{device UUIDv7}
  /deviceAssignments/{assignment UUIDv7}
  /repairWorkOrders/{work-order UUIDv7}          # 앞으로 발생하는 수리 업무
  /repairs/{repair UUIDv7}/items/{item UUIDv7}   # 완료 수리 이력
  /inspections/{inspection UUIDv7}/observations/{observation UUIDv7}
  /repairStations/{station UUIDv7}
    /privateProfile/contact
  /trips/{trip UUIDv7}                           # GPS 원본이 아닌 요약
  /subsidyAccounts/{account UUIDv7}/transactions/{transaction UUIDv7}
  /externalIdentifiers/{crosswalk UUIDv7}
  /importRuns/{run UUIDv7}
  /importRecords/{record UUIDv7}
```

ID는 source collection과 Firestore document ID를 기준으로 결정적으로 생성한다. 공개 기기 코드는 내부 ID가 아니며, Firebase UID는 로그인·membership ID일 뿐 person ID로 사용하지 않는다.

## 보정하지 않은 값

- 보호자 1건은 현재 이용자와 연결 근거가 없어 관계를 만들지 않았다.
- 미배정 기기 74대에 가상 이용자를 만들지 않았다.
- 과거 수리자의 이름을 로그인 계정이나 수리자 membership으로 만들지 않았다.
- 과거 수리소 40곳을 독립 service tenant로 승격하지 않았다.
- 과거 수리비는 지원금 원장 거래로 만들지 않았다.
- 자가점검의 `false`는 정상 대신 `not_observed`로 보존했다.
- GPS·주행 데이터가 없으므로 trip, 좌표, 이동거리를 만들지 않았다.
- 과거 생성 보고서는 검증된 evidence fact나 보고서 claim으로 승격하지 않았다.

## 운영 원칙

이관기는 `plan → expected manifest hash 확인 → create-only apply → verify` 순서로 실행한다. 기존 문서와 다른 hash의 표준 문서가 있으면 덮어쓰지 않고 충돌로 중단한다. 원본 최상위 컬렉션은 과도기 조회와 복구를 위해 보존하며, 별도 암호화 snapshot·보존기간·삭제 승인이 끝나기 전 제거하지 않는다.

운영 콘솔은 `CANONICAL_TENANT_ID`가 설정되면 표준 tenant 구조를 우선 읽는다. 표준 구조가 없을 때만 기존 읽기 projection으로 돌아간다. 로컬 Firebase 연결은 읽기 전용이며 실제 수정 명령은 인증·App Check가 적용된 Domain Command API가 연결된 뒤 활성화한다.

## 이후 데이터가 들어오는 위치

- 신규 이용자·기기·배정: backend command가 tenant 경계와 중복 배정을 검증해 생성
- 신규 수리: `repairWorkOrders` 상태기계로 처리 후 검증 완료 사실을 `repairs/items` archive로 투영
- 수리자: 수리기관 onboarding, Firebase Auth, active membership, 기관 간 grant가 모두 확인된 뒤 연결
- GPS: 모바일 명시적 주행 시작 → Cloud Storage 압축 batch 원본 → Firestore `trips` 요약
- 지원금: 정책·계정이 승인된 뒤 0원이 아닌 불변 transaction만 append
- 보고서: evidence fact checksum과 사람 검토·발행 상태가 있는 신규 report run만 정식 보고서로 취급

관련 기준: [Target Domain Model](./TARGET_DOMAIN_MODEL.md), [Migration Gates](./MIGRATION_GATES.md), [Legacy Inventory](./LEGACY_DATA_INVENTORY.md), [CONTEXT](../../CONTEXT.md).
