'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  MessageCircle,
  Database,
  PlusCircle,
  Trash2,
  Globe,
  Layers,
  Sparkles,
  Menu,
  X,
} from 'lucide-react';
import ChatContainer from '@/components/chat/ChatContainer';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import UrlInput from '@/components/url-input/UrlInput';
import Card from '@/components/ui/Card';

interface ProcessedWebsite {
  url: string;
  title: string;
  chunksCount: number;
  timestamp: Date;
  vectorId?: string;
}

const DOCUMENTS_STORAGE_KEY = 'rag-web-chat-documents';

interface SidebarBodyProps {
  documents: ProcessedWebsite[];
  sessionChunkTotal: number;
  onDelete: (url: string) => void;
  onClose?: () => void;
}

function SidebarContent({ documents, sessionChunkTotal, onDelete, onClose }: SidebarBodyProps) {
  return (
    <>
      <div className="p-4 border-b border-[#BCC7D2] flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#253341] uppercase tracking-wider">
          <Database className="h-4 w-4 text-[#3E5164] shrink-0" />
          <span>Kaydedilen Siteler ({documents.length})</span>
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs bg-[#F2A488] text-[#253341] px-2 py-0.5 rounded-lg font-bold">
            {sessionChunkTotal} Parça
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Site listesini kapat"
              className="lg:hidden p-1.5 rounded-lg text-[#253341] hover:bg-[#DBE6DD] transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {documents.length === 0 ? (
          <div className="p-6 text-center text-[#3E5164]">
            <Globe className="h-8 w-8 mx-auto mb-2 opacity-60 text-[#3E5164]" />
            <p className="text-sm font-medium text-[#253341]">Henüz web sitesi eklenmedi</p>
            <p className="text-xs mt-1 text-[#3E5164]">
              AI ile sohbet etmeye başlamak için üstteki butonla web sitesi ekleyin.
            </p>
          </div>
        ) : (
          documents.map((doc) => (
            <div
              key={doc.url}
              className="group flex items-start justify-between p-3 bg-[#F5F9F5] rounded-xl border border-[#BCC7D2] hover:bg-[#DBE6DD]/60 hover:border-[#EC7D55] transition-all duration-200 shadow-xs"
            >
              <div className="flex-1 min-w-0 pr-2">
                <h4 className="font-semibold text-[#253341] truncate text-xs" title={doc.title}>
                  {doc.title}
                </h4>
                <p className="text-[11px] text-[#3E5164] truncate mt-0.5" title={doc.url}>
                  {doc.url}
                </p>
                <div className="flex items-center gap-2 mt-1.5 text-[10px] text-[#3E5164]">
                  <span className="bg-[#DBE6DD] text-[#253341] px-1.5 py-0.5 rounded-md font-medium border border-[#BCC7D2]/60">
                    {doc.chunksCount} parça
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDelete(doc.url)}
                className="p-1.5 text-[#3E5164] hover:text-[#AB421C] hover:bg-[#F2A488]/25 rounded-lg transition-colors duration-200 shrink-0"
                aria-label={`${doc.title} sitesini sil`}
                title="Sil"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
}

const HomePage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState<{
    step: 'scraping' | 'embedding' | 'success' | 'error';
    message: string;
    url?: string;
  } | null>(null);
  const [documents, setDocuments] = useState<ProcessedWebsite[]>([]);
  const hasHydratedRef = useRef(false);
  const modalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionChunkTotal = documents.reduce((sum, d) => sum + d.chunksCount, 0);

  useEffect(() => {
    let cancelled = false;
    const initSession = async () => {
      try {
        const res = await fetch('/api/session', { credentials: 'include' });
        const sessionData = res.ok ? await res.json().catch(() => null) : null;
        if (sessionData?.isNew) {
          localStorage.removeItem(DOCUMENTS_STORAGE_KEY);
          if (!cancelled) {
            hasHydratedRef.current = true;
            setDocuments([]);
          }
          return;
        }
      } catch {
        // Fallback to saved localStorage entries
      }

      if (cancelled) return;
      const savedDocuments = localStorage.getItem(DOCUMENTS_STORAGE_KEY);
      if (savedDocuments) {
        try {
          const parsed = JSON.parse(savedDocuments);
          if (Array.isArray(parsed)) {
            setDocuments(
              parsed.map((doc: ProcessedWebsite) => ({
                ...doc,
                timestamp: new Date(doc.timestamp),
              })),
            );
          }
        } catch (error) {
          console.error('localStorage parse error:', error);
        }
      }
      hasHydratedRef.current = true;
    };

    initSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hasHydratedRef.current) return;
    if (documents.length > 0) {
      localStorage.setItem(DOCUMENTS_STORAGE_KEY, JSON.stringify(documents));
    } else {
      localStorage.removeItem(DOCUMENTS_STORAGE_KEY);
    }
  }, [documents]);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen]);

  useEffect(() => () => {
    if (modalTimerRef.current) clearTimeout(modalTimerRef.current);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
  }, []);

  const clearTimers = () => {
    if (modalTimerRef.current) {
      clearTimeout(modalTimerRef.current);
      modalTimerRef.current = null;
    }
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
  };

  const handleUrlSubmit = async (url: string): Promise<boolean> => {
    clearTimers();
    setLoading(true);
    setProcessing({ step: 'scraping', message: 'Web sayfası içeriği taranıyor...', url });
    try {
      const scrapeResponse = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const scrapeData = await scrapeResponse.json().catch(() => ({}));
      if (!scrapeResponse.ok) {
        throw new Error(scrapeData.error || 'Scraping başarısız');
      }

      const scrapedContent = scrapeData.data;
      setProcessing({
        step: 'embedding',
        message: 'İçerik işleniyor ve vektör veritabanına kaydediliyor...',
        url: scrapedContent.url || url,
      });

      const embedResponse = await fetch('/api/embed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: scrapedContent }),
      });
      const embedData = await embedResponse.json().catch(() => ({}));
      if (!embedResponse.ok) {
        throw new Error(embedData.error || 'Embedding başarısız');
      }

      setProcessing({
        step: 'success',
        message: `Başarıyla kaydedildi! ${embedData.chunksProcessed} parça işlendi.`,
        url: scrapedContent.url,
      });

      const newDocument: ProcessedWebsite = {
        url: scrapedContent.url,
        title: scrapedContent.title,
        chunksCount: embedData.chunksProcessed,
        timestamp: new Date(),
        vectorId: embedData.vectorId,
      };
      setDocuments((prev) => [newDocument, ...prev.filter((d) => d.url !== newDocument.url)]);

      modalTimerRef.current = setTimeout(() => {
        setIsModalOpen(false);
        setProcessing(null);
      }, 1100);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata oluştu';
      setProcessing({ step: 'error', message, url });
      statusTimerRef.current = setTimeout(() => setProcessing(null), 5000);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteWebsite = async (url: string) => {
    setDocuments((prev) => prev.filter((doc) => doc.url !== url));
    try {
      await fetch('/api/embed', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
    } catch (error) {
      console.error('Delete error:', error);
    }
  };

  return (
    <div className="flex-1 min-h-0 w-full bg-[#EDF3EE] text-[#253341] flex flex-col overflow-hidden font-sans">
      {/* Navbar */}
      <header className="bg-[#DCE3EA] border-b border-[#BCC7D2] px-3 sm:px-6 py-2.5 sm:py-3.5 shadow-xs shrink-0 z-30">
        <div className="flex items-center justify-between gap-2 max-w-7xl mx-auto w-full">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label={mobileSidebarOpen ? 'Site listesini kapat' : 'Kaydedilen siteleri aç'}
              className="lg:hidden p-2 rounded-xl text-[#253341] hover:bg-[#DBE6DD] transition-colors shrink-0"
            >
              {mobileSidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="bg-[#EC7D55] p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border border-[#AB421C]/30 shadow-xs shrink-0">
              <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6 text-[#253341]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold text-[#253341] tracking-tight flex items-center gap-1.5 sm:gap-2 truncate">
                <span className="sm:hidden">RAG Web</span>
                <span className="hidden sm:inline">RAG Web Sohbet</span>
                <span className="hidden sm:inline-flex text-xs bg-[#F2A488] text-[#253341] px-2 py-0.5 rounded-full font-bold shrink-0">
                  PRO
                </span>
              </h1>
              <p className="hidden sm:block text-xs text-[#3E5164] truncate">
                Web sitelerinin içeriğini vektör veritabanına aktarıp yapay zekaya öğretin
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F5F9F5] border border-[#BCC7D2] text-[11px] font-semibold text-[#253341] whitespace-nowrap">
              <Database className="h-3 w-3 text-[#3E5164]" />
              {documents.length > 0 ? `${sessionChunkTotal} Parça` : '0 Site'}
            </span>
            <Button
              onClick={() => setIsModalOpen(true)}
              variant="primary"
              className="shadow-sm font-bold whitespace-nowrap shrink-0 px-3 sm:px-4 h-9 sm:h-10 text-xs sm:text-sm"
            >
              <PlusCircle className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">Site Ekle</span>
              <span className="hidden sm:inline">Web Sitesi Ekle</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-80 bg-[#DCE3EA]/70 border-r border-[#BCC7D2] flex-col shadow-xs shrink-0">
          <SidebarContent
            documents={documents}
            sessionChunkTotal={sessionChunkTotal}
            onDelete={handleDeleteWebsite}
          />
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {mobileSidebarOpen && (
          <div className="lg:hidden absolute inset-0 z-40 flex">
            <div
              className="fixed inset-0 bg-[#253341]/55 backdrop-blur-xs"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <aside className="relative w-80 max-w-[85vw] h-full bg-[#DCE3EA] border-r border-[#BCC7D2] flex flex-col shadow-2xl z-50 animate-in slide-in-from-left duration-200">
              <SidebarContent
                documents={documents}
                sessionChunkTotal={sessionChunkTotal}
                onDelete={handleDeleteWebsite}
                onClose={() => setMobileSidebarOpen(false)}
              />
            </aside>
          </div>
        )}

        {/* Main Chat Area */}
        <main className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden p-2 sm:p-4 lg:p-6 bg-[#EDF3EE]">
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden max-w-4xl mx-auto w-full bg-[#F5F9F5] rounded-2xl sm:rounded-3xl shadow-sm border border-[#BCC7D2]">
            <ChatContainer canChat={documents.length > 0} />
          </div>
        </main>
      </div>

      {/* Modal Dialog */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          if (!loading) {
            clearTimers();
            setIsModalOpen(false);
          }
        }}
        title="Yeni Web Sitesi Ekle"
      >
        <div className="space-y-6">
          <UrlInput onUrlSubmit={handleUrlSubmit} loading={loading} />

          {processing && <UrlInput.Processing status={processing} />}

          {documents.length > 0 && (
            <Card>
              <Card.Header>
                <Card.Title className="flex items-center gap-2">
                  <Layers className="h-5 w-5 text-[#253341]" />
                  <span>Bu Oturumda Kaydedilen Siteler ({documents.length})</span>
                </Card.Title>
              </Card.Header>
              <Card.Content>
                <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                  {documents.map((doc) => (
                    <div
                      key={doc.url}
                      className="flex items-center justify-between p-3 bg-[#F5F9F5] rounded-xl border border-[#BCC7D2] hover:bg-[#DBE6DD]/40 transition-colors duration-200"
                    >
                      <div className="flex-1 min-w-0 pr-2">
                        <h4 className="font-semibold text-xs text-[#253341] truncate" title={doc.title}>
                          {doc.title}
                        </h4>
                        <p className="text-xs text-[#3E5164] truncate" title={doc.url}>
                          {doc.url}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteWebsite(doc.url)}
                        className="p-1.5 text-[#3E5164] hover:text-[#AB421C] rounded-lg hover:bg-[#F2A488]/25 transition-colors duration-200 shrink-0"
                        aria-label={`${doc.title} sitesini sil`}
                        title="Sil"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </Card.Content>
            </Card>
          )}

          <Card>
            <Card.Header>
              <Card.Title className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#EC7D55]" />
                <span>Veritabanı ve Oturum Bilgisi</span>
              </Card.Title>
            </Card.Header>
            <Card.Content>
              <p className="text-xs text-[#3E5164] leading-relaxed">
                Bu oturumda toplam <strong className="text-[#253341]">{sessionChunkTotal}</strong>{' '}
                parça ({documents.length} site) işlendi. Yapay zeka sorguları doğrudan bu vektör
                veritabanı parçaları üzerinden yanıtlar üretecektir.
              </p>
            </Card.Content>
          </Card>
        </div>
      </Modal>
    </div>
  );
};

export default HomePage;
