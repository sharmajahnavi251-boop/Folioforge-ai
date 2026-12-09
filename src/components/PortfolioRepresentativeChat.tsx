import { useState, type FormEvent } from 'react';
import { ArrowUpRight, Loader2, MessageSquare, Send, Sparkles, X } from 'lucide-react';
import {
  AiServiceError,
  buildExplicitMockRepresentativeReply,
  sendRepresentativeChatMessage,
} from '../lib/api';
import type { PortfolioAccent, PortfolioChatCitation, PortfolioData } from '../types/portfolio';

interface PortfolioRepresentativeChatProps {
  portfolio: PortfolioData;
  isNoir?: boolean;
  accent?: PortfolioAccent;
  onSelectProject?: (projectId: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: PortfolioChatCitation[];
  isMock?: boolean;
}

const ACCENT_BTN: Record<PortfolioAccent, string> = {
  cobalt: 'bg-blue-600 hover:bg-blue-700',
  emerald: 'bg-emerald-700 hover:bg-emerald-800',
  amber: 'bg-amber-700 hover:bg-amber-800',
  crimson: 'bg-rose-700 hover:bg-rose-800',
};

export function PortfolioRepresentativeChat({
  portfolio,
  isNoir = false,
  accent = 'cobalt',
  onSelectProject,
}: PortfolioRepresentativeChatProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    canOfferMock: boolean;
    pendingQuestion?: string;
  } | null>(null);

  const firstName = portfolio.profile.fullName.split(/\s+/)[0] || portfolio.profile.fullName;
  const firstSkill = portfolio.skills[0]?.name || 'full-stack development';

  const suggestedQuestions = [
    `Which projects prove ${firstSkill}?`,
    `Summarize ${firstName}'s key outcomes`,
    `How can a client contact ${firstName}?`,
  ];

  const submitQuestion = async (rawQuestion: string) => {
    const clean = rawQuestion.trim();
    if (clean.length < 2) {
      setErrorBanner({
        message: 'Please type a short question (at least 2 characters).',
        canOfferMock: false,
      });
      return;
    }
    if (clean.length > 500) {
      setErrorBanner({
        message: 'Please keep questions under 500 characters.',
        canOfferMock: false,
      });
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    const nextHistory = messages.slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);
    setErrorBanner(null);

    try {
      const res = await sendRepresentativeChatMessage({
        slug: portfolio.slug,
        question: clean,
        history: nextHistory,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          citations: res.citations,
        },
      ]);
    } catch (err) {
      const isGeminiUnavailable =
        err instanceof AiServiceError && err.code === 'GEMINI_UNAVAILABLE';
      setErrorBanner({
        message:
          err instanceof Error
            ? err.message
            : 'Unable to reach the AI Portfolio Representative right now.',
        canOfferMock: isGeminiUnavailable,
        pendingQuestion: clean,
      });
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    void submitQuestion(input);
  };

  const handleUseOfflineMock = () => {
    const q =
      errorBanner?.pendingQuestion ||
      messages.filter((m) => m.role === 'user').slice(-1)[0]?.text ||
      'Tell me about this portfolio';
    const mock = buildExplicitMockRepresentativeReply(portfolio, q);
    setMessages((prev) => [
      ...prev,
      {
        id: `a-mock-${Date.now()}`,
        role: 'assistant',
        text: mock.reply,
        citations: mock.citations,
        isMock: true,
      },
    ]);
    setErrorBanner(null);
  };

  const btnAccent = ACCENT_BTN[accent] || ACCENT_BTN.cobalt;

