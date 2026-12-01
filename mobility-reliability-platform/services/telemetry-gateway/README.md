# Telemetry gateway

## 2026-10-15 release verification

탈퇴 대기/처리/실패/완료 계정은 권한 snapshot 및 receipt 예약 Firestore transaction 모두에서 차단한다. 알 수 없거나 손상된 탈퇴 문서는 fail closed 처리한다. 전체 Go 테스트와 linux/amd64 non-root 이미지의 로컬 health/ready·미인증 업로드 검사를 통과했지만, Registry push 및 Cloud Run 배포는 아직 완료하지 않았다. [증거](../../docs/evidence/EVD-20261015-005-release-server-verification.json).

일반 `Dockerfile`은 BuildKit source build용이며 Cloud Build 설정에서도 BuildKit을 명시한다. Docker VM의 디스크가 부족한 경우에는 공식 Go 컨테이너로 동일 소스를 `CGO_ENABLED=0 GOOS=linux GOARCH=amd64`로 컴파일한 뒤, 바이너리만 담긴 별도 context를 `Dockerfile.prebuilt`로 포장할 수 있다. 이 경로는 소스 테스트를 대신하지 않으며, 테스트·바이너리 생성·이미지 플랫폼·runtime smoke 결과를 함께 기록해야 한다. 인증 JSON은 두 build context 어디에도 포함하지 않는다.

모바일 텔레메트리 수집에 집중하는 scale-to-zero Go Cloud Run 서비스입니다.

현재 구현된 kernel 책임:

- duplicate key·invalid UTF-8까지 거부하는 strict `telemetry-batch.v2` decode와 최대 500 sample 검증
- request body 2MiB 제한과 좌표값이 없는 안정적 오류 응답
- Firebase UID·App ID를 raw body와 분리한 verifier principal
- membership·기기 배정·server trip·installation·현재 정밀위치 동의를 서버 상태로 검사하는 authorizer 계약
- client 문자열 없이 파생한 idempotency key, client batch ID와 server UUIDv7 batch ID를 분리한 replay/conflict 계약
- 결정론적 gzip raw object와 canonical immutable manifest 계약
- `DoesNotExist`, exact generation read, SHA-256·CRC32C·size 검증을 사용하는 Cloud Storage adapter
- raw·manifest의 path/hash/checksum/size/generation 전체를 고정하는 Firestore receipt finalizer
- raw 충돌만 terminal rejection으로, manifest 충돌은 복구 가능한 reserved 상태로 유지하는 단계별 오류 계약
- reserved receipt의 최초 lease, active replay 차단, 만료 takeover와 단조 증가 fencing token
- current fence를 요구하는 `MarkStored`·`MarkRejected`와 safe lease release
- request lease 갱신, sweeper 전용 recovery claim, recovery attempt `started` 원장과 reserved-origin cleanup transition
- deadline cleanup에서 exact expired forward attempt를 같은 transaction으로 `failed/lease_expired` 종료하고 missing·malformed linkage를 write-zero로 거부하는 원장 경계
- immutable transition time·policy와 `11m > max lease 5m + complete StoreBatch 5m` quiet-period, cleanup-only fenced lease·attempt claim과 expired takeover
- caller deadline을 포함해 전체 raw+manifest `StoreBatch`를 최대 5분으로 제한하고 cancellation 뒤 추가 GCS create·trusted late-success를 차단하는 artifact mutation 경계
- replay authorization의 receipt read-time coherence와 deadline·clock skew·revision overflow fail-closed 검사
- forward recovery, accepted integrity audit와 `cleanup_dry_run`을 issuer·request shape·fence별로 분리하는 provider-neutral artifact classification 계약과 opaque read grant
- duplicate key·unknown field·invalid UTF-8·64KiB 초과 입력을 거부하는 strict telemetry manifest decoder
- Cloud Run용 timeout·graceful shutdown·non-root distroless image

구현됐지만 executable에 아직 연결하지 않은 adapter 기반:

