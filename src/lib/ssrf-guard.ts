import dns from 'dns/promises';
import { isIP } from 'net';

const BLOCKED_HOST_SUFFIXES = ['.local', '.internal', '.localhost', '.lan'];

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

function hostnameBlocked(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (host === 'localhost' || host === '0.0.0.0') return true;
  if (host === 'metadata' || host === 'metadata.google.internal') return true;
  return BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s));
}

function unwrapIpv4Mapped(ip: string): string {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const dotted = clean.match(/^(?:::ffff:|(?:0+:){0,5}ffff:)(\d+\.\d+\.\d+\.\d+)$/i);
  if (dotted) return dotted[1];

  const hex = clean.match(/^(?:::ffff:|(?:0+:){0,5}ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }

  return clean;
}

function ipBlocked(rawIp: string): boolean {
  const ip = unwrapIpv4Mapped(rawIp);
  if (ip === '::1' || ip === '::' || ip === '127.0.0.1' || ip === '0.0.0.0' || ip === '169.254.169.254') {
    return true;
  }
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }
  if (version === 6) {
    if (ip === '::1' || ip === '::' || /^0+(?::0+)*$/.test(ip)) return true;
    if (/^(?:fc|fd|fe[89ab]|ff)/i.test(ip)) return true;
  }
  return false;
}

export function normalizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new UnsafeUrlError('Geçersiz URL formatı');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UnsafeUrlError('Yalnızca http/https URL kabul edilir');
  }
  if (parsed.username || parsed.password) {
    throw new UnsafeUrlError('Kimlik bilgisi içeren URL kabul edilmez');
  }
  return parsed.toString();
}

export async function assertSafePublicUrl(raw: string): Promise<string> {
  const url = normalizeHttpUrl(raw);
  const parsed = new URL(url);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (hostnameBlocked(host)) {
    throw new UnsafeUrlError('Bu hostname erişime kapalı');
  }

  if (isIP(host)) {
    if (ipBlocked(host)) {
      throw new UnsafeUrlError('Özel veya yerel IP adreslerine istek yapılamaz');
    }
    return url;
  }

  let records: { address: string }[];
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError('Hostname çözümlenemedi');
  }

  if (!records.length) {
    throw new UnsafeUrlError('Hostname çözümlenemedi');
  }
  for (const rec of records) {
    if (ipBlocked(rec.address)) {
      throw new UnsafeUrlError('URL özel ağ adresine çözümleniyor');
    }
  }
  return url;
}
