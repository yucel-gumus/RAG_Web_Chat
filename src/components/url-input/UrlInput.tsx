import React, { useState } from 'react';
import { Link, Plus, CheckCircle, XCircle } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';

interface UrlInputProps {
  onUrlSubmit: (url: string) => Promise<boolean> | void;
  loading?: boolean;
}

const UrlInput: React.FC<UrlInputProps> = ({ onUrlSubmit, loading = false }) => {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!url.trim()) {
      setError('URL alanı boş bırakılamaz.');
      return;
    }

    try {
      new URL(url.trim());
    } catch {
      setError('Geçerli bir URL girin (http:// veya https:// ile başlamalı)');
      return;
    }

    setError('');
    const ok = await onUrlSubmit(url.trim());
    if (ok) setUrl('');
  };

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUrl(e.target.value);
    if (error) {
      setError('');
    }
  };

  return (
    <Card className="bg-[#DCE3EA]/70 border-[#BCC7D2]">
      <Card.Header>
        <Card.Title className="flex items-center gap-2 text-[#253341]">
          <div className="p-1.5 bg-[#EC7D55] rounded-lg border border-[#AB421C]/30">
            <Link className="h-4 w-4 text-[#253341]" />
          </div>
          Web Sayfası URL Ekle
        </Card.Title>
      </Card.Header>

      <Card.Content>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            type="url"
            placeholder="https://example.com/article"
            value={url}
            onChange={handleUrlChange}
            error={error}
            helperText="Web sayfasının içeriği taranacak, bölünecek ve vektör veritabanına işlenecektir."
            disabled={loading}
          />

          <Button
            type="submit"
            loading={loading}
            disabled={!url.trim() || loading}
            className="w-full shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2" />
            {loading ? 'İçerik Çekiliyor...' : 'İçeriği Çek ve Veritabanına Kaydet'}
          </Button>
        </form>
      </Card.Content>
    </Card>
  );
};

interface ProcessingStatus {
  step: 'scraping' | 'embedding' | 'success' | 'error';
  message: string;
  url?: string;
}

interface UrlProcessingProps {
  status: ProcessingStatus;
}

const UrlProcessing: React.FC<UrlProcessingProps> = ({ status }) => {
  const getStepIcon = () => {
    switch (status.step) {
      case 'success':
        return <CheckCircle className="h-5 w-5 text-[#253341]" />;
      case 'error':
        return <XCircle className="h-5 w-5 text-[#AB421C]" />;
      default:
        return (
          <div className="animate-spin h-5 w-5 border-2 border-[#EC7D55] border-t-transparent rounded-full" />
        );
    }
  };

  const getStepColor = () => {
    switch (status.step) {
      case 'success':
        return 'text-[#253341] bg-[#DBE6DD] border-[#BCC7D2]';
      case 'error':
        return 'text-[#AB421C] bg-[#F2A488]/25 border-[#AB421C]';
      default:
        return 'text-[#253341] bg-[#DCE3EA] border-[#BCC7D2]';
    }
  };

  return (
    <div className={`flex items-center gap-3 p-4 rounded-xl border transition-all duration-200 ${getStepColor()}`}>
      {getStepIcon()}
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">
          {status.message}
        </p>
        {status.url && (
          <p className="text-xs opacity-80 truncate mt-0.5">
            {status.url}
          </p>
        )}
      </div>
    </div>
  );
};

export { UrlProcessing };

export default Object.assign(UrlInput, {
  Processing: UrlProcessing,
});