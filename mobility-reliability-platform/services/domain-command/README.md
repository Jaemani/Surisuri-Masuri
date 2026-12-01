# Domain Command service

Firebase-first command boundary for repair operations. Clients never write repair, event, or subsidy documents directly.

Exports ten Firebase Functions v2 HTTP endpoints: eight command endpoints and two purpose-limited read projections. The scheduled account-deletion worker is a separate, non-public export and must remain disabled until erasure inventory and retention gates pass.

- `createRepairRequest` — creates a `requested` work order.
- `transitionRepairRequest` — performs an optimistic-concurrency transition using `expectedRevision`.
- `appendSubsidyTransaction` — appends an immutable reservation/execution/release/allocation ledger entry.
- `registerAppInstallation` — binds an installation to the authenticated beneficiary and App Check app.
- `startTelemetryTrip` — creates a bounded server trip after exact assignment and consent validation.
- `endTelemetryTrip` — ends only the authenticated beneficiary's matching recording trip.
- `managePreciseLocationConsent` — changes the beneficiary's own precise-location consent after explicit user action.
- `manageAccountDeletion` — manages the authenticated account's deletion request, status and cancellation; request activation remains gated.
- `getMobileProductSnapshot` — returns a role-limited beneficiary or assigned-repairer product DTO.
- `getConsoleOperationsSnapshot` — returns a bounded welfare-center operations DTO.

Every request requires:

- `Authorization: Bearer <Firebase ID token>`
- `X-Firebase-AppCheck: <App Check token>`

Mutating commands additionally require `Idempotency-Key: <stable command key>`; GET projections do not.

The request may carry a tenant candidate as `tenantId`, but the service derives the effective tenant and role from the server-side membership document. It rejects inactive tenants, memberships outside `valid_from`/`valid_to`, mismatched Firebase UIDs, unknown roles, and disallowed App Check app IDs. The candidate is never trusted as authorization.

Firestore storage follows the accepted product model:

- `tenants/{tenantId}/repairWorkOrders/{workOrderId}` with append-only `statusHistory`
- `tenants/{tenantId}/subsidyAccounts/{accountId}` with immutable `transactions`
- `tenants/{tenantId}/domainEvents/{eventId}`
- server-only `commandIdempotency` receipts

Wire commands are camelCase; Firestore documents are encoded explicitly as snake_case. Beneficiary requests require an active device assignment, guardian requests require an active person relationship, repairers may transition only their assigned work, and subsidy transactions must match one person, policy, account, and publicly funded work order.

`InMemoryCommandStore` and the pure `DomainCommandKernel` provide deterministic unit tests. `pnpm test:emulator` verifies the real Firestore adapter, including canonical paths, replay/conflict, optimistic concurrency, assignment enforcement, and the person-scoped subsidy ledger.

Subsidy `execution` is accepted only after a work order reaches `center_verified` or `completed`; repairer submission alone is not authorization. The operator repair projection exposes a validated, purpose-limited subsidy command context only when tenant, beneficiary, account, and policy linkage resolve without ambiguity. Its `executed` state is derived from an immutable execution transaction, not from the repair status. Ledger rows preserve their unique transaction ID and typed transaction kind.

## Firebase Functions 배포 준비

배포 의존성의 원본은 `firebase-runtime/package.json`과 npm 잠금 파일이다. `build:firebase`가 이를 bundle과 함께 `deploy/`로 복사한다. Functions Framework는 gcloud 배포에서도 실행 의존성으로 명시한다. `.gcloudignore`의 `!.`은 실제 ZIP 생성기가 루트 디렉터리를 건너뛰지 않도록 필요하다. 파일 목록 미리보기만으로 빈 업로드를 검출할 수 없으므로 SDK를 갱신하거나 ignore 규칙을 바꾸면 `scripts/verify-firebase-archive.py deploy`를 gcloud Python 및 SDK `lib`/`lib/third_party` PYTHONPATH로 실행한다. 이 검사는 실제 SDK 압축 코드를 사용하며 로그인·업로드 없이 허용 파일 3개와 진입점을 검증한다.

새 HTTP 서비스의 공개 invoker는 Firebase ID token·App Check 검증 핸들러까지의 전송만 허용한다. 데이터 권한은 핸들러가 UID·기관 membership·역할로 별도 검증한다. 예약 worker에는 공개 invoker를 설정하지 않는다.

`pnpm build:firebase`는 workspace의 `domain-workflows`를 단일 CommonJS bundle로 묶는다.
루트 `firebase.json`의 predeploy도 같은 명령을 실행한다. 배포 source는 npm
`package-lock.json`만 사용하며 pnpm workspace 파일은 업로드에서 제외한다. 이 구조는
Cloud Build에 `workspace:*` dependency를 보내지 않는다.

```sh
pnpm --filter @mobility-reliability/domain-command build:firebase
pnpm exec firebase emulators:exec --config firebase.json --project demo-domain-command --only functions "true"
pnpm exec firebase deploy --config firebase.json --project soo-ri --only functions:domain-command
```

마지막 명령은 `soo-ri`의 Functions·Cloud Build·Artifact Registry·Cloud Run 배포 권한과
`soo-ri@appspot.gserviceaccount.com`에 대한 `iam.serviceAccounts.actAs`가 있는 Firebase CLI
계정만 실행한다. 2026-09-05 기준 기존 5개 endpoint는 Node 22 Gen2로 `ACTIVE`다. 위치 명령
3개는 코드 검증을 마쳤지만 현재 배포 계정의 ActAs 부족으로 아직 배포되지 않았다.
App Check rollout, 기관 정책 설정, cross-organization repair-station grant, 실제 iPhone E2E와
field pilot evidence는 계속 release gate다.
