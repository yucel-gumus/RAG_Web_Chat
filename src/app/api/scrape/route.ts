import { NextRequest, NextResponse } from 'next/server';
import { scrapeUrl } from '@/lib/scraper';
import { UnsafeUrlError } from '@/lib/ssrf-guard';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  let body: { url?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Geçersiz JSON gövdesi', success: false },
      { status: 400 },
    );
  }

  const { url } = body;
  if (!url || typeof url !== 'string' || !url.trim()) {
    return NextResponse.json(
      { error: 'URL parametresi gerekli ve string olmalıdır', success: false },
      { status: 400 },
    );
  }

  try {
    const scrapedContent = await scrapeUrl(url);

    return NextResponse.json({
      success: true,
      data: scrapedContent,
    });
  } catch (error) {
    console.error('Scraping hatası:', error);

    const message = error instanceof Error ? error.message : 'Bilinmeyen hata oluştu';
    const lower = message.toLowerCase();
    const isClientError =
      error instanceof UnsafeUrlError ||
      lower.includes('kapalı') ||
      lower.includes('özel') ||
      lower.includes('geçersiz') ||
      lower.includes('http/https') ||
      lower.includes('kimlik') ||
      lower.includes('çözümlenemedi') ||
      lower.includes('kısa veya boş') ||
      lower.includes('sınırını aşıyor');

    return NextResponse.json(
      { error: message, success: false },
      { status: isClientError ? 400 : 500 },
    );
  }
}
