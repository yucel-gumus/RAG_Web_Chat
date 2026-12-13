import { NextRequest, NextResponse } from 'next/server';
import { gatewayFetch } from '@/lib/gateway';
import { ChatRequest, ChatResponse } from '@/types';
import { requireTenantId } from '@/lib/tenant';

export const maxDuration = 60;

function sanitizeHistory(raw: unknown): { role: 'user' | 'assistant'; content: string }[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .filter(
      (item): item is { role: 'user' | 'assistant'; content: string } =>
        Boolean(
          item &&
            typeof item === 'object' &&
            ((item as { role?: unknown }).role === 'user' ||
              (item as { role?: unknown }).role === 'assistant') &&
            typeof (item as { content?: unknown }).content === 'string' &&
            (item as { content: string }).content.trim().length > 0,
        ),
    )
    .slice(-10)
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 2000),
    }));
  return cleaned.length > 0 ? cleaned : undefined;
}

export async function POST(request: NextRequest) {
  let body: ChatRequest & { history?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Geçersiz JSON gövdesi' }, { status: 400 });
  }

  try {
    const tenantId = requireTenantId(request);
    if (!tenantId) {
      return NextResponse.json({ error: 'Oturum gerekli. Sayfayı yenileyin.' }, { status: 401 });
    }

    const { message, conversationId } = body;
    const history = sanitizeHistory(body.history);

    if (!message?.trim()) {
      return NextResponse.json({ error: 'Geçerli bir mesaj gerekli' }, { status: 400 });
    }

    const response = await gatewayFetch('/api/rag-web/chat', {
      method: 'POST',
      body: JSON.stringify({
        tenantId,
        message: message.trim(),
        ...(history ? { history } : {}),
      }),
    });

    const text = await response.text().catch(() => '');
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>;
      } catch {
        data = {};
      }
    }

    if (!response.ok) {
      const errMsg =
        (typeof data.detail === 'string' && data.detail) ||
        (typeof data.error === 'string' && data.error) ||
        'Gateway hatası';
      return NextResponse.json({ error: errMsg }, { status: response.status });
    }

    const result: ChatResponse = {
      response: typeof data.response === 'string' ? data.response : '',
      sources: Array.isArray(data.sources) ? (data.sources as string[]) : [],
      conversationId: conversationId || (typeof data.conversationId === 'string' ? data.conversationId : ''),
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('RAG chat route hatası:', error);
    return NextResponse.json(
      {
        error: 'Gateway bağlantı hatası',
        response: 'Üzgünüm, bir hata oluştu. Lütfen tekrar deneyin.',
        sources: [],
        conversationId: '',
      },
      { status: 500 },
    );
  }
}
