import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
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
  const [summaryData, setSummaryData] = useState<SummaryResponse | null>(null);
  const [summaryError, setSummaryError] = useState('');

  const [question, setQuestion] = useState('');
  const [queryHistory, setQueryHistory] = useState<Array<{ q: string; res: QueryResponse }>>([]);
  const [queryError, setQueryError] = useState('');

  const summaryMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/ai/complaint-summary', {});
      return res.data.data as SummaryResponse;
    },
    onSuccess: (data) => {
      setSummaryData(data);
      setSummaryError('');
    },
    onError: (err) => setSummaryError(getApiErrorMessage(err)),
  });

  const queryMutation = useMutation({
    mutationFn: async (q: string) => {
      const res = await api.post('/ai/management-query', { question: q });
      return res.data.data as QueryResponse;
    },
    onSuccess: (data, q) => {
      setQueryHistory((prev) => [{ q, res: data }, ...prev]);
      setQuestion('');
      setQueryError('');
    },
    onError: (err) => setQueryError(getApiErrorMessage(err)),
  });

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    setQueryError('');
    if (question.trim().length < 3) {
      setQueryError('Please enter a management question.');
      return;
    }
    queryMutation.mutate(question.trim());
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          AI Management Insights & Analyst
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Generate complaint pattern summaries and ask natural-language questions grounded in verified MongoDB data.
        </p>
      </div>

      {/* AI Feature 4: Complaint Pattern Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <span>AI Complaint Pattern Summary</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Aggregates complaints by block, category, and severity to highlight recurring operational hotspots.
            </p>
          </div>
          <button
            type="button"
            disabled={summaryMutation.isPending}
            onClick={() => summaryMutation.mutate()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{summaryMutation.isPending ? 'Generating...' : 'Generate Pattern Summary'}</span>
          </button>
        </div>

        {summaryError && <ErrorBanner message={summaryError} />}

        {summaryData && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 space-y-4">
            <p className="text-sm text-slate-800 leading-relaxed font-medium">{summaryData.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div>
                <h3 className="text-xs font-semibold text-slate-600 mb-2">Identified Hotspots</h3>
                <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                  {summaryData.hotspots.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-600 mb-2">Recommended Actions</h3>
                <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                  {summaryData.recommendations.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* AI Feature 5: Natural-Language Management Query */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <BrainCircuit className="w-4 h-4 text-sky-700" aria-hidden="true" />
            <span>Natural-Language Management Query</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ask operational questions in plain English. Questions map to verified, safe database aggregations.
          </p>
        </div>

        <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. How many complaints are still pending?"
            aria-label="Ask a management question"
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
          />
          <button
            type="submit"
            disabled={queryMutation.isPending}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-60"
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
              onClick={() => queryMutation.mutate(sq)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 text-left"
            >
              {sq}
            </button>
          ))}
        </div>

        {queryError && <ErrorBanner message={queryError} />}

        {queryHistory.length > 0 && (
          <div className="space-y-3 pt-2">
            {queryHistory.map((item, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-500">Question: {item.q}</p>
                <p className="text-sm font-medium text-slate-900">{item.res.answer}</p>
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
