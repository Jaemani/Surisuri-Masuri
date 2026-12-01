# 공통 색상 기반

모바일과 기관 콘솔은 [tokens.json](./tokens.json)을 단일 색상 원본으로 사용한다. 승인된 서비스 로고의 파랑 `#2080E0`, 남색 `#183048`을 기준으로 하되 작은 버튼의 흰 글씨 대비를 위해 주요 행동은 `#146BC0`을 사용한다.

| 역할 | 토큰 |
| --- | --- |
| 주요 행동·선택 | primary / primaryPressed / primarySoft / primaryBorder |
| 본문·보조 정보 | ink / muted / faint |
| 배경·카드·구분 | canvas / surface / subtle / border |
| 실제 정상·완료 | success / successSoft |
| 주의·오류 | warning / warningSoft, danger / dangerSoft |

초록을 로고 주요색이나 일반 버튼에 사용하지 않는다. 경고·오류·완료 의미는 색만으로 전달하지 않고 텍스트·아이콘을 함께 유지한다. 로고 파일은 기존 승인 자산을 그대로 사용한다.

색상 변경 시 JSON을 수정하고 저장소 루트에서 `node scripts/generate-design-tokens.mjs`를 실행한다. 생성된 `apps/console/src/brand-tokens.css`의 값은 직접 수정하지 않는다. 모바일은 JSON을 직접 가져온다. `pnpm check:design`은 생성 파일 동기화·두 제품의 공통 원본 사용·로고 계열·지정 텍스트 대비를 검사한다.

이는 전체 디자인 시스템 완성이 아니라 공통 색상 기반이다. 타이포그래피·컴포넌트·상태·큰 글씨·VoiceOver의 통합 규격은 별도 검증 대상이다. [현재 브라우저 QA](../../design-qa.md)를 참고한다.
