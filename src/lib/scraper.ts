import * as cheerio from 'cheerio';
import { ScrapedContent } from '@/types';
import { assertSafePublicUrl, UnsafeUrlError } from '@/lib/ssrf-guard';

const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2MB
const FETCH_TIMEOUT_MS = 15000;
const BLOCKED_SITES = ['medium.com', 'linkedin.com', 'facebook.com', 'twitter.com'];

export const isValidUrl = (url: string): boolean => {
  try {
    const urlObj = new URL(url);
    return urlObj.protocol === 'http:' || urlObj.protocol === 'https:';
  } catch {
    return false;
  }
};

const cleanText = (text: string): string =>
  text
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const chunkText = (text: string, chunkSize = 2000, overlap = 400): string[] => {
  const chunks: string[] = [];
  let startIndex = 0;

  while (startIndex < text.length) {
    let endIndex = Math.min(startIndex + chunkSize, text.length);

    if (endIndex < text.length) {
      const lastSpaceIndex = text.lastIndexOf(' ', endIndex);
      if (lastSpaceIndex > startIndex) {
        endIndex = lastSpaceIndex;
      }
    }

    const chunk = text.slice(startIndex, endIndex).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    if (endIndex >= text.length) break;

    const nextStart = endIndex - overlap;
    startIndex = Math.max(startIndex + 1, nextStart);
  }

  return chunks;
};

async function fetchPublicHtml(initialUrl: string): Promise<{ finalUrl: string; html: string }> {
  let currentUrl = await assertSafePublicUrl(initialUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response: Response;
    try {
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
          'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new Error('Sayfa yükleme süresi aşıldı');
      }
      throw new Error('Web sayfasına bağlanılamadı');
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error(`Geçersiz yönlendirme yanıtı (${response.status})`);
      }
      if (hop === MAX_REDIRECTS) {
        throw new UnsafeUrlError('Çok fazla yönlendirme (maksimum 3)');
      }
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = await assertSafePublicUrl(nextRaw);
      continue;
    }

    if (response.status === 404) {
      throw new Error('Sayfa bulunamadı (404)');
    }
    if (response.status === 403) {
      const isKnownBlocked = BLOCKED_SITES.some((site) => currentUrl.includes(site));
      throw new Error(
        isKnownBlocked
          ? 'Bu site bot koruması nedeniyle erişimi engelliyor. Lütfen farklı bir kaynak deneyin.'
          : 'Sayfaya erişim engellendi (403). Site bot koruması kullanıyor olabilir.',
      );
    }
    if (!response.ok) {
      throw new Error(`HTTP Hatası: ${response.status}`);
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml') &&
      !contentType.includes('text/plain')
    ) {
      throw new UnsafeUrlError('Yalnızca HTML veya metin web sayfaları taranabilir');
    }

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_HTML_BYTES) {
      throw new UnsafeUrlError('Sayfa boyutu 2MB sınırını aşıyor');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf-8') > MAX_HTML_BYTES) {
        throw new UnsafeUrlError('Sayfa boyutu 2MB sınırını aşıyor');
      }
      return { finalUrl: currentUrl, html: text };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_HTML_BYTES) {
          await reader.cancel().catch(() => undefined);
          throw new UnsafeUrlError('Sayfa boyutu 2MB sınırını aşıyor');
        }
        chunks.push(value);
      }
    }

    const merged = Buffer.concat(chunks);
    return { finalUrl: currentUrl, html: merged.toString('utf-8') };
  }

  throw new UnsafeUrlError('Çok fazla yönlendirme');
}

export const scrapeUrl = async (url: string): Promise<ScrapedContent> => {
  const { finalUrl, html } = await fetchPublicHtml(url);
  const $ = cheerio.load(html);

  $('script, style, noscript, iframe, svg, nav, footer').remove();

  const rawTitle = $('title').first().text() || $('h1').first().text() || 'Başlık bulunamadı';
  const title = cleanText(rawTitle).replace(/\n+/g, ' ').slice(0, 450) || 'Başlık bulunamadı';

  const mainRoot = $('main, article').first();
  const root = mainRoot.length && mainRoot.text().trim().length >= 200 ? mainRoot : $('body');

  const contentParts: string[] = [];
  const seenTexts = new Set<string>();

  root.find('h1, h2, h3, h4, h5, h6, p, li, dd, pre, blockquote, td, th').each((_, el) => {
    const tag = 'name' in el && typeof el.name === 'string' ? el.name.toLowerCase() : '';
    const text = cleanText($(el).text());
    if (!text) return;

    if (tag.startsWith('h')) {
      if (!seenTexts.has(text)) {
        seenTexts.add(text);
        contentParts.push(`## ${text}`);
      }
      return;
    }

    const minLen = tag === 'pre' || tag === 'blockquote' ? 15 : 20;
    if (text.length >= minLen && !seenTexts.has(text)) {
      seenTexts.add(text);
      contentParts.push(tag === 'li' ? `- ${text}` : text);
    }
  });

  let content = contentParts.join('\n\n');
  if (content.length < 200) {
    content = $('body').text();
  }

  const cleanedContent = cleanText(content).replace(/\n+/g, '\n');
  if (cleanedContent.length < 100) {
    throw new Error('Sayfa içeriği çok kısa veya boş');
  }

  return {
    url: finalUrl,
    title,
    content: cleanedContent,
    chunks: chunkText(cleanedContent),
    timestamp: new Date(),
  };
};
