import { NextRequest, NextResponse } from 'next/server';
import { gatewayFetch } from '@/lib/gateway';
import { ScrapedContent } from '@/types';
import {
  attachTenantCookie,
  getOrCreateTenantId,
  requireTenantId,
} from '@/lib/tenant';

export const maxDuration = 60;

async function parseJsonSafe(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text().catch(() => '');
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function POST(request: NextRequest) {
  let body: { content?: ScrapedContent };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Geçersiz JSON gövdesi', success: false }, { status: 400 });
  }

  try {
    const { tenantId, isNew } = getOrCreateTenantId(request);
    const { content } = body;

    if (!content?.url || !content.chunks?.length) {
      return NextResponse.json({ error: 'Geçerli content gerekli', success: false }, { status: 400 });
    }

    const response = await gatewayFetch('/api/rag-web/upsert', {
      method: 'POST',
      admin: true,
      body: JSON.stringify({ tenantId, content }),
    });

    const data = await parseJsonSafe(response);
    if (!response.ok) {
      const detail = typeof data.detail === 'string' ? data.detail : 'Embedding hatası';
      return NextResponse.json(
        { error: detail, success: false },
        { status: response.status },
      );
    }

    const res = NextResponse.json({
      success: true,
      vectorId: data.vectorId,
      chunksProcessed: data.chunksProcessed,
      message: data.message,
    });
    if (isNew) attachTenantCookie(res, tenantId);
    return res;
  } catch (error) {
    console.error('Embed route hatası:', error);
    return NextResponse.json(
      { error: 'İçerik kaydedilirken sunucu hatası oluştu', success: false },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  let body: { url?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Geçersiz JSON gövdesi', success: false }, { status: 400 });
  }

  try {
    const tenantId = requireTenantId(request);
    if (!tenantId) {
      return NextResponse.json({ error: 'Oturum gerekli', success: false }, { status: 401 });
    }
    const { url } = body;

    if (!url || typeof url !== 'string' || !url.trim()) {
      return NextResponse.json({ error: 'URL gerekli', success: false }, { status: 400 });
    }

    const response = await gatewayFetch('/api/rag-web/delete', {
      method: 'POST',
      admin: true,
      body: JSON.stringify({ tenantId, url: url.trim() }),
    });

    const data = await parseJsonSafe(response);
    if (!response.ok) {
      const detail = typeof data.detail === 'string' ? data.detail : 'Silme hatası';
      return NextResponse.json(
        { error: detail, success: false },
        { status: response.status },
      );
    }

    return NextResponse.json({ success: true, message: data.message });
  } catch (error) {
    console.error('Delete route hatası:', error);
    return NextResponse.json(
      { error: 'Silme işlemi sırasında sunucu hatası oluştu', success: false },
      { status: 500 },
    );
  }
}
