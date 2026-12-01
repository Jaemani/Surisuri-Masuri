export function normalizePhoneNumber(value: string): string {
  const compact = value.replace(/[\s()-]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
  if (/^0\d{9,10}$/.test(compact)) return `+82${compact.slice(1)}`;
  throw new Error('휴대폰 번호를 010-1234-5678 또는 +국가번호 형식으로 입력해 주세요.');
}
