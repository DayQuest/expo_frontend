import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { QuestRecorder } from '@/components/video/quest-recorder';
import type { RecordedVideo } from '@/components/video/recorder-shared';
import { firstParam } from '@/lib/route-params';

type RecordParams = {
  questUuid?: string;
  questTitle?: string;
  questDescription?: string;
  groupId?: string;
};

/** Full-screen in-app recorder; a finished take goes straight to the cut editor. */
export default function RecordScreen() {
  const raw = useLocalSearchParams<RecordParams>();
  const questUuid = firstParam(raw.questUuid);
  const questTitle = firstParam(raw.questTitle);
  const questDescription = firstParam(raw.questDescription);
  const groupId = firstParam(raw.groupId);

  const onRecorded = (video: RecordedVideo) => {
    // Replace so "back" from the editor returns to the capture choices, not a live camera.
    router.replace({
      pathname: '/edit',
      params: {
        source: 'record',
        uri: video.uri,
        fileName: video.fileName,
        fileSize: video.fileSize != null ? String(video.fileSize) : '',
        durationSec: video.durationSec ? video.durationSec.toFixed(2) : '',
        questUuid,
        questTitle,
        questDescription,
        groupId,
      },
    });
  };

  return (
    <>
      <StatusBar style="light" />
      <QuestRecorder
        questTitle={questTitle}
        onClose={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        onRecorded={onRecorded}
      />
    </>
  );
}
