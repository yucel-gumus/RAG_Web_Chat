import React, { useEffect, useRef, useState } from 'react';
import { User, Bot, Copy, Check, ExternalLink } from 'lucide-react';
import { ChatMessage as ChatMessageType } from '@/types';
import { MarkdownContent } from './MarkdownContent';

interface ChatMessageProps {
  message: ChatMessageType;
}

function parseSafeSource(source: string): { title: string; url: string | null } {
  const trimmed = source.trim();
  const match = trimmed.match(/^(.*?)\s*\((https?:\/\/[^)\s]+)\)\s*$/);
  if (match) {
    return {
      title: match[1].trim() || match[2],
      url: match[2],
    };
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return { title: trimmed, url: trimmed };
  }
  return { title: trimmed, url: null };
}

const ChatMessage: React.FC<ChatMessageProps> = ({ message }) => {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard unavailability
    }
  };

  const formatTime = (date: Date) =>
    new Intl.DateTimeFormat('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);

  return (
    <div className={`flex gap-2.5 sm:gap-3.5 ${isUser ? 'flex-row-reverse' : 'flex-row'} items-start`}>
      {/* Avatar */}
      <div
        className={`
        flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-2xl flex items-center justify-center shadow-xs border transition-colors duration-200
        ${isUser
          ? 'bg-[#F2A488] text-[#253341] border-[#EC7D55]/60'
          : 'bg-[#DCE3EA] text-[#253341] border-[#BCC7D2]'
        }
      `}
      >
        {isUser ? <User className="h-4 w-4 stroke-[2.5]" /> : <Bot className="h-4 w-4 stroke-[2.5]" />}
      </div>

      {/* Message Body */}
      <div className={`flex-1 min-w-0 max-w-[85%] ${isUser ? 'text-right' : 'text-left'}`}>
        <div
          className={`
          inline-block max-w-full p-3.5 sm:p-4 rounded-2xl shadow-xs border transition-all duration-200 text-sm leading-relaxed break-words text-left
          ${isUser
            ? 'bg-[#F2A488]/45 text-[#253341] border-[#EC7D55]/60 font-medium rounded-tr-xs'
            : 'bg-[#DCE3EA] text-[#253341] border-[#BCC7D2] rounded-tl-xs'
          }
        `}
        >
          {isUser ? (
            <div className="whitespace-pre-wrap">{message.content}</div>
          ) : (
            <MarkdownContent content={message.content} />
          )}

          {/* Sources */}
          {!isUser && message.sources && message.sources.length > 0 && (
            <div className="mt-3.5 pt-3 border-t border-[#BCC7D2] text-left">
              <p className="text-xs font-semibold text-[#3E5164] uppercase tracking-wider mb-2">Kaynaklar:</p>
              <div className="flex flex-wrap gap-1.5">
                {message.sources.map((source, index) => {
                  const { title, url } = parseSafeSource(source);
                  if (!url) {
                    return (
                      <span
                        key={index}
                        className="inline-flex items-center gap-1.5 text-xs text-[#253341] bg-[#F5F9F5] px-2.5 py-1 rounded-lg border border-[#BCC7D2] max-w-full"
                      >
                        <span className="truncate">{title}</span>
                      </span>
                    );
                  }
                  return (
                    <a
                      key={index}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-[#253341] bg-[#F5F9F5] px-2.5 py-1 rounded-lg border border-[#BCC7D2] hover:bg-[#DBE6DD] hover:border-[#EC7D55] transition-colors duration-200 max-w-full"
                    >
                      <ExternalLink className="h-3 w-3 text-[#3E5164] shrink-0" />
                      <span className="truncate max-w-[220px] sm:max-w-xs">{title}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Message Footer */}
        <div
          className={`
          flex items-center gap-2 mt-1.5 text-xs text-[#3E5164] px-1
          ${isUser ? 'justify-end' : 'justify-start'}
        `}
        >
          <span>{formatTime(message.timestamp)}</span>
          <button
            type="button"
            onClick={handleCopyMessage}
            className="p-1 rounded-md hover:bg-[#DBE6DD] hover:text-[#253341] transition-colors duration-200 inline-flex items-center gap-1"
            aria-label="Mesajı kopyala"
            title="Mesajı kopyala"
          >
            {copied ? <Check className="h-3 w-3 text-[#AB421C]" /> : <Copy className="h-3 w-3" />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatMessage;
