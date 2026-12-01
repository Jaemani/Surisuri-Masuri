/** Process-local authority. It is intentionally never restored from storage. */
let accountUid: string | null = null;
let generation = 0;
let captureSessionId: string | null = null;
const requests = new Set<AbortController>();
export function suspendTelemetryAuthority() {
  generation += 1;
  captureSessionId = null;
  for (const request of requests) request.abort();
  requests.clear();
}
export function setTelemetryAccountAuthority(uid: string | null) {
  suspendTelemetryAuthority();
  accountUid = uid;
}
export function currentTelemetryAccount() { return accountUid; }
export function telemetryAuthorityGeneration() { return generation; }
export function enableExplicitCapture(sessionId: string) { captureSessionId = sessionId; }
export function acceptsExplicitCapture(sessionId: string) { return captureSessionId === sessionId; }
export function registerTelemetryRequest(controller: AbortController) {
  requests.add(controller);
  return () => requests.delete(controller);
}