- strict 단일 Authorization Bearer와 `X-Firebase-AppCheck` header parser
- Firebase Admin Go SDK 기반 ID token·App Check 검증 wrapper
- Firebase UID·App ID principal 분리와 App ID allowlist
- invalid `401`, unlisted app `403`, verifier provider failure `503` 오류 계약
- production SDK factory의 emulator 환경변수 fail-closed 검사
- tenant·beneficiary membership·app installation·server trip·exact 기기 배정·현재 정밀위치 동의를 교차 검사하는 pure policy
- 좌표/body 없이 bounded exact path만 읽는 Firestore authorization snapshot adapter
- pseudonymous current-consent state ID와 sample 최소·최대 시각 검사
- authorization 재평가와 두 uniqueness index·최초 receipt 생성을 결합한 Firestore transaction adapter
- replay·두 conflict·partial/corrupt linkage의 fail-closed 판정과 30일 receipt lineage
- raw/manifest partial failure와 finalizer retry를 같은 artifact generation으로 수렴시키는 ingest service
- HTTP Cloud Storage client와 read-only scope를 직접 소유하는 artifact inventory reader factory
- `Versions:true`와 `SoftDeleted:true`를 분리한 exact `Prefix`·`MatchGlob` generation inventory와 bounded `limit+1` 관찰
- exact generation+metageneration precondition, manifest/raw compressed flag 분리, `maxBytes+1` read와 typed provider error 경계
- generation-pinned classifier orchestration, manifest/raw cross-lineage 검증과 raw codec·validator registry
- classifier 결과를 소비하는 bounded single-receipt reconciler와 attempt completion/failure
- tenant-scoped due query, deterministic pagination, fixed-cutoff advisory checkpoint와 transactional claim을 합성한 bounded outer worker component
- cleanup first claim·expired takeover transaction adapter와 concurrent winner·rollback 회귀 검증
- exact cleanup receipt·started attempt·fence를 다시 확인하는 cleanup read authorizer, request와 mutable classification output 전체의 evidence seal
- attempt ID path에 exact generation/hash·bounded inventory를 create-once로 고정하는 cleanup dry-run target transaction, concurrent created/replayed 수렴·conflict write-zero와 client Rules deny
- concrete Firestore current target snapshot만 발급하는 30초 이하 cleanup delete grant와 zero/forged/stale fence 거부
- raw-first exact generation+metageneration conditional delete, regular/soft-deleted complete-empty audit와 raw-only/manifest-only counterpart path 확인
- delete·inspect 404 분리, timeout/cancel/unavailable 재감사 후 manifest mutation 0, permission/quota/412·soft-deleted/late generation fail-closed
- completion capability가 아닌 plan/target hash-bound non-authoritative success observation
- exact target·plan hash, receipt revision, cleanup fence, ledger revision, artifact·path·next phase를 묶는 30초 이하 Firestore current-state absence-audit grant
- private Ed25519 key를 내부 보관하고 paired verifier만 반환하는 exact-path inventory-only GCS auditor와 opaque evidence
- signed request·concrete grant binding·artifact·`ObservedAt`을 current transaction에서 재검증하는 raw·manifest absence phase persistence, exact replay write-zero와 generic progress 우회 차단
- expired current receipt·attempt·target의 historical binding과 live authority를 분리하고 7개 nonterminal phase를 persisted time에서 검증하는 progress-aware cleanup takeover
- prior progress 보존 `failed/lease_expired` closure, receipt fence·revision·attempt count +1과 pristine new attempt create의 원자 commit·duplicate rollback, immutable target·두 uniqueness index 불변
- exact target·plan·receipt revision·fence·artifact·pre-dispatch revision을 묶고 Firestore transaction `applied` winner만 non-zero single-artifact capability를 받는 durable cleanup dispatch
- raw 또는 manifest 하나의 bounded inventory·inspect·generation+metageneration conditional delete와 mutation 30초 상한·5초 outcome persistence grace, timeout/cancel/unavailable/response-unverifiable의 durable `unknown` 보존
- durable outcome 뒤 known result만 paired signed absence audit로 전진하고 raw absence 전 manifest 호출을 0으로 유지하는 cleanup phase executor. Replay dispatch는 `dispatch_pending`, 성공은 `ready_for_finalization`에서 정지
- exact `manifest_absence_confirmed/revision 7`, non-unknown outcome·fresh evidence와 immutable fence deadline만 받는 cleanup expiry finalizer
- attempt `completed/outcome=expired`, receipt `expired`와 receipt·두 uniqueness index의 같은 `purge_eligible_at`을 한 transaction으로 commit하고 immutable target을 보존하는 terminal 경계
- commit response loss에서 mutation을 반복하지 않고 terminal historical plan·evidence·purge를 재계산해 `committed|not_committed|unverifiable`만 반환하는 short-lived read-only correlation
- 10개 bounded cleanup error class의 exhaustive retry·hold policy와 durable `unknown` error-class persistence
- 실제 마지막 phase/revision을 보존한 `completed/cleanup_retry|cleanup_hold`, attempt+receipt 2문서 atomic commit과 immutable target·두 uniqueness index write 0
- cleanup 전용 receipt cursor, old fence expiry를 포함한 exact-boundary retry claim·pristine attempt, hold auto-claim 0과 commit-response-loss read-only correlation
- package-private sealed terminal intent만 success finalization 또는 retry·hold disposition으로 합성하고 두 mutation의 호출 합계를 invocation당 최대 1회로 제한하는 `TerminalOrchestrator`
- durable `unknown` stored class 복원, outcome/audit persistence ambiguity·generic/internal/복수-class error의 terminal mutation 0과 incomplete inventory 전용 bounded sentinel
- terminal commit 응답 유실 뒤 mutation 재호출 없이 parent cancellation과 분리한 최대 5초 read-only correlation, direct/correlated lineage 재검증과 민감 control object를 제외한 bounded terminal result
- deterministic receipt-purge key/linkage hash, strict job/fence codec와 job+receipt create-once admission, full/partial fence 뒤 linked writer fail-closed
- nested recovery-attempt `page_size+1` discovery와 transaction 내 current page·lookahead/exact raw document 재조회, delete+cursor/count/revision atomic commit
- request/sweeper terminal union과 progress-aware cleanup takeover의 historical `failed/lease_expired` ledger 검증, malformed·foreign·unsupported·nonterminal·post-fence child의 delete-zero hold
- `planned → attempts_purging → linked_documents_purging` fresh-empty phase 전환, same-page single winner와 page/phase commit-response-loss read-only correlation

