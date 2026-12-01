// Public booth hosting is retired. Local demo repositories remain test fixtures.
// Importing this module fails before any QR/build/browser/network operation.
const error = new Error('BOOTH_RETIRED: 공개 부스 사이트와 QR 발급·배포·촬영 명령은 종료되었습니다. 보관된 화면·영상은 과거 자료이며 재배포하지 마세요. 고객지원/개인정보 사이트는 별도 운영됩니다.');
error.code = 'BOOTH_RETIRED';
throw error;
