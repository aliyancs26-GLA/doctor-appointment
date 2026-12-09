import { AlertCircle, ArrowRight, Check, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { Doctor, TriageSuggestion } from '../types/clinic';

interface AiVisitAssistantProps {
  doctors: Doctor[];
  onApplyRecommendation: (suggestion: TriageSuggestion) => void;
  compact?: boolean;
}

export function AiVisitAssistant({
  doctors,
  onApplyRecommendation,
  compact = false,
}: AiVisitAssistantProps) {
  const [symptoms, setSymptoms] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<TriageSuggestion | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = symptoms.trim();
    if (trimmed.length < 5) {
      setError('Please enter at least 5 characters describing your symptoms or visit goal.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/ai/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symptoms: trimmed,
          doctors: doctors
            .filter((d) => d.active)
            .map((d) => ({ id: d.id, name: d.name, specialty: d.specialty })),
        }),
      });

      const data = (await response.json()) as Partial<TriageSuggestion> & {
        error?: string;
      };

      if (!response.ok) {
        setError(data.error || 'Unable to generate AI visit guidance right now.');
        setSuggestion(null);
        return;
      }

      setSuggestion(data as TriageSuggestion);
    } catch {
      setError('Network error while contacting the Gemini API visit assistant.');
      setSuggestion(null);
    } finally {
      setLoading(false);
    }
  };

  const suggestedDoc = suggestion?.suggestedDoctorId
    ? doctors.find((d) => d.id === suggestion.suggestedDoctorId)
    : undefined;

  return (
    <section
      aria-labelledby="ai-assistant-heading"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
          <h2 id="ai-assistant-heading" className="text-base font-semibold text-slate-900">
            AI Visit &amp; Specialty Assistant
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Powered by live Gemini API (gemini-4-hydrogen) · Not medical diagnosis
        </p>
      </div>

      {!compact && (
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Describe your symptoms or reason for visiting to get a specialty recommendation and a structured visit summary for your booking form.
        </p>
      )}

      <form onSubmit={handleAnalyze} className="mt-4 space-y-3">
        <div>
          <label htmlFor="ai-symptoms-input" className="sr-only">
            Describe your symptoms or visit goal
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="ai-symptoms-input"
              type="text"
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              maxLength={600}
              placeholder="e.g., Persistent rash on my forearm for two weeks, itchy at night"
              className="flex-1 min-w-0 px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700 focus:bg-white"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {loading ? 'Analyzing...' : 'Get Recommendation'}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-900"
          >
            <AlertCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </form>

      {suggestion && (
        <div className="mt-5 pt-5 border-t border-slate-200 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs font-medium text-slate-500">Recommended Specialty</p>
              <p className="mt-1 font-semibold text-slate-900">
                {suggestion.recommendedSpecialty}
              </p>
              {suggestedDoc && (
                <p className="mt-0.5 text-xs text-teal-800">
                  Match: {suggestedDoc.name}
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <p className="text-xs font-medium text-slate-500">Drafted Booking Reason</p>
              <p className="mt-1 text-slate-800">{suggestion.formattedReason}</p>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-3 border-t border-slate-100">
            <div className="space-y-1.5">
              <p className="text-xs text-slate-600">{suggestion.urgencyNote}</p>
              {suggestion.prepChecklist.length > 0 && (
                <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                  {suggestion.prepChecklist.map((item, idx) => (
                    <li key={idx} className="inline-flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={() => onApplyRecommendation(suggestion)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Filter Matching Slots</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