아직 구현하지 않은 production 운영 경계:

- scheduler·startup composition과 실제 metrics exporter를 포함한 bounded sweeper runtime
- [ADR-0033](../../docs/decisions/ADR-0033-fenced-resumable-receipt-linkage-purge.md)의 R8k-a/b와 R8k-c 중 cleanup-target inverse registry·legacy create-only backfill·cleanup-target-only bounded target+link delete는 local component로 구현했다. Operator hold release, integrity finding schema/writer/backfill/delete, fresh final verification, `ready`, receipt·두 uniqueness index final delete는 미구현
- accepted deletion auditor, held/rejected cleanup과 auditor key rotation·cross-process lifecycle. Immutable target은 execution state로 갱신하지 않고 target 생성 뒤 renewal도 허용하지 않음
- staging bucket IAM·lifecycle·retention·soft-delete policy와 실제 삭제 drill

현재 absence evidence는 원자적 Cloud Storage snapshot이 아니다. HTTP reader가 regular generation과 soft-deleted generation을 순차 조회하므로 두 호출 사이의 out-of-band writer race가 남는다. Post-quiescence application writer fencing과 staging의 least-privilege IAM/write exclusion을 검증하기 전에는 production readiness 또는 point-in-time proof로 해석하지 않는다.

request ingest 경로의 Firebase ID token/App Check verifier, Firestore admission transaction,
Cloud Storage artifact store와 UUIDv7 generator는 `cmd/server`에 주입되어 있다. 실행에는
`GOOGLE_CLOUD_PROJECT`, `TELEMETRY_BUCKET`, `ALLOWED_FIREBASE_APP_IDS`가 모두 필요하며
하나라도 없으면 process가 fail-closed한다. Scheduler, recovery worker startup과 metrics
exporter는 아직 연결하지 않았으므로 forward ingest와 별개인 자동 복구·정리 runtime은
활성화하지 않는다. 인증 우회 local mode는 제공하지 않으며 Firestore에는 GPS sample을
개별 document로 쓰지 않는다.

## WSL2에서 검사

host Go가 없어도 고정 Docker image로 검사할 수 있습니다.

```bash
rtk docker run --rm \
  -v "$PWD:/workspace:ro" \
  -w /workspace/services/telemetry-gateway \
  golang:1.26.5-bookworm \
  sh -c 'go test -race ./... && go vet ./...'

rtk docker build \
  -f services/telemetry-gateway/Dockerfile \
  -t mobility-telemetry-gateway:dev .
```

Firestore transaction의 실제 commit/retry와 concurrent same-batch 직렬화는 Firebase Emulator에서 별도 integration test로 검증합니다. host Go가 없는 WSL용 전체 명령은 [WSL Runbook](../../docs/development/WSL_RUNBOOK.md)에 있습니다. 일반 `go test`는 emulator 환경변수가 없으면 해당 integration case만 skip합니다.

Cloud Storage의 `DoesNotExist`, generation-pinned compressed-byte replay와 exact generation+metageneration cleanup delete backend는 pinned official Storage testbench에서 별도 integration test로 검증합니다. Testbench delete는 synthetic object에만 적용하며 versioning·soft-delete inventory 의미와 full executor는 staging 증거가 아닙니다. 일반 `go test`에서는 `STORAGE_EMULATOR_HOST`가 없으면 해당 case만 skip합니다.

Docker build context는 프로젝트 root이며 `.dockerignore` allowlist가 gateway `cmd`·`internal` source, Go module 파일과 synthetic contract JSON fixture만 전달합니다. 패키지 단위 allowlist이므로 새 Go 파일이 host CI에는 보이지만 image에서 조용히 누락되는 구조를 피합니다.

Firestore Emulator가 WSL host의 `8080`을 사용하므로 gateway는 host `8085`로 노출합니다. container 내부와 Cloud Run의 `PORT`는 `8080`을 유지합니다.

```bash
rtk docker run --rm -p 127.0.0.1:8085:8080 mobility-telemetry-gateway:dev
```

host Go로 직접 실행하는 환경에서는 `PORT=8085`를 명시합니다.
