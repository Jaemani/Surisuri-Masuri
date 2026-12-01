import { describe, expect, it } from 'vitest';
import { tripSaveMessage } from './tripSaveMessage';

describe('GPS local save versus server delivery', () => {
  it('does not claim coordinates were saved for an empty trip', () => {
    expect(tripSaveMessage(0, 0)).toEqual({ title: '이동을 마쳤어요', hint: '이번 이동에서 저장된 GPS 좌표가 없어요.' });
  });
  it('does not blame connectivity for a pending upload', () => {
    expect(tripSaveMessage(3, 5)).toEqual({ title: '이동 기록을 휴대폰에 저장했어요', hint: '전체 전송 대기 5개 · 자동으로 다시 시도해요.' });
  });
  it('does not infer server delivery from zero pending records', () => {
    expect(tripSaveMessage(3, 0).hint).toBe('이번 이동의 GPS 좌표 3개를 기록했어요.');
  });
});
