import { useState } from 'react';
import { FileText, Copy, Check, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';
import { SourceCitation } from '../types.js';

interface SourceCitationsProps {
  citations: SourceCitation[];
}

export default function SourceCitations({ citations }: SourceCitationsProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const toggleExpand = (index: number) => {
    setExpandedIndex(expandedIndex === index ? null : index);
  };

  const handleCopy = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-4 space-y-2 border-t border-zinc-800/60 pt-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 mb-2 uppercase tracking-wider">
        <FileText className="w-3.5 h-3.5 text-indigo-400" />
        <span>Semantic Citations ({citations.length})</span>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {citations.map((cite, index) => {
          const isExpanded = expandedIndex === index;
          const pctScore = Math.min(Math.round(cite.score * 100), 100);
          
          // Style score colors
          let scoreBadgeColor = 'text-teal-400 bg-teal-500/10 border-teal-500/20';
          if (pctScore < 75) {
            scoreBadgeColor = 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20';
          } else if (pctScore < 50) {
            scoreBadgeColor = 'text-zinc-400 bg-zinc-500/10 border-zinc-500/20';
          }

          return (
            <div
              key={index}
              className="bg-zinc-950/60 border border-zinc-800/70 rounded-md overflow-hidden transition-all duration-200 hover:border-zinc-700/65"
            >
              {/* Header block clickable to expand/toggle */}
              <div
                onClick={() => toggleExpand(index)}
                className="flex items-center justify-between p-2.5 cursor-pointer select-none bg-zinc-900/30 hover:bg-zinc-900/50"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs text-zinc-300 truncate font-semibold">
                    {cite.path}
                  </span>
                  <span className="text-[10px] text-zinc-500 font-mono shrink-0">
                    Lines {cite.lineStart}-{cite.lineEnd}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${scoreBadgeColor} font-mono font-medium`}>
                    {pctScore}% Relevance
                  </span>
                  <span className="text-zinc-500">
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </div>
              </div>

              {/* Collapsible snippet pane */}
              {isExpanded && (
                <div className="border-t border-zinc-800/80 bg-zinc-950/95 relative p-3">
                  <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
                    <button
                      onClick={() => handleCopy(cite.snippet, index)}
                      className="p-1 px-2 rounded-sm text-xs bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 transition-colors flex items-center gap-1"
                    >
                      {copiedIndex === index ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400 font-mono text-[10px]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span className="font-mono text-[10px]">Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Render content code lines */}
                  <div className="font-mono text-xs overflow-x-auto text-zinc-300 max-h-72 custom-scrollbar bg-black/40 p-2.5 rounded border border-zinc-900 flex">
                    {/* Line Numbers gutter */}
                    <div className="text-right pr-3 select-none text-zinc-600 border-r border-zinc-800/60 mr-3 hidden sm:block">
                      {Array.from({ length: cite.lineEnd - cite.lineStart + 1 }).map((_, i) => (
                        <div key={i}>{cite.lineStart + i}</div>
                      ))}
                    </div>
                    {/* Code snippet */}
                    <pre className="flex-1 overflow-x-auto whitespace-pre font-mono leading-relaxed text-[11px] text-emerald-400/85">
                      <code>{cite.snippet}</code>
                    </pre>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
