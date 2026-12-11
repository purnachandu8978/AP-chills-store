import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { StorageBooking } from '../types';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export const GeminiAssistantWidget: React.FC<{ userBookings?: StorageBooking[] }> = ({
  userBookings = [],
}) => {
  const { language, t, approvedStorages, user, userProfile } = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || sending) return;

    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setError(null);
    setSending(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        try {
          const idToken = await user.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        } catch {
          // Proceed as standard non-admin user if token fetch fails
        }
      }

      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: trimmed,
          language,
          userRole: userProfile?.role || 'visitor',
          history: messages.slice(-6),
          verifiedStoragesContext: approvedStorages.slice(0, 35).map((s) => ({
            storageName: s.storageName,
            storageType: s.storageType,
            district: s.district,
            mandal: s.mandal,
            village: s.village,
            totalCapacity: s.totalCapacity,
            occupiedBags: s.occupiedBags,
            reservedBags: s.reservedBags,
            availableBags: s.availableBags,
            dailyPricePerBag: s.dailyPricePerBag,
            monthlyPricePerBag: s.monthlyPricePerBag,
            loadingCharges: s.loadingCharges,
            unloadingCharges: s.unloadingCharges,
            additionalCharges: s.additionalCharges,
            isSample: s.isSample,
          })),
          userBookingsContext: userBookings.slice(0, 15).map((b) => ({
            storageName: b.storageName,
            district: b.district,
            bagsRequested: b.bagsRequested,
            actualBagsArrived: b.actualBagsArrived,
            storageDays: b.storageDays,
            estimatedTotal: b.estimatedTotal,
            status: b.status,
          })),
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Assistant service unavailable.');
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply || 'No response received.' }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach assistant.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 bg-[#0B2616] hover:bg-[#14532D] text-white text-sm font-semibold rounded-xl shadow-lg transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>{language === 'te' ? 'సహాయకుడు (తెలుగు / EN)' : 'Storage Assistant (EN / తె)'}</span>
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2rem)] sm:w-[400px] h-[540px] max-h-[82vh] bg-white border border-stone-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="bg-[#0B2616] text-white px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold">{t.assistant.title}</h3>
              <p className="text-[11px] text-emerald-100/80">
                {language === 'te' ? 'ధృవీకరించిన డేటా ఆధారితం' : 'Grounded in verified Firestore storage records'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="p-1.5 text-emerald-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAF8]">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-xs text-stone-600 leading-relaxed">{t.assistant.subtitle}</p>
                <div className="space-y-2">
                  {t.assistant.quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="w-full text-left px-3 py-2 text-xs text-stone-800 bg-white border border-stone-200 hover:border-[#14532D] rounded-lg transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, idx) => (
              <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[86%] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#14532D] text-white'
                      : 'bg-white border border-stone-200 text-stone-800'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {sending && (
              <div className="text-xs text-stone-500 px-2">
                {language === 'te' ? 'సమాధానం సిద్ధం అవుతోంది...' : 'Checking verified records...'}
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg">{error}</div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-3 border-t border-stone-200 bg-white flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.assistant.placeholder}
              className="flex-1 px-3 py-2 text-xs sm:text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="px-3.5 py-2 bg-[#14532D] hover:bg-[#0B2616] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.assistant.send}</span>
            </button>
          </form>
        </div>
      )}
    </>
  );
};
