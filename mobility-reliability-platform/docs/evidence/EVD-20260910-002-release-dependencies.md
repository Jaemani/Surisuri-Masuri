# EVD-20260910-002 — 출시 의존성 정렬과 보안 검사

- 생성: 2026-09-10 KST / Codex
- 환경·데이터: local/test
- 상태: verified (아래 명시된 자동검사 범위)
- 출처: Expo CLI, pnpm advisory 검사, Xcode 출력, 수정된 package.json / pnpm-lock.yaml / pnpm-workspace.yaml
- 접근: 저장소; 토큰·개별 이용자 정보 없음
- 사용처: [출시 검토](../plans/APP_STORE_RELEASE_REVIEW_2026-09-10.md), [제품 업데이트](../product-updates/UPD-20260910-01-release-auth-hardening.md)

## 호환성

Expo 권장과 불일치하던 직접 의존성 9개를 `expo install --fix`로 정렬했다. Expo 57.0.21, React Native 0.86.3, Location/TaskManager 57.0.16 등을 적용했다. 이후 `rtk proxy pnpm exec expo install --check`는 `Dependencies are up to date`로 종료했다.

변경 전 native Release Simulator 빌드는 `DebugStringConvertible.h file not found`로 실패했고 React-rendererdebug 단일 target에서도 재현됐다. 헤더 파일은 존재했으나 Xcode HEADER_SEARCH_PATHS에 Ruby 배열의 문자열 표현이 들어 있었다. Expo autolinking 57.0.8의 precompiled header 추가 코드가 배열을 직접 문자열에 보간했고, 갱신된 57.0.12에는 `existing.join(' ') if existing.is_a?(Array)`가 있다. 생성된 Pods 자체에 수동 수정하지 않고 호환 패치와 재생성을 사용했다. 전체 native 빌드 완료 여부는 별도 결과로 확정한다.

## 보안 검사

`rtk proxy pnpm audit --prod --json` 결과:

| 시점 | critical | high | moderate |
| --- | --- | --- | --- |
| 변경 전 | 0 | 30 | 9 |
| 호환 패치와 범위 제한 overrides 적용 후 | 0 | 0 | 1 |

같은 API 버전 계열의 xmldom, brace-expansion, js-yaml, image-size, nanoid, browserslist, postcss, qs, baseline-browser-mapping 패치를 적용했다. 버전 범위를 제한해 다른 major까지 무조건 교체하지 않았다. 이 검사는 알려진 JS 패키지 advisory 결과이며 앱의 보안 전체나 native SDK 취약점 부재를 증명하지 않는다.

남은 [uuid advisory GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq)는 buffer를 넘기는 v3/v5/v6의 경계 검사다. uuid 7.0.3은 xcode 3.0.1, uuid 9.0.1은 서버 Storage 의존성의 gaxios 6.7.1/teeny-request 9.0.0을 통해 남는다. 조사한 호출부는 모두 인자 없는 v4 호출이다. 위험을 무시하거나 감사에서 숨기지 않았으며, 공급 패키지 갱신 또는 예외 수용 여부는 출시 담당자의 최종 검토 대상이다. 이 한 건을 위해 uuid 7/9를 11로 검증 없이 강제 변경하지 않았다.

## 패치 후 재검증

- workspace `pnpm test`: 통과. mobile 270, console 47, Firebase Rules 45, domain pure 43 및 계약/워크플로/이관/보고서 검사 포함.
- workspace `pnpm check`: JDK 21 환경 지정 후 통과. 최초 미지정 실행은 Java 버전 조건으로 실패했으며 코드 오류와 구분한다.
- Playwright 10 flows: 기존 snapshot을 갱신하지 않고 재실행 통과.
- Android/iOS Expo export: 재실행 통과. native archive와 다름.
- CocoaPods 설치: 116 pods 성공. 생성된 ios와 Pods를 재생성했으며 앱 원본 TS 코드를 삭제하지 않음.
- domain-command Firestore 통합 29 tests: 최종 의존성에서도 재실행 통과.
- console production build: 성공; 500KB 초과 chunk 경고는 남음.
- Go telemetry gateway: 호스트 PATH에 Go가 없어 첫 명령은 실행 실패. 기존 `golang:1.26.5-bookworm` 컨테이너에 monorepo를 read-only로 연결해 `go test -mod=readonly ./...` 재실행 성공. 별도 운영 자격증명·에뮬레이터가 필요한 통합 경로의 성공을 의미하지 않음.

Emulator에는 JDK 21을 명시해야 한다. 현재 Xcode/Pods 조합의 signed release, App Attest, APNs 및 실제 iPhone GPS는 이 증거로 승인되지 않는다.

## 운영 권한 재조회

루트 서비스 계정의 단기 토큰을 출력하지 않고 IAM/Cloud Resource Manager의 `testIamPermissions`에 사용했다. `iam.serviceAccounts.actAs` (soo-ri@appspot.gserviceaccount.com), `run.services.create`, `run.services.update`는 반환됐고, 요청한 `cloudbuild.builds.create`, `resourcemanager.projects.setIamPolicy`는 반환되지 않았다. 두 요청은 HTTP 200이었다. 권한을 실제 변경한 작업이 아니다. 현재 대상 tenant의 commandIdempotency count는 0이다.
