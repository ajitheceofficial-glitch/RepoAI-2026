import { useState } from 'react';
import { Github, Search, Terminal, Cpu, BookOpen, Layers, ArrowRight, Sparkles, Activity, Code2, AlertCircle } from 'lucide-react';
import { RepositoryMetadata } from '../types.js';

interface LandingPageProps {
  repositories: RepositoryMetadata[];
  onSelectRepo: (repoId: string) => void;
  onSubmitUrl: (url: string) => void;
  isLoading: boolean;
  errorMsg: string | null;
}

export default function LandingPage({
  repositories,
  onSelectRepo,
  onSubmitUrl,
  isLoading,
  errorMsg
}: LandingPageProps) {
  const [repoUrl, setRepoUrl] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (repoUrl.trim()) {
      onSubmitUrl(repoUrl.trim());
    }
  };

  const selectSuggested = (suggestedUrl: string) => {
    setRepoUrl(suggestedUrl);
    onSubmitUrl(suggestedUrl);
  };

  return (
    <div className="relative text-zinc-100 min-h-screen bg-zinc-950 flex flex-col justify-between overflow-x-hidden">
      {/* Background radial soft grids */}
      <div className="absolute top-0 left-0 right-0 h-[600px] bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.06)_0,rgba(0,0,0,0)_70%)] pointer-events-none z-0" />
      <div className="absolute top-[300px] left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none z-0" />

      {/* Decorative stars / ambient particles */}
      <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#ffffff22_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

      {/* Hero Outer Wrapper */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 relative z-10 w-full flex-1 flex flex-col justify-center items-center">
        
        {/* Glowing Startup Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-400 mb-8 animate-fade-in shadow-[0_0_15px_rgba(99,102,241,0.08)]">
          <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
          <span>Semantic Repository Explainer v2.5</span>
        </div>

        {/* Master Branding */}
        <h1 className="text-center font-bold tracking-tight text-4xl sm:text-6xl max-w-3xl leading-tight">
          Supercharge Codebase Onboarding with{' '}
          <span className="bg-gradient-to-r from-teal-400 via-indigo-400 to-purple-500 text-transparent bg-clip-text font-extrabold relative drop-shadow-sm">
            RepoMind AI
          </span>
        </h1>

        <p className="mt-5 text-center text-zinc-400 text-base sm:text-lg max-w-2xl leading-relaxed">
          Paste any public GitHub repository. Our RAG engine chunk-analyzes every python, javascript, typescript, and markdown file to deliver semantic, contextual codebase answers instantly.
        </p>

        {/* Interactive URL Form Panel */}
        <div className="mt-10 w-full max-w-2xl bg-zinc-900/60 border border-zinc-800/80 backdrop-blur-md rounded-xl p-5 sm:p-6 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.8)]">
          <form onSubmit={handleSubmit} className="relative flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Github className="h-5 w-5 text-zinc-500" />
              </span>
              <input
                type="text"
                disabled={isLoading}
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/expressjs/express"
                className="block w-full pl-10 pr-4 py-3.5 bg-zinc-950/90 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-500 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || !repoUrl.trim()}
              className="py-3.5 px-6 rounded-lg bg-linear-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-medium text-sm transition-all focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 shrink-0 flex items-center justify-center gap-2 hover:shadow-[0_0_20px_rgba(99,102,241,0.4)] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Analyzing Repo...</span>
                </>
              ) : (
                <>
                  <span>Index Codebase</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick suggestions */}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span className="font-semibold">Quick Sandbox Try:</span>
            <button
              onClick={() => selectSuggested('https://github.com/lucide-react/lucide')}
              className="px-2 py-1 rounded bg-zinc-950 hover:bg-zinc-800 text-zinc-400 hover:text-indigo-400 border border-zinc-800 transition-colors font-mono"
            >
              lucide-react/lucide
            </button>
            <button
              onClick={() => selectSuggested('https://github.com/expressjs/express')}
              className="px-2 py-1 rounded bg-zinc-950 hover:bg-zinc-800 text-zinc-400 hover:text-indigo-400 border border-zinc-800 transition-colors font-mono"
            >
              expressjs/express
            </button>
            <button
              onClick={() => selectSuggested('https://github.com/pallets/flask')}
              className="px-2 py-1 rounded bg-zinc-950 hover:bg-zinc-800 text-zinc-400 hover:text-indigo-400 border border-zinc-800 transition-colors font-mono"
            >
              pallets/flask
            </button>
          </div>

          {/* Error Alert Display */}
          {errorMsg && (
            <div className="mt-4 flex items-start gap-2.5 p-3 rounded-lg bg-red-950/20 border border-red-900/35 text-red-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1 leading-normal">
                <span className="font-semibold block mb-0.5">Indexing Interrupted</span>
                {errorMsg}
              </div>
            </div>
          )}
        </div>

        {/* Cached repositories Catalog list (Extremely powerful feature!) */}
        {repositories.length > 0 && (
          <div className="mt-16 w-full max-w-4xl text-center">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 flex items-center justify-center gap-1.5 mb-6">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>Instantly Available Active Indices ({repositories.length})</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {repositories.map((repo) => (
                <div
                  key={repo.id}
                  onClick={() => onSelectRepo(repo.id)}
                  className="bg-zinc-950/50 border border-zinc-900 rounded-lg p-4 cursor-pointer text-left transition-all duration-200 hover:border-zinc-800/80 hover:bg-zinc-900/20 shadow-xs hover:shadow-lg hover:-translate-y-0.5 group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-indigo-400 font-semibold text-sm mb-1 font-mono truncate">
                      <Github className="w-4 h-4 shrink-0 text-zinc-400 group-hover:text-indigo-400" />
                      <span>{repo.owner}/{repo.name}</span>
                    </div>
                    <p className="text-xs text-zinc-500 line-clamp-2 mt-1.5">
                      {repo.language} | {repo.fileCount} Files | {repo.totalLines.toLocaleString()} Lines
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-zinc-600 text-[10px] uppercase font-bold group-hover:text-zinc-400 transition-colors">
                    <span>Cached RAG Available</span>
                    <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Features Bento Grid */}
        <div id="features" className="mt-28 w-full max-w-4xl">
          <div className="text-center mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Engineered for Clean Code Comprehension
            </h2>
            <p className="text-zinc-500 mt-2 text-sm max-w-md mx-auto">
              How RepoMind turns passive syntax into an interactive neural discussion partner.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-zinc-900/30 border border-zinc-900 hover:border-zinc-800 p-6 rounded-xl flex gap-4 transition-all">
              <div className="p-3 bg-indigo-500/10 rounded-lg h-fit text-indigo-400 shrink-0">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-zinc-100 mb-1 text-sm">Advanced Vector Embedding</h3>
                <p className="text-zinc-500 text-xs leading-relaxed">
                  Every source code chunk is converted into semantic dimensions using `gemini-embedding-2-preview` for high relevance cosine search.
                </p>
              </div>
            </div>

            <div className="bg-zinc-900/30 border border-zinc-900 hover:border-zinc-800 p-6 rounded-xl flex gap-4 transition-all">
              <div className="p-3 bg-teal-500/10 rounded-lg h-fit text-teal-400 shrink-0">
                <Terminal className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-zinc-100 mb-1 text-sm">Automated Code Chunking</h3>
                <p className="text-zinc-500 text-xs leading-relaxed">
                  Codes are recursively chunked along logical boundaries with standard 200 character overlaps tracking exact line ranges.
                </p>
              </div>
            </div>

            <div className="bg-zinc-900/30 border border-zinc-900 hover:border-zinc-800 p-6 rounded-xl flex gap-4 transition-all">
              <div className="p-3 bg-purple-500/10 rounded-lg h-fit text-purple-400 shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-zinc-100 mb-1 text-sm">Source Citation Pointers</h3>
                <p className="text-zinc-500 text-xs leading-relaxed">
                  No hallucination loop. Every answer references back exact repository lines and file coordinates with accuracy scoring.
                </p>
              </div>
            </div>

            <div className="bg-zinc-900/30 border border-zinc-900 hover:border-zinc-800 p-6 rounded-xl flex gap-4 transition-all">
              <div className="p-3 bg-yellow-500/10 rounded-lg h-fit text-yellow-500 shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-zinc-100 mb-1 text-sm">Recursive Tree Viewer</h3>
                <p className="text-zinc-500 text-xs leading-relaxed">
                  Navigate files, select target controllers or classes, and review directory compositions in real time within the active sidebar.
                </p>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Elegant startup footer */}
      <footer className="border-t border-zinc-900 bg-zinc-950 py-8 relative z-10 text-center text-xs text-zinc-600 font-mono w-full">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 font-semibold text-zinc-400">
            <Code2 className="w-4 h-4 text-indigo-400" />
            <span>RepoMind AI RAG Engine</span>
          </div>
          <div>
            <span>Generated on 2026-05-28 • Powered by Google Gemini-3.5</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
