# 점검 진입점 검증

- 범위: 모바일 점검·관리의 수리 횟수 기반 확인 순서 및 부위별 안내 연결.
- 단위 테스트: 개인 기록 정렬, 데이터 없음 기본 안내, 기존 유효성 검사·관리 팁을 함께 검사한다.
- 브라우저 테스트: `tests/e2e/mobile-web.spec.ts`의 `connects personal maintenance`에서 확인 순서 버튼 → 부위 안내 → 관리 팁 → 선택 부위가 입력된 수리 요청을 검사한다.
- 제한: 브라우저 테스트는 실제 Firebase 로그인·GPS 업로드 및 TestFlight 배포의 검증이 아니다. 본 변경은 회귀 모델 성능 개선을 주장하지 않는다.

제품 변경: [점검 안내 진입점 개선](../product-updates/UPD-20261103-01-maintenance-priorities.md).
