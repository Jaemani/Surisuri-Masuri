/** Local persistence is not a server acknowledgement. Never infer delivery from zero pending work. */
export function tripSaveMessage(acceptedSampleCount: number, pendingUploadCount: number) {
  if (acceptedSampleCount === 0) return {
    title: '이동을 마쳤어요',
    hint: '이번 이동에서 저장된 GPS 좌표가 없어요.',
  };
  return {
    title: '이동 기록을 휴대폰에 저장했어요',
    hint: pendingUploadCount > 0
      ? `전체 전송 대기 ${pendingUploadCount}개 · 자동으로 다시 시도해요.`
      : `이번 이동의 GPS 좌표 ${acceptedSampleCount}개를 기록했어요.`,
  };
}
