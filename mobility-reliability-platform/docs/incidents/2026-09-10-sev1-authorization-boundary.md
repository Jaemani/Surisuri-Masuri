---
id: INC-20260910-01
title: 출시 전 권한 경계 결함 조사
severity: SEV-1
status: investigating
started_at: unknown
detected_at: unknown
mitigated_at: unknown
resolved_at: unknown
owner: unassigned
reviewed_at: unknown
---

# 출시 전 권한 경계 결함 조사

## 확인 사실과 영향

출시 점검에서 명령 결과 재사용과 권한 기간 검사의 방어 누락을 확인했다. 로컬 수정·회귀 검증은 끝났으나 운영 반영은 하지 않았다. 실제 악용·노출·중복 업무가 발생했다는 증거는 없고 운영 이력 조사는 남아 있다. 개인정보 접근 가능성을 고려해 조사 단계에서 SEV-1로 상향 가정한다.

대상은 domain-command와 모바일 인증 runtime이다. 최악의 가능성은 동일 기관 내 다른 주체의 요청 결과 접근 또는 잘못된 유효기간 데이터의 허용이다. 기관 간 노출이 재현됐다는 의미는 아니다. 영향 시작 시각과 사용자 수는 unknown.

## 탐지·원인·조치

자동 운영 모니터링이 아니라 코드 검토로 탐지했다. 직접 원인은 요청 재사용 주체 검사가 없던 점과, 잘못된 선택적 만료값을 미지정 값처럼 처리하던 점이다. 기존 테스트에 이 거부 시나리오가 없었다.

| 시각(KST) | 확인·조치 |
| --- | --- |
| unknown (2026-09-10 세션) | 검토 중 권한 경계 결함 확인; 로컬 보완 착수 |
| 2026-09-10 00:45 | 수정 후 Firestore 통합 29 tests와 모바일 270 tests 통과 |

운영 데이터 정정·삭제·키 변경·배포는 수행하지 않았다. 로컬 테스트만으로 상태를 resolved로 바꾸지 않는다.

## 남은 조치

- 운영 담당자 지정 및 기존 영수증의 소유자·불변 이벤트 대조: 출시 배포 전 필수.
- 수정 함수 배포와 운영 권한 경계 재검증: 배포 권한·호환성 검토 후 진행.
- 실제 영향 조사와 보안 로그 확인: 담당자·일정 확정 필요. 원본 개인정보나 악용 절차는 공개 문서에 기록하지 않음.
- 조사 결과와 복구 증거가 없으므로 종료하지 않음.

관련: [검증](../evidence/EVD-20260910-001-ios-release-hardening.md), [결정](../decisions/ADR-0067-identity-bound-command-replay.md), [제품 보완](../product-updates/UPD-20260910-01-release-auth-hardening.md).
