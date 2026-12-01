/** Public policy pages must not be local, credential-bearing, or demo routes. */
export function publicServiceUrl(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (!url.hostname.includes('.') || /localhost|\.local$|\.test$|\.invalid$|example\.(com|org|net)$/.test(url.hostname)) return null;
    if (/^[\d.]+$/.test(url.hostname) || url.hostname.includes(':') || /surisuri-booth/.test(url.hostname)) return null;
    return url.href;
  } catch { return null; }
}

export function serviceLinks() {
  return {
    support: publicServiceUrl(process.env.EXPO_PUBLIC_SUPPORT_URL?.trim() || 'https://surisuri-support.web.app/'),
    privacy: publicServiceUrl(process.env.EXPO_PUBLIC_PRIVACY_URL?.trim() || 'https://surisuri-support.web.app/privacy.html'),
  };
}
