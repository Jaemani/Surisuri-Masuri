export async function eraseWithdrawalLocalData(): Promise<void> {
  await (await import('../telemetry/database')).eraseLocalTelemetryForWithdrawal();
}
