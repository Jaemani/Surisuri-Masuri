import { beforeEach, describe, expect, it } from 'vitest';
import { acceptsExplicitCapture, currentTelemetryAccount, enableExplicitCapture, registerTelemetryRequest, setTelemetryAccountAuthority, suspendTelemetryAuthority, telemetryAuthorityGeneration } from './privacyRuntime';
beforeEach(() => setTelemetryAccountAuthority(null));
describe('GPS process authority is default-off', () => {
  it('login and restored account never enable a saved recording', () => {
    setTelemetryAccountAuthority('uid-a'); expect(currentTelemetryAccount()).toBe('uid-a');
    expect(acceptsExplicitCapture('saved-session')).toBe(false);
    enableExplicitCapture('saved-session'); expect(acceptsExplicitCapture('saved-session')).toBe(true);
    setTelemetryAccountAuthority('uid-a'); expect(acceptsExplicitCapture('saved-session')).toBe(false);
  });
  it('stop/revoke invalidates queued capture and aborts in-flight uploads synchronously', () => {
    setTelemetryAccountAuthority('uid-a'); enableExplicitCapture('session');
    const epoch = telemetryAuthorityGeneration(); const request = new AbortController(); registerTelemetryRequest(request);
    suspendTelemetryAuthority(); expect(request.signal.aborted).toBe(true);
    expect(acceptsExplicitCapture('session')).toBe(false); expect(telemetryAuthorityGeneration()).toBeGreaterThan(epoch);
  });
  it('an account switch revokes previous session authority and requests', () => {
    setTelemetryAccountAuthority('uid-a'); enableExplicitCapture('session-a');
    const request = new AbortController(); registerTelemetryRequest(request);
    setTelemetryAccountAuthority('uid-b'); expect(request.signal.aborted).toBe(true);
    expect(currentTelemetryAccount()).toBe('uid-b'); expect(acceptsExplicitCapture('session-a')).toBe(false);
  });
});
