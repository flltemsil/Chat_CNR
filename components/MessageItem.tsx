import React, { useState, useEffect, useRef } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Message, ThemeColor, AppearanceMode, Language } from '../types';
import { Search, User, Cpu, Volume2, Download, ExternalLink, Brain, ThumbsUp, ThumbsDown, RefreshCcw, Layers, Copy, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { translations } from '../translations';

interface MessageItemProps {
  message: Message;
  themeColor: ThemeColor;
  appearance: AppearanceMode;
  isStreaming?: boolean;
  onSpeak?: (text: string) => void;
  language?: Language;
  onFeedback?: (messageId: string, feedback: 'useful' | 'wrong' | 'improve') => void;
  onOpenPresentation?: (topic?: string) => void;
}

const MessageItem: React.FC<MessageItemProps> = React.memo(({ message, themeColor, appearance, isStreaming, onSpeak, language = 'tr', onFeedback, onOpenPresentation }) => {
  const t = translations[language] || translations.tr;
  const isUser = message.role === 'user';
  const isDark = appearance === 'dark';
  const [displayText, setDisplayText] = useState('');
  const [copied, setCopied] = useState(false);
  const [brokenImageUrls, setBrokenImageUrls] = useState<Record<string, boolean>>({});
  const lastFullTextRef = useRef('');

  const handleImageError = (url: string) => {
    setBrokenImageUrls((prev) => ({ ...prev, [url]: true }));
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message.text || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  useEffect(() => {
    if (isUser || !isStreaming) {
      setDisplayText(message.text || '');
      return;
    }

    if (message.text && message.text.length > lastFullTextRef.current.length) {
      const newChars = message.text.slice(lastFullTextRef.current.length);
      let index = 0;

      const interval = setInterval(() => {
        if (index < newChars.length) {
          setDisplayText(prev => prev + (newChars[index] || ''));
          index++;
        } else {
          clearInterval(interval);
          lastFullTextRef.current = message.text;
        }
      }, 12);

      return () => clearInterval(interval);
    }
  }, [message.text, isUser, isStreaming]);

  const themeClasses = (() => {
    const base = {
      blue: { bg: 'bg-blue-600', text: 'text-blue-500' },
      indigo: { bg: 'bg-indigo-600', text: 'text-indigo-500' },
      rose: { bg: 'bg-rose-600', text: 'text-rose-500' },
      emerald: { bg: 'bg-emerald-600', text: 'text-emerald-500' },
      amber: { bg: 'bg-amber-600', text: 'text-amber-500' },
      violet: { bg: 'bg-violet-600', text: 'text-violet-500' },
    };
    return (base[themeColor] || base.blue);
  })();

  const inlineGallery = (() => {
    if (Array.isArray(message.images) && message.images.length > 0) {
      return message.images.filter((img) => img?.url && !brokenImageUrls[img.url]);
    }
    if (message.imageUrl && !brokenImageUrls[message.imageUrl]) {
      return [{ url: message.imageUrl, title: 'CNR Görseli', sourceUrl: undefined }];
    }
    return [];
  })();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
      className={`flex w-full mb-3.5 sm:mb-6 ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div className={`flex max-w-[96%] sm:max-w-[88%] md:max-w-[85%] ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
        {/* Avatar */}
        {isUser ? (
          <div className={`hidden sm:flex flex-shrink-0 h-9 w-9 rounded-xl items-center justify-center border ${themeClasses.bg} border-white/15 ml-3 shadow-xs`}>
            <User size={17} className="text-white" />
          </div>
        ) : (
          <div className={`flex-shrink-0 h-7 w-7 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl flex items-center justify-center border mr-2 sm:mr-3 mt-0.5 backdrop-blur-md ${
            isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-white/80 border-slate-200/80'
          }`}>
            <Cpu size={15} className={`sm:hidden ${themeClasses.text}`} />
            <Cpu size={17} className={`hidden sm:inline ${themeClasses.text}`} />
          </div>
        )}

        {/* Content */}
        <div className={`flex flex-col max-w-full min-w-0 ${isUser ? 'items-end' : 'items-start'}`}>
          <div className={`px-4 py-3 sm:px-5 sm:py-4 rounded-2xl text-[14px] sm:text-[15px] leading-relaxed transition-colors duration-200 group relative max-w-full overflow-x-auto custom-scrollbar backdrop-blur-xl ${
            isUser
              ? `${themeClasses.bg} text-white rounded-tr-sm border border-white/15 shadow-sm`
              : `${isDark ? 'bg-[#121622]/75 text-zinc-100 border-white/[0.08]' : 'bg-white/80 text-slate-900 border-slate-200/80 shadow-xs'} border rounded-tl-sm`
          }`}>
            {!isUser && (message.isDeep || message.grounded === true) && (
              <div className={`flex flex-wrap items-center gap-2 mb-2.5 text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                {message.isDeep && (
                  <span className="inline-flex items-center gap-1 text-indigo-400">
                    <Brain size={12} />
                    <span>{t.deepMode}</span>
                  </span>
                )}
                {message.isDeep && message.grounded === true && (
                  <span aria-hidden="true">·</span>
                )}
                {message.grounded === true && (
                  <span className="inline-flex items-center gap-1 text-emerald-500">
                    <Search size={12} />
                    <span>CNR Web</span>
                  </span>
                )}
              </div>
            )}

            <div className={`markdown-body prose ${isDark ? 'prose-invert' : ''} max-w-none font-normal tracking-tight selection:bg-blue-500/30 break-words`}>
              <Markdown remarkPlugins={[remarkGfm]}>
                {displayText}
              </Markdown>
              {isStreaming && (
                <motion.span
                  animate={{ opacity: [0, 1, 0], scale: [1, 1.15, 1] }}
                  transition={{ duration: 1, repeat: Infinity, ease: "easeInOut" }}
                  className={`inline-block w-1.5 h-4 ml-1.5 align-middle rounded-full ${isUser ? 'bg-white/80' : 'bg-blue-500'}`}
                />
              )}
            </div>

            {inlineGallery.length > 0 && (
              <div className={`mt-4 grid gap-3 ${inlineGallery.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                {inlineGallery.map((img, idx) => (
                  <motion.div
                    key={img.url + idx}
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`relative group/img overflow-hidden rounded-xl border ${
                      isDark ? 'bg-black/30 border-white/[0.08]' : 'bg-slate-100/80 border-slate-200/80'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.title || 'CNR Görseli'}
                      loading="lazy"
                      onError={() => handleImageError(img.url)}
                      className={`w-full ${inlineGallery.length > 1 ? 'h-48 sm:h-52' : 'max-w-lg max-h-[420px]'} object-cover hover:scale-[1.02] transition-transform duration-500 ease-out`}
                      referrerPolicy="no-referrer"
                    />
                    <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] border-t border-white/[0.08] bg-black/55 text-zinc-200 backdrop-blur-md">
                      <span className="truncate font-medium opacity-90">{img.title || 'CNR Görseli'}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {img.sourceUrl && (
                          <a
                            href={img.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-blue-400 transition-colors flex items-center gap-1"
                            title={language === 'tr' ? 'Kaynağa git' : 'View source'}
                          >
                            <ExternalLink size={12} />
                          </a>
                        )}
                        <a
                          href={img.url}
                          download={`cnr_${message.id}_${idx + 1}.jpg`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-white transition-colors flex items-center gap-1"
                          title={t.downloadHighQuality}
                        >
                          <Download size={12} />
                        </a>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}

            {!isUser && message.sources && message.sources.length > 0 && (
              <div className={`mt-5 pt-4 border-t ${isDark ? 'border-white/[0.08]' : 'border-slate-200/80'}`}>
                <div className={`flex items-center gap-2 mb-3 text-[11px] font-semibold ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                  <span>{t.sourceResources}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {message.sources.map((source, idx) => (
                    source.web && (
                      <a
                        key={idx}
                        href={source.web.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`group flex items-center gap-2 text-[11.5px] font-medium border px-3 py-1.5 rounded-xl transition-colors max-w-[260px] ${
                          isDark
                            ? 'bg-white/[0.04] hover:bg-blue-500/10 border-white/[0.08] text-blue-400 hover:border-blue-500/30'
                            : 'bg-slate-50/90 hover:bg-slate-100 border-slate-200/80 text-blue-600'
                        }`}
                      >
                        <span className="truncate">{source.web?.title || t.sourceResources}</span>
                        <ExternalLink size={11} className="opacity-50 group-hover:opacity-100 transition-opacity shrink-0" />
                      </a>
                    )
                  ))}
                </div>
              </div>
            )}

            {!isUser && onOpenPresentation && /slayt|sunum|powerpoint|presentation|deck|\.pptx/i.test(message.text) && (
              <div className={`mt-4 pt-3 border-t ${isDark ? 'border-white/[0.08]' : 'border-slate-200/80'}`}>
                <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isDark ? 'bg-amber-500/10 border-amber-500/20 text-amber-300' : 'bg-amber-50/80 border-amber-200 text-amber-950'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                      <Layers size={16} />
                    </div>
                    <div>
                      <p className="text-xs font-semibold">{language === 'tr' ? 'Sunum Olarak Aç' : 'Open as Presentation'}</p>
                      <p className="text-[11px] opacity-80">{language === 'tr' ? 'Düzenleyin ve .pptx olarak indirin' : 'Edit slides and download .pptx'}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      const firstLine = message.text.split('\n')[0].replace(/[#*`_]/g, '').trim();
                      onOpenPresentation(firstLine || 'Yeni Sunum');
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-black transition-colors shrink-0 self-end sm:self-auto"
                  >
                    {language === 'tr' ? 'Slaytları Görüntüle' : 'View Slides'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Footer Info */}
          <div className="flex items-center gap-2 sm:gap-3 mt-1.5 px-1 text-zinc-500">
            <span className="text-[11px] font-medium tabular-nums opacity-70">
              {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            {!isUser && (
              <button
                onClick={handleCopyMessage}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-colors text-[11px] font-medium ${
                  copied
                    ? 'text-emerald-500 bg-emerald-500/10'
                    : isDark
                      ? 'hover:bg-white/[0.06] hover:text-zinc-200'
                      : 'hover:bg-slate-200/70 hover:text-slate-800'
                }`}
                title={language === 'tr' ? 'Kopyala' : 'Copy'}
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                <span>{copied ? (language === 'tr' ? 'Kopyalandı' : 'Copied') : (language === 'tr' ? 'Kopyala' : 'Copy')}</span>
              </button>
            )}
            {!isUser && onSpeak && (
              <button
                onClick={() => onSpeak(message.text)}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-colors ${isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-slate-200/70'} ${themeClasses.text}`}
                title="Sesli Yanıtı Oynat"
              >
                <Volume2 size={12} />
                <span className="text-[11px] font-medium">{t.audio}</span>
              </button>
            )}

            {!isUser && onFeedback && (
              <div className="flex items-center gap-0.5 ml-auto">
                <button
                  onClick={() => onFeedback(message.id, 'useful')}
                  className={`p-1.5 rounded-lg transition-colors ${message.feedback === 'useful' ? 'text-emerald-500 bg-emerald-500/15' : isDark ? 'hover:bg-white/[0.06] hover:text-emerald-400' : 'hover:bg-slate-200/70 hover:text-emerald-600'}`}
                  title="Faydalı"
                >
                  <ThumbsUp size={13} />
                </button>
                <button
                  onClick={() => onFeedback(message.id, 'wrong')}
                  className={`p-1.5 rounded-lg transition-colors ${message.feedback === 'wrong' ? 'text-rose-500 bg-rose-500/15' : isDark ? 'hover:bg-white/[0.06] hover:text-rose-400' : 'hover:bg-slate-200/70 hover:text-rose-600'}`}
                  title="Yanlış"
                >
                  <ThumbsDown size={13} />
                </button>
                <button
                  onClick={() => onFeedback(message.id, 'improve')}
                  className={`p-1.5 rounded-lg transition-colors ${message.feedback === 'improve' ? 'text-amber-500 bg-amber-500/15' : isDark ? 'hover:bg-white/[0.06] hover:text-amber-400' : 'hover:bg-slate-200/70 hover:text-amber-600'}`}
                  title="İyileştirilebilir"
                >
                  <RefreshCcw size={13} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
});

export default MessageItem;
