import React, { useLayoutEffect, useRef, useState } from 'react';
import { AdminScope } from './AdminDashboard';
import { BrainCircuit, FileText, Send, Sparkles } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { ErrorBanner } from '../../components/common/CommonUI';

interface SummaryResponse {
  summary: string;
  hotspots: string[];
  recommendations: string[];
  aiSource: string;
}

interface QueryResponse {
  intent: string;
  answer: string;
  data: Record<string, unknown>;
  aiSource: string;
}

const SAMPLE_QUESTIONS = [
  'Which service category received the most complaints?',
  'How many complaints are still pending?',
  'Which vendor completed the most jobs?',
  'Which block has the highest number of complaints?',
  'Which service is requested most frequently?',
];

export function AdminAiInsightsPage() {
  return <AdminScope page={Insights} />;
}

// Keep prompts and responses local. A transport may still resolve after abort.
function useInsightRequest() {
  const active = useRef<AbortController | null>(null);
  const [isPending, setPending] = useState(false);
  useLayoutEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);

  const run = async <T,>(
    request: (signal: AbortSignal) => Promise<T>,
    onSuccess: (data: T) => void,
    onError: (message: string) => void
  ) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    try {
      const data = await request(controller.signal);
      if (active.current === controller) onSuccess(data);
    } catch (err) {
      if (active.current === controller) onError(getApiErrorMessage(err));
    } finally {
      if (active.current === controller) {
        active.current = null;
        setPending(false);
      }
    }
  };
  return { run, isPending };
}

function Insights() {
  const [summaryData, setSummaryData] = useState<SummaryResponse | null>(null);
  const [summaryError, setSummaryError] = useState('');

  const [question, setQuestion] = useState('');
  const [queryHistory, setQueryHistory] = useState<Array<{ q: string; res: QueryResponse }>>([]);
  const [queryError, setQueryError] = useState('');

  const summaryMutation = useInsightRequest();
  const queryMutation = useInsightRequest();
  const generateSummary = () => summaryMutation.run(
    async (signal) => {
      const res = await api.post('/ai/complaint-summary', {}, { signal });
      return res.data.data as SummaryResponse;
    },
    (data) => {
      setSummaryData(data);
      setSummaryError('');
    },
    setSummaryError
  );

  const ask = (q: string) => queryMutation.run(
    async (signal) => {
      const res = await api.post('/ai/management-query', { question: q }, { signal });
      return res.data.data as QueryResponse;
    },
    (data) => {
      setQueryHistory((prev) => [{ q, res: data }, ...prev]);
      setQuestion(current => current.trim() === q ? '' : current);
      setQueryError('');
    },
    setQueryError
  );

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    setQueryError('');
    if (question.trim().length < 3) {
      setQueryError('Please enter a management question.');
      return;
    }
    void ask(question.trim());
  };

  return (
    <div className="space-y-8">
      {/* Executive AI Studio Header */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#091426] via-[#0F1E36] to-[#1B4332] p-6 sm:p-7 text-white shadow-md border border-[#1E3554]">
        <div className="absolute inset-0 hero-grid-pattern opacity-30" aria-hidden="true" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#95B89E]">
              <BrainCircuit className="w-4 h-4" aria-hidden="true" />
              <span>AI Operations Intelligence</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              AI Management Insights & Analyst
            </h1>
            <p className="text-sm text-slate-200/90 max-w-2xl">
              Generate complaint pattern summaries and ask natural-language questions grounded in verified MongoDB data.
            </p>
          </div>
          <button
            type="button"
            disabled={summaryMutation.isPending}
            onClick={generateSummary}
            className="inline-flex items-center gap-2 rounded-xl bg-[#EBF2ED] px-5 py-2.5 text-sm font-bold text-[#0F1E36] shadow-sm hover:bg-white whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
            <span>{summaryMutation.isPending ? 'Generating...' : 'Generate Pattern Summary'}</span>
          </button>
        </div>
      </section>

      {/* AI Feature 4: Complaint Pattern Summary */}
      <section className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F1E36]/8 text-[#0F1E36]">
            <FileText className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0F1E36]">AI Complaint Pattern Summary</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Aggregates complaints by block, category, and severity to highlight recurring operational hotspots.
            </p>
          </div>
        </div>

        {summaryError && <ErrorBanner message={summaryError} />}

        {summaryData ? (
          <div className="pt-4 border-t border-[#EFECE4] space-y-5">
            <p className="text-sm text-[#0F1E36] leading-relaxed font-medium">{summaryData.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#EFECE4]">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Identified Hotspots
                </h3>
                <ul className="space-y-2 text-sm text-slate-700 list-disc pl-4">
                  {summaryData.hotspots.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
              <div className="md:border-l md:border-[#EFECE4] md:pl-6">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Recommended Actions
                </h3>
                <ul className="space-y-2 text-sm text-slate-700 list-disc pl-4">
                  {summaryData.recommendations.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500 pt-2 border-t border-[#EFECE4]">
            Click &ldquo;Generate Pattern Summary&rdquo; above to produce an AI briefing on recurring maintenance trends.
          </p>
        )}
      </section>

      {/* AI Feature 5: Natural-Language Management Query */}
      <section className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
            <BrainCircuit className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0F1E36]">Natural-Language Management Query</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ask operational questions in plain English. Questions map to verified, safe database aggregations.
            </p>
          </div>
        </div>

        <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. How many complaints are still pending?"
            aria-label="Ask a management question"
            className="flex-1 rounded-xl border border-[#D5D1C7] bg-[#F7F6F2] px-4 py-2.5 text-sm text-[#0F1E36] focus:bg-white"
          />
          <button
            type="submit"
            disabled={queryMutation.isPending}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{queryMutation.isPending ? 'Querying...' : 'Ask Question'}</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((sq) => (
            <button
              key={sq}
              type="button"
              disabled={queryMutation.isPending}
              onClick={() => ask(sq)}
              className="rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] px-3 py-1.5 text-xs font-medium text-[#0F1E36] hover:border-[#8FB89D] hover:bg-[#EBF2ED] text-left transition-colors"
            >
              {sq}
            </button>
          ))}
        </div>

        {queryError && <ErrorBanner message={queryError} />}

        {queryHistory.length > 0 && (
          <div className="divide-y divide-[#EFECE4] pt-2 border-t border-[#EFECE4]">
            {queryHistory.map((item, idx) => (
              <div key={idx} className="py-4 first:pt-2 last:pb-0 space-y-1.5">
                <p className="text-xs font-semibold text-[#1B4332]">Question: {item.q}</p>
                <p className="text-sm font-semibold text-[#0F1E36] leading-relaxed">{item.res.answer}</p>
                <p className="text-xs text-slate-500">
                  Analysis scope:{' '}
                  {item.res.intent
                    .toLowerCase()
                    .replace(/_/g, ' ')
                    .replace(/\b\w/g, (ch) => ch.toUpperCase())}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
