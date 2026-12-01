# EVD-20260920-001 — App Review 사전 보완 검사

- 생성: 2026-09-20 KST / Codex
- 환경·데이터: local, demo fixtures 및 테스트; 운영 개인정보 미사용
- 상태: 로컬 코드 검증. 제출 승인·실기기 검사·운영 배포 아님.
- 출처: Vitest, TypeScript, Expo export, Playwright, 출시 체크리스트 실행 결과
- 위치: `apps/mobile/dist/review-preview`, `apps/mobile/dist/review-ios`, `playwright-report`; 로컬 개발자 접근
- 사용처: [제품 업데이트](../product-updates/UPD-20260920-01-review-preflight.md)

## 결과

- 모바일 단위 테스트 288개 통과. public service URL 검증 12개 포함.
- 모바일 TypeScript 검사 통과.
- 모바일 Playwright 4개 흐름 통과 (도움말 열기/닫기, 역할 링크, 이동 기록, 수리 요청 검토·수리자 작업). 기존 스크린샷 기준 변경 없음. 로그인 전 화면의 native 실기기 UI 검사는 별도다.
- Expo web 및 iOS JS/assets export 통과. signed archive 빌드가 아니다.
- `pnpm run check:app-store`는 미완료 10개 영역을 출력하고 exit 1로 차단한다. 이를 제품 테스트 실패나 심사 준비 완료로 오해하지 않는다.
- 문의·개인정보 URL은 미설정 상태다. 구성 코드는 추가했으나 실제 공개 페이지·연락처의 연결을 검증한 것은 아니다.

## 한계

계정 삭제·데이터 보존·위치 동의/철회·서버 배포·심사용 계정·서명은 아직 별도 완료가 필요하다. 도움말과 연락처 링크만으로 삭제 요건을 충족했다고 주장하지 않는다. 법적 운영 주체·고객지원 연락처·데이터 보존 정책은 사용자 확인 대기다. 공개 부스 사이트는 이번 작업에서 재배포하지 않았다.
