import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import {
  appendLocationSample,
  clearBackgroundTaskFailure,
  getActiveTripSession,
  hasBackgroundTaskFailure,
  recordBackgroundTaskFailure,
  recordRejectedSample,
} from './database';
import { processBackgroundLocationBatch } from './backgroundLocationProcessor';
import { BACKGROUND_LOCATION_TASK_NAME, stopBackgroundLocation } from './backgroundLocationRuntime';
import { createBackgroundLocationTaskHandler } from './backgroundLocationTaskHandler';
import { acceptsExplicitCapture } from './privacyRuntime';

type BackgroundLocationTaskData = {
  locations?: Location.LocationObject[];
};

const handleBackgroundLocation = createBackgroundLocationTaskHandler({
  processBatch: (locations) =>
    processBackgroundLocationBatch(locations, {
      getActiveTripSession: async () => {
        const session = await getActiveTripSession();
        if (session && acceptsExplicitCapture(session.sessionId)) return session;
        await stopBackgroundLocation();
        return null;
      },
      appendLocationSample: async (sessionId, sample) => {
        if (!acceptsExplicitCapture(sessionId)) throw new Error('CAPTURE_SUSPENDED');
        return appendLocationSample(sessionId, sample);
      },
      recordRejectedSample: async (sessionId, reason) => {
        if (!acceptsExplicitCapture(sessionId)) throw new Error('CAPTURE_SUSPENDED');
        return recordRejectedSample(sessionId, reason);
      },
      now: Date.now,
    }),
  recordFailure: recordBackgroundTaskFailure,
  hasFailure: hasBackgroundTaskFailure,
  clearFailure: clearBackgroundTaskFailure,
});

if (!TaskManager.isTaskDefined(BACKGROUND_LOCATION_TASK_NAME)) {
  TaskManager.defineTask<BackgroundLocationTaskData>(
    BACKGROUND_LOCATION_TASK_NAME,
    handleBackgroundLocation,
  );
}