  return (
    <div className="fixed bottom-5 right-5 z-40 no-print">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Ask AI Portfolio Representative for ${portfolio.profile.fullName}`}
          className={`inline-flex items-center gap-2 px-4 py-3 rounded-full text-xs font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] cursor-pointer ${btnAccent}`}
        >
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
          <span>Ask AI Representative</span>
        </button>
      ) : (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={`AI Representative for ${portfolio.profile.fullName}`}
          className={`w-[calc(100vw-2.5rem)] sm:w-96 rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[78vh] ${
            isNoir
              ? 'bg-[#111114] border-zinc-800 text-zinc-100'
              : 'bg-white border-zinc-200 text-zinc-900'
          }`}
        >
          {/* Chat Header */}
          <div
            className={`px-4 py-3.5 border-b flex items-center justify-between gap-3 ${
              isNoir ? 'border-zinc-800 bg-zinc-900/80' : 'border-zinc-200 bg-zinc-50'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                <span className="truncate">{firstName}&apos;s Portfolio Representative</span>
              </div>
              <p className={`text-[11px] mt-0.5 ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                Answers strictly from published portfolio data
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Representative chat"
              className={`p-1.5 rounded-lg cursor-pointer ${
                isNoir ? 'text-zinc-400 hover:bg-zinc-800' : 'text-zinc-500 hover:bg-zinc-200/70'
              }`}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Message Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[220px] max-h-[360px]">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p
                  className={`text-xs leading-relaxed ${
                    isNoir ? 'text-zinc-300' : 'text-zinc-600'
                  }`}
                >
                  Hi! Ask anything about {portfolio.profile.fullName}&apos;s published case studies,
                  verified GitHub evidence, technical stack, or availability.
                </p>
                <div className="space-y-1.5">
                  <div
                    className={`text-[11px] font-medium ${
                      isNoir ? 'text-zinc-400' : 'text-zinc-500'
                    }`}
                  >
                    Suggested questions
                  </div>
                  {suggestedQuestions.map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      disabled={sending}
                      onClick={() => void submitQuestion(promptText)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                        isNoir
                          ? 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-200'
                          : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-800'
                      }`}
                    >
                      {promptText}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1.5 ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                      msg.role === 'user'
                        ? `${btnAccent} text-white`
                        : isNoir
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'bg-zinc-100 text-zinc-900'
                    }`}
                  >
                    {msg.text}
                    {msg.isMock && (
                      <div className="mt-1.5 text-[10px] opacity-75">
                        Offline Mock Mode (Live Gemini unavailable)
                      </div>
                    )}
                  </div>

                  {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                    <div className="max-w-[90%] flex flex-wrap gap-1.5">
                      {msg.citations.map((cite) => (
                        <button
                          key={`${msg.id}-${cite.projectId}`}
                          type="button"
                          onClick={() => onSelectProject?.(cite.projectId)}
                          title={cite.reason}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                            isNoir
                              ? 'border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200'
                              : 'border-zinc-200 bg-white hover:bg-zinc-50 text-blue-700'
                          }`}
                        >
                          <span className="truncate max-w-[180px]">{cite.projectTitle}</span>
                          <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs ${
                    isNoir ? 'bg-zinc-800 text-zinc-300' : 'bg-zinc-100 text-zinc-600'
                  }`}
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Checking published portfolio...</span>
                </div>
              </div>
            )}

            {errorBanner && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2 text-xs text-amber-900">
                <p>{errorBanner.message}</p>
                {errorBanner.canOfferMock && (
                  <button
                    type="button"
                    onClick={handleUseOfflineMock}
                    className="px-3 py-1 rounded-md bg-amber-900 hover:bg-amber-950 text-white text-[11px] font-medium cursor-pointer"
                  >
                    Preview Offline Sample Reply (Mock)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleFormSubmit}
            className={`p-3 border-t flex items-center gap-2 ${
              isNoir ? 'border-zinc-800 bg-[#111114]' : 'border-zinc-200 bg-white'
            }`}
          >
            <input
              type="text"
              maxLength={500}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about projects, skills, or contact..."
              aria-label="Ask a question about this portfolio"
              className={`flex-1 rounded-lg border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
                isNoir
                  ? 'border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500'
                  : 'border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400'
              }`}
            />
            <button
              type="submit"
              disabled={sending || input.trim().length < 2}
              aria-label="Send message"
              className={`p-2 rounded-lg text-white transition-colors cursor-pointer disabled:opacity-50 ${btnAccent}`}
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
