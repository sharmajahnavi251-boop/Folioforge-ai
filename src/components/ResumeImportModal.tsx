import { useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  AiServiceError,
  buildExplicitMockResumeImport,
  importResumeWithAi,
} from '../lib/api';
import type { ParsedResumeImport } from '../types/portfolio';

interface ResumeImportModalProps {
  open: boolean;
  isSignedIn: boolean;
  onRequireAuth: (message: string) => void;
  onClose: () => void;
  onApplyImport: (selection: {
    parsed: ParsedResumeImport;
    applyProfile: boolean;
    applyContact: boolean;
    selectedSkillIndices: number[];
    selectedProjectIndices: number[];
  }) => void;
}

export function ResumeImportModal({
  open,
  isSignedIn,
  onRequireAuth,
  onClose,
  onApplyImport,
}: ResumeImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [geminiUnavailable, setGeminiUnavailable] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedResumeImport | null>(null);

  const [applyProfile, setApplyProfile] = useState(true);
  const [applyContact, setApplyContact] = useState(true);
  const [selectedSkills, setSelectedSkills] = useState<number[]>([]);
  const [selectedProjects, setSelectedProjects] = useState<number[]>([]);

  if (!open) return null;

  const hydrateParsedSelection = (data: ParsedResumeImport) => {
    setParsed(data);
    setApplyProfile(true);
    setApplyContact(true);
    setSelectedSkills(data.skills.map((_, idx) => idx));
    setSelectedProjects(data.projects.map((_, idx) => idx));
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      setErrorMsg('Please select a plain text or markdown resume smaller than 512 KB.');
      return;
    }
    try {
      const content = await file.text();
      setRawText(content.slice(0, 12000));
      setErrorMsg(null);
    } catch {
      setErrorMsg('Could not read the uploaded text file.');
    }
  };

  const handleExtract = async () => {
    const clean = rawText.trim();
    if (clean.length < 40) {
      setErrorMsg('Paste at least 40 characters of your resume, CV, or LinkedIn summary.');
      return;
    }
    if (!isSignedIn) {
      onRequireAuth('Sign in with Google to run AI resume extraction into your Studio draft.');
      return;
    }

    setParsing(true);
    setErrorMsg(null);
    setGeminiUnavailable(null);
    try {
      const result = await importResumeWithAi(clean);
      hydrateParsedSelection(result);
    } catch (err) {
      if (err instanceof AiServiceError && err.code === 'GEMINI_UNAVAILABLE') {
        setGeminiUnavailable(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to parse resume content.');
      }
    } finally {
      setParsing(false);
    }
  };

  const handleUseMockParser = () => {
    const clean = rawText.trim();
    if (clean.length < 40) {
      setErrorMsg('Paste at least 40 characters of your resume text first.');
      return;
    }
    hydrateParsedSelection(buildExplicitMockResumeImport(clean));
    setGeminiUnavailable(null);
  };

  const toggleSkill = (idx: number) => {
    setSelectedSkills((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  };

  const toggleProject = (idx: number) => {
    setSelectedProjects((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  };

  const handleConfirmApply = () => {
    if (!parsed) return;
    onApplyImport({
      parsed,
      applyProfile,
      applyContact,
      selectedSkillIndices: selectedSkills,
      selectedProjectIndices: selectedProjects,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-import-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="resume-import-title" className="font-display text-xl font-semibold text-zinc-900">
              Import from Resume or Bio Notes
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Paste your resume text or upload a `.txt` / `.md` file to extract structured profile
              details, skills, and project drafts into your Studio without leaving placeholder fluff.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resume import dialog"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="resume-raw-text" className="text-xs font-medium text-zinc-700">
              Resume / LinkedIn Plain Text
            </label>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upload .txt / .md</span>
              <input
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>
          <textarea
            id="resume-raw-text"
            rows={7}
            maxLength={12000}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setErrorMsg(null);
            }}
            placeholder="Paste your resume, projects, tech stack, GitHub/LinkedIn links, and summary here..."
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {rawText.length.toLocaleString()} / 12,000 characters
            </span>
            <button
              type="button"
              disabled={parsing || rawText.trim().length < 40}
              onClick={handleExtract}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {parsing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{parsing ? 'Extracting Structure...' : 'Extract with AI'}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {geminiUnavailable && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-900">
            <p className="font-semibold">Live Gemini Resume Parser Unavailable</p>
            <p className="text-amber-800">{geminiUnavailable}</p>
            <button
              type="button"
              onClick={handleUseMockParser}
              className="px-3 py-1.5 rounded-lg bg-amber-900 hover:bg-amber-950 text-white font-medium cursor-pointer"
            >
              Run Offline Keyword Parser (Explicit Mock)
            </button>
          </div>
        )}

        {parsed && (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                <FileText className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <span>
                  {parsed.isMock
                    ? 'Offline Keyword Extraction (Explicit Mock)'
                    : 'Extracted Resume Structure'}
                </span>
              </div>
              <span className="text-[11px] text-zinc-500">
                Choose which items to merge into your Studio draft
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyProfile}
                  onChange={(e) => setApplyProfile(e.target.checked)}
                  className="mt-0.5 accent-blue-600"
                />
                <span className="space-y-0.5 min-w-0">
                  <span className="font-semibold block text-zinc-900">Profile & Summary</span>
                  <span className="text-zinc-600 block truncate">
                    {parsed.fullName || 'Name unchanged'} · {parsed.headline || 'Headline'}
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyContact}
                  onChange={(e) => setApplyContact(e.target.checked)}
                  className="mt-0.5 accent-blue-600"
                />
                <span className="space-y-0.5 min-w-0">
                  <span className="font-semibold block text-zinc-900">Contact Links</span>
                  <span className="text-zinc-600 block truncate">
                    {[parsed.contactEmail, parsed.contactGithub, parsed.contactLinkedin]
                      .filter(Boolean)
                      .join(' · ') || 'No new links found'}
                  </span>
                </span>
              </label>
            </div>

            {parsed.skills.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-zinc-800">
                  Skills Detected ({selectedSkills.length}/{parsed.skills.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {parsed.skills.map((sk, idx) => {
                    const checked = selectedSkills.includes(idx);
                    return (
                      <button
                        key={`${sk.name}-${idx}`}
                        type="button"
                        onClick={() => toggleSkill(idx)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? 'border-blue-600 bg-blue-50 text-blue-800 font-medium'
                            : 'border-zinc-200 bg-white text-zinc-600'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                        <span>{sk.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {parsed.projects.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-zinc-800">
                  Projects Detected ({selectedProjects.length}/{parsed.projects.length})
                </p>
                <div className="space-y-1.5">
                  {parsed.projects.map((proj, idx) => {
                    const checked = selectedProjects.includes(idx);
                    return (
                      <label
                        key={`${proj.title}-${idx}`}
                        className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white p-2.5 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProject(idx)}
                          className="mt-0.5 accent-blue-600"
                        />
                        <span className="min-w-0">
                          <span className="font-semibold text-zinc-900 block truncate">
                            {proj.title}
                          </span>
                          <span className="text-zinc-600 line-clamp-1">{proj.summary}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmApply}
                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer"
              >
                Merge Selected into Draft
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
