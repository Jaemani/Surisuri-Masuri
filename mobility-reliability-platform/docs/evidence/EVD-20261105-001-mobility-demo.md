# 이동량 기반 mock 모델 검증

입력/생성기/계산: `packages/domain-workflows/src/mobility-demo.js`. seed 20261105, 단일 기관의 실제 자료와 무관한 예시. 120기기·2160관측; 96기기/1728관측 학습, 24기기/432관측 평가. 관측은 합성 입력·라벨이지 실제 2160건의 수리나 GPS 기록이 아니다.

평가 재현: `node --input-type=module -e 'import {mobilityDemoEvaluation} from "./packages/domain-workflows/src/mobility-demo.js"; console.log(mobilityDemoEvaluation)'` (프로젝트 셸에서는 rtk proxy 접두사).

- 모델 Brier: 0.16541477624220635.
- 학습셋 발생률 상수 기준 Brier: 0.19145983367626998.
- 생성 규칙과 모델 입력이 대응하는 시뮬레이션 결과이며 실제 데이터 성능 증거가 아님.
- 모델 테스트 3개 통과: 범위 밖 입력 차단, 사용량 변화, 수리한 부위만 변화, 학습/평가 기기 분리.
- 모바일 기존 테스트 403개 및 모바일/서버 타입 검사 통과.
- Playwright 3개 통과: 좁은 화면, 기존 관리/수리 흐름, 이동량 시나리오/상담 요청. 320px에서 가로 넘침 없음.
- HTML 보고서 렌더링 확인. 페이지는 실제 기능 범위와 mock 평가의 한계를 명시.
- iOS Hermes 번들 export 성공: `apps/mobile/dist/mobility-demo-ios`. 이는 서명된 설치 파일이나 TestFlight 배포가 아니다.
- `getMobileProductSnapshot` 단일 함수 배포 성공: 전용 테스트 계정 노출 플래그 반영. 새 UI는 새 앱 번들에 포함되어야 보인다.

서버 `mobilityDemo` 플래그는 이미 검증된 전용 테스트 기관/기기/소유 태그 분기 안에서만 true. 운영 계정에는 추가하지 않음. 실제 텔레메트리·원본 데이터·연구 export를 수정하지 않음. 기존 설치 앱에 새 UI가 자동으로 생기는 것은 아니며 새 번들 설치가 필요.

관련 [계획](../plans/FINAL_DEMO_MOBILITY_2026-11-05.md), [제품 변경](../product-updates/UPD-20261105-01-mobility-demo.md).
