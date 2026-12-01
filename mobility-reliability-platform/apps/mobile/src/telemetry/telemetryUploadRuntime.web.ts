import type { TelemetryUploadRunResult } from './telemetryUploader';

export async function requestTelemetryUpload(): Promise<TelemetryUploadRunResult> {
  return { kind: 'no_work' };
}
