import { useState, useEffect, useRef } from 'react';
import {
  Github,
  ChevronLeft,
  BookOpen,
  Activity,
  Send,
  Code2,
  Sparkles,
  Info,
  Clock,
  Layers,
  HelpCircle,
  FileText,
  AlertCircle,
  FileDown
} from 'lucide-react';
import Markdown from 'react-markdown';
import { RepositoryMetadata, FileNode, ChatMessage, SourceCitation } from './types.js';
import LandingPage from './components/LandingPage.js';
import FileTree from './components/FileTree.js';
import SourceCitations from './components/SourceCitations.js';

type SidebarTab = 'files' | 'architecture' | 'checklist';

export default function App() {
  const [view, setView] = useState<'landing' | 'dashboard'>('landing');
  const [repositories, setRepositories] = useState<RepositoryMetadata[]>([]);
  const [activeRepo, setActiveRepo] = useState<RepositoryMetadata | null>(null);
  const [fileTree, setFileTree] = useState<FileNode | null>(null);
  const [loading, setLoading] = useState(false);
  const [indexingLog, setIndexingLog] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tabs for Repo sidebar
  const [activeTab, setActiveTab] = useState<SidebarTab>('architecture');

  // Chats states indexed by Repository ID to prevent state mixing
  const [chatMap, setChatMap] = useState<Record<string, ChatMessage[]>>({});
  const [inputValue, setInputValue] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Fetch cached index summaries from server on initial load
  useEffect(() => {
    fetchRepositories();
  }, []);

  // Sync scroll to chat bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMap, activeRepo, chatLoading]);

  const fetchRepositories = async () => {
    try {
      const res = await fetch('/api/repositories');
      const data = await res.json();
      if (data.success) {
        setRepositories(data.repositories);
      }
    } catch (err) {
      console.error('Failed fetching cached directories:', err);
    }
  };

  const handleSelectRepo = async (repoId: string) => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const parts = repoId.split('/');
      const res = await fetch(`/api/repositories/${parts[0]}/${parts[1]}`);
      const data = await res.json();
      if (data.success) {
        setActiveRepo(data.metadata);
        setFileTree(data.fileTree);
        setView('dashboard');
        
        // Add welcome message if repository history is empty
        if (!chatMap[repoId]) {
          setChatMap(prev => ({
            ...prev,
            [repoId]: [
              {
                id: 'welcome',
                role: 'assistant',
                content: `👋 Connected to **${data.metadata.owner}/${data.metadata.name}**! 

I have chunk-indexed this codebase's structural files. Ask me anything about the codebase:
- *What is the entry point and architecture of this project?*
- *Can you explain how routing and handlers work?*
- *What key configurations or libraries are specified?*
- *Write onboarding documentation for a junior engineer.*`,
                timestamp: new Date().toISOString()
              }
            ]
          }));
        }
      } else {
        setErrorMsg(data.error || 'Failed loading repository details.');
      }
    } catch (err) {
      setErrorMsg('Network error. Failed fetching repository index.');
    } finally {
      setLoading(false);
    }
  };

  const handleIndexRepo = async (url: string) => {
    try {
      setLoading(true);
      setErrorMsg(null);
      setIndexingLog('Initializing workspace and connecting to GitHub...');

      // Simulated state logs to reassure the user during clone/embed
      const logs = [
        'Connecting to GitHub repository...',
        'Shallow cloning repository files (depth = 1)...',
        'Parsing file tree structure...',
        'Skipping minified, lock, and binary assemblies...',
        'Compiling files for semantic partition chunking...',
        'Slicing files into overlapping window segments...',
        'Generating vector arrays via gemini-embedding-2-preview...',
        'Registering indexes in the local spatial catalog...',
        'Instructing Gemini to analyze architecture map...',
        'Preparing workspace...'
      ];

      let currentLogIndex = 0;
      const logInterval = setInterval(() => {
        if (currentLogIndex < logs.length - 1) {
          setIndexingLog(logs[currentLogIndex++]);
        }
      }, 2200);

      const res = await fetch('/api/index-repo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });

      clearInterval(logInterval);
      const data = await res.json();

      if (data.success) {
        // Reload reps list
        await fetchRepositories();
        // Transition immediately
        await handleSelectRepo(data.repoId);
      } else {
        setErrorMsg(data.error || 'Cloning and indexing failed.');
      }
    } catch (err) {
      setErrorMsg('Failed communicating with indexing compiler. Check if server is online.');
    } finally {
      setLoading(false);
      setIndexingLog('');
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputValue.trim() || chatLoading || !activeRepo) return;

    const query = inputValue.trim();
    setInputValue('');
    setChatLoading(true);

    const repoId = activeRepo.id;
    const history = chatMap[repoId] || [];

    // Append user message immediately
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toISOString()
    };

    const nextMessages = [...history, userMsg];
    setChatMap(prev => ({
      ...prev,
      [repoId]: nextMessages
    }));

    // Placeholder for assistant response while streaming loaded
    const assistantMsgId = `assistant-${Date.now()}`;
    const assistantMsgPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      sources: []
    };

    setChatMap(prev => ({
      ...prev,
      [repoId]: [...nextMessages, assistantMsgPlaceholder]
    }));

    try {
      // Create request payload using last 4 turns of history to prevent token limits
      const chatHistoryForBackend = history
        .slice(-8)
        .filter(m => m.id !== 'welcome')
        .map(m => ({ role: m.role, content: m.content }));

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoId,
          message: query,
          history: chatHistoryForBackend
        })
      });

      if (!response.body) {
        throw new Error('Readable stream not supported.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      
      let streamText = '';
      let citations: SourceCitation[] = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        
        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const eventBlock = buffer.substring(0, boundary).trim();
          buffer = buffer.substring(boundary + 2);
          
          if (eventBlock.startsWith('data: ')) {
            try {
              const dataStr = eventBlock.substring(6);
              const eventParsed = JSON.parse(dataStr);
              
              if (eventParsed.type === 'text') {
                streamText += eventParsed.data;
                // Patch the active text stream continuously
                setChatMap(prev => {
                  const currentList = prev[repoId] || [];
                  return {
                    ...prev,
                    [repoId]: currentList.map(m => 
                      m.id === assistantMsgId ? { ...m, content: streamText } : m
                    )
                  };
                });
              } else if (eventParsed.type === 'citations') {
                citations = eventParsed.data;
                // Patch citations immediately
                setChatMap(prev => {
                  const currentList = prev[repoId] || [];
                  return {
                    ...prev,
                    [repoId]: currentList.map(m => 
                      m.id === assistantMsgId ? { ...m, sources: citations } : m
                    )
                  };
                });
              } else if (eventParsed.type === 'error') {
                streamText += `\n\n[Error from Server]: ${eventParsed.data}`;
                setChatMap(prev => {
                  const currentList = prev[repoId] || [];
                  return {
                    ...prev,
                    [repoId]: currentList.map(m => 
                      m.id === assistantMsgId ? { ...m, content: streamText } : m
                    )
                  };
                });
              }
            } catch (err) {
              // JSON parse block bypass
            }
          }
          boundary = buffer.indexOf('\n\n');
        }
      }
    } catch (err: any) {
      console.error('Streaming crash:', err);
      setChatMap(prev => {
        const currentList = prev[repoId] || [];
        return {
          ...prev,
          [repoId]: currentList.map(m => 
            m.id === assistantMsgId 
              ? { ...m, content: `${m.content}\n\n[RAG Stream Interrupted]: ${err.message || 'Check network connection.'}` } 
              : m
          )
        };
      });
    } finally {
      setChatLoading(false);
    }
  };

  const handleAskQuickQuery = (queryText: string) => {
    setInputValue(queryText);
    setTimeout(() => handleSendMessage(), 100);
  };

  const handleExportDocumentation = (format: 'markdown' | 'text') => {
    if (!activeRepo) return;
    const activeMessages = chatMap[activeRepo.id] || [];

    let markdownContent = `# RepoMind AI • Codebase Documentation & Chat Report\n\n`;
    markdownContent += `## 📦 Repository Metadata\n`;
    markdownContent += `- **Repository:** [${activeRepo.owner}/${activeRepo.name}](${activeRepo.url})\n`;
    markdownContent += `- **Primary Language:** ${activeRepo.language}\n`;
    markdownContent += `- **Files Indexed:** ${activeRepo.fileCount} files\n`;
    markdownContent += `- **Total Code Lines:** ${activeRepo.totalLines.toLocaleString()} lines\n`;
    markdownContent += `- **Report Generated On:** ${new Date().toLocaleString()}\n\n`;
    markdownContent += `--- \n\n`;

    markdownContent += `## 🏗️ Project Architecture Map\n\n`;
    markdownContent += `${activeRepo.summary}\n\n`;
    markdownContent += `--- \n\n`;

    markdownContent += `## 📋 Onboarding Checklist & AI Interactive Key Advice\n\n`;
    markdownContent += `${activeRepo.recommendedReadme}\n\n`;
    markdownContent += `--- \n\n`;

    markdownContent += `## 💬 Active Conversation Chat History\n\n`;

    if (activeMessages.length === 0 || (activeMessages.length === 1 && activeMessages[0].id === 'welcome')) {
      markdownContent += `*No active queries logged in this session.*\n`;
    } else {
      activeMessages.forEach((msg) => {
        if (msg.id === 'welcome') return;
        const roleHeader = msg.role === 'user' ? '👤 **Developer Query**' : '🤖 **RepoMind AI Response**';
        markdownContent += `### ${roleHeader}\n\n${msg.content}\n\n`;

        if (msg.sources && msg.sources.length > 0) {
          markdownContent += `**Retrieved Sources cited:**\n`;
          msg.sources.forEach((s) => {
            markdownContent += `- \`${s.path}\` (Lines ${s.lineStart}-${s.lineEnd}) with similarity relevance ${Math.round(s.score * 100)}%\n`;
          });
          markdownContent += `\n`;
        }
        markdownContent += `--- \n\n`;
      });
    }

    markdownContent += `\n*Report compiled by RepoMind AI.*`;

    // Download triggered as blob
    const fileName = `repomind_report_${activeRepo.owner}_${activeRepo.name}.${format === 'markdown' ? 'md' : 'txt'}`;
    const fileBlob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8' });
    const fileUrl = URL.createObjectURL(fileBlob);
    
    const docLink = document.createElement('a');
    docLink.href = fileUrl;
    docLink.download = fileName;
    document.body.appendChild(docLink);
    docLink.click();
    
    // Cleanup
    document.body.removeChild(docLink);
    URL.revokeObjectURL(fileUrl);
  };

  // Custom component-renderer mappings for elegant Markdown presentation
  const markdownSubComponents = {
    h1: ({ children }: any) => <h1 className="text-sm font-bold text-zinc-100 border-b border-zinc-800/80 pb-1.5 mt-5 mb-2">{children}</h1>,
    h2: ({ children }: any) => <h2 className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mt-4 mb-2">{children}</h2>,
    h3: ({ children }: any) => <h3 className="text-xs font-semibold text-zinc-200 mt-3 mb-1">{children}</h3>,
    p: ({ children }: any) => <p className="mb-2 text-zinc-300 leading-relaxed text-xs">{children}</p>,
    code: ({ children, className }: any) => {
      const isInline = !className;
      return isInline ? (
        <code className="bg-zinc-800 text-indigo-300 px-1 py-0.5 rounded font-mono text-[11px] font-medium">{children}</code>
      ) : (
        <pre className="bg-zinc-950 p-3 rounded-lg border border-zinc-800/60 font-mono text-[10px] text-emerald-400 overflow-x-auto my-3 leading-normal custom-scrollbar select-all">
          {children}
        </pre>
      );
    },
    ul: ({ children }: any) => <ul className="list-disc pl-4 mb-2 space-y-1 text-zinc-300 text-xs">{children}</ul>,
    ol: ({ children }: any) => <ol className="list-decimal pl-4 mb-2 space-y-1 text-zinc-300 text-xs">{children}</ol>,
    li: ({ children }: any) => <li className="text-zinc-300 mb-0.5">{children}</li>,
    a: ({ href, children }: any) => (
      <a href={href} target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline inline-flex items-center gap-0.5">
        {children}
      </a>
    )
  };

  if (view === 'landing') {
    return (
      <LandingPage
        repositories={repositories}
        onSelectRepo={handleSelectRepo}
        onSubmitUrl={handleIndexRepo}
        isLoading={loading}
        errorMsg={errorMsg}
      />
    );
  }

  const activeMessages = activeRepo ? chatMap[activeRepo.id] || [] : [];

  return (
    <div className="flex flex-col h-screen text-zinc-100 bg-zinc-950 overflow-hidden font-sans">
      {/* Indexing splash screen for pending repos */}
      {loading && (
        <div className="fixed inset-0 bg-zinc-950/90 backdrop-blur-md flex flex-col justify-center items-center z-50">
          <div className="relative w-16 h-16 mb-4">
            <div className="absolute inset-0 rounded-full border-4 border-indigo-500/20" />
            <div className="absolute inset-0 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
            <Sparkles className="w-6 h-6 text-indigo-400 absolute inset-0 m-auto animate-pulse" />
          </div>
          <h2 className="text-md font-bold tracking-tight">Compiling Local Semantic Vector Space</h2>
          {indexingLog && <p className="text-xs text-zinc-400 mt-2 font-mono text-center max-w-sm">{indexingLog}</p>}
        </div>
      )}

      {/* Top dashboard header bar */}
      <header className="h-14 bg-zinc-900/40 border-b border-zinc-800/80 px-4 flex items-center justify-between shrink-0 backdrop-blur-md relative z-10">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setView('landing')}
            className="flex items-center gap-1.5 px-2 bg-zinc-900 border border-zinc-800 py-1.5 rounded-md hover:bg-zinc-800 text-zinc-400 hover:text-white text-xs transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Portal</span>
          </button>
          
          <div className="h-4 w-px bg-zinc-800" />

          {activeRepo && (
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-indigo-400 font-semibold">{activeRepo.owner}</span>
              <span className="text-zinc-500">/</span>
              <span className="font-mono text-xs text-zinc-100 font-semibold">{activeRepo.name}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold shrink-0 uppercase tracking-wider">
                ● RAG Active
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeRepo && (
            <div className="flex items-center gap-3">
              <div className="bg-zinc-900 border border-zinc-800/60 font-mono text-[10px] text-zinc-500 py-1 px-2.5 rounded-sm flex items-center gap-2 text-right hidden sm:flex">
                <span>{activeRepo.fileCount} Files</span>
                <span>•</span>
                <span>{activeRepo.totalLines.toLocaleString()} Lines</span>
              </div>

              {/* Export Document Menu Dropdown */}
              <div className="relative group">
                <button 
                  id="export-doc-btn"
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 text-xs font-semibold rounded-md transition-all cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Export Report</span>
                </button>
                
                <div className="absolute right-0 mt-1 w-48 bg-zinc-900 border border-zinc-800 rounded-lg shadow-xl py-1 hidden group-hover:block hover:block z-50 text-xs text-zinc-300">
                  <button
                    id="export-md-btn"
                    onClick={() => handleExportDocumentation('markdown')}
                    className="w-full text-left px-4 py-2 hover:bg-zinc-850 hover:text-white transition-colors flex items-center gap-2 font-mono text-[11px] cursor-pointer"
                  >
                    <span>📄 Download Markdown (.md)</span>
                  </button>
                  <button
                    id="export-txt-btn"
                    onClick={() => handleExportDocumentation('text')}
                    className="w-full text-left px-4 py-2 hover:bg-zinc-850 hover:text-white transition-colors flex items-center gap-2 font-mono text-[11px] cursor-pointer"
                  >
                    <span>📝 Download Text (.txt)</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Master dual pane workspace */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left repo explorer sidebar */}
        <aside className="w-80 border-r border-zinc-800/70 bg-zinc-900/10 shrink-0 flex flex-col justify-between overflow-hidden">
          
          {/* Tab lists */}
          <div className="flex border-b border-zinc-800 shrink-0">
            <button
              onClick={() => setActiveTab('architecture')}
              className={`flex-1 py-2.5 text-center text-xs font-medium border-b-2 transition-colors ${
                activeTab === 'architecture'
                  ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('files')}
              className={`flex-1 py-2.5 text-center text-xs font-medium border-b-2 transition-colors ${
                activeTab === 'files'
                  ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Files
            </button>
            <button
              onClick={() => setActiveTab('checklist')}
              className={`flex-1 py-2.5 text-center text-xs font-medium border-b-2 transition-colors ${
                activeTab === 'checklist'
                  ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              AI Readme
            </button>
          </div>

          {/* Active Tab contents */}
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            {activeTab === 'files' && fileTree && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">File Explorer</span>
                  <span className="text-[10px] text-zinc-500 font-mono">Collapsible Tree</span>
                </div>
                <FileTree
                  node={fileTree}
                  onFileSelect={(filePath) => handleAskQuickQuery(`Explain the design and purpose of the file \`${filePath}\``)}
                />
              </div>
            )}

            {activeTab === 'architecture' && activeRepo && (
              <div className="space-y-4 select-text">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 uppercase tracking-wider pb-1 border-b border-zinc-800">
                  <Code2 className="w-3.5 h-3.5 text-purple-400" />
                  <span>Architecture Map</span>
                </div>

                <div className="markdown-body">
                  <Markdown components={markdownSubComponents}>
                    {activeRepo.summary}
                  </Markdown>
                </div>
              </div>
            )}

            {activeTab === 'checklist' && activeRepo && (
              <div className="space-y-4 select-text">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 uppercase tracking-wider pb-1 border-b border-zinc-800">
                  <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                  <span>AI Interactive Onboarding</span>
                </div>

                <div className="markdown-body">
                  <Markdown components={markdownSubComponents}>
                    {activeRepo.recommendedReadme}
                  </Markdown>
                </div>
              </div>
            )}
          </div>

          {/* Bottom attribution block */}
          <div className="p-3 bg-zinc-950/40 border-t border-zinc-800 font-mono text-[9px] text-zinc-600 flex justify-between tracking-wide select-none">
            <span>RAG COGNITION ENGINE</span>
            <span>GOOGLE GEMINI-3.5</span>
          </div>
        </aside>

        {/* Right active chat layout view container */}
        <main className="flex-1 flex flex-col bg-zinc-950 overflow-hidden relative">
          
          {/* Chat Messages Log */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar select-text">
            {activeMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-4xl ${
                  msg.role === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'
                }`}
              >
                {/* ID Avatar Badge icon representation */}
                <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs border uppercase shrink-0 select-none ${
                  msg.role === 'user'
                    ? 'bg-zinc-800 border-zinc-700 text-zinc-300'
                    : 'bg-indigo-950/50 border-indigo-500/20 text-indigo-400'
                }`}>
                  {msg.role === 'user' ? 'U' : 'AI'}
                </span>

                <div className={`p-4.5 rounded-lg border max-w-5xl text-wrap break-words leading-relaxed shadow-xs ${
                  msg.role === 'user'
                    ? 'bg-zinc-900 border-zinc-800 text-zinc-100 font-medium rounded-tr-none'
                    : 'bg-zinc-900/30 border-zinc-900/80 text-zinc-300 rounded-tl-none relative overflow-hidden'
                }`}>
                  {/* Subtle top decoration badge for AI replies */}
                  {msg.role === 'assistant' && msg.id !== 'welcome' && (
                    <div className="flex items-center gap-1.5 text-[9px] font-bold text-indigo-400/70 border border-indigo-500/10 rounded-full w-fit px-2.5 py-0.5 mb-3 uppercase tracking-wider bg-indigo-950/20">
                      <Activity className="w-3 h-3" />
                      <span>Retrieved RAG Grounding</span>
                    </div>
                  )}

                  {/* Message Markdown output */}
                  <div className="markdown-body select-text">
                    <Markdown components={markdownSubComponents}>
                      {msg.content}
                    </Markdown>
                  </div>

                  {/* Similarity search sources display section */}
                  {msg.sources && msg.sources.length > 0 && (
                    <SourceCitations citations={msg.sources} />
                  )}
                </div>
              </div>
            ))}

            {/* Micro chat loaders */}
            {chatLoading && (
              <div className="flex gap-3 mr-auto">
                <span className="w-7 h-7 rounded-full bg-indigo-950/50 border border-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs shrink-0 select-none">
                  AI
                </span>
                <div className="bg-zinc-900/30 border border-zinc-900/80 p-4 rounded-lg rounded-tl-none text-zinc-400 text-xs flex items-center gap-2">
                  <div className="flex space-x-1 items-center">
                    <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="font-mono text-[10px] text-zinc-500">Querying vector index & assembling answer context...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick guide helper suggestion list */}
          {activeMessages.length === 1 && !chatLoading && (
            <div className="px-5 pb-2 shrink-0 max-w-4xl mx-auto w-full">
              <span className="text-[10px] font-bold text-zinc-600 block uppercase tracking-wider mb-2 font-mono">Suggested Conversations</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <button
                  onClick={() => handleAskQuickQuery('What is the high-level architecture and folder organization of this project?')}
                  className="bg-zinc-900/50 border border-zinc-900 text-zinc-300 hover:border-indigo-500/40 hover:bg-zinc-900/80 hover:text-indigo-400 p-2.5 rounded text-left transition-colors font-sans truncate"
                >
                  🚀 Explain high-level project architecture & folder layout.
                </button>
                <button
                  onClick={() => handleAskQuickQuery('Can you detail the core files, controllers, and routing pathways of this codebase?')}
                  className="bg-zinc-900/50 border border-zinc-900 text-zinc-300 hover:border-indigo-500/40 hover:bg-zinc-900/80 hover:text-indigo-400 p-2.5 rounded text-left transition-colors font-sans truncate"
                >
                  📡 Locate the entry routing pathways & controllers.
                </button>
                <button
                  onClick={() => handleAskQuickQuery('What are the main third-party dependencies, config files, and build specs?')}
                  className="bg-zinc-900/50 border border-zinc-900 text-zinc-300 hover:border-indigo-500/40 hover:bg-zinc-900/80 hover:text-indigo-400 p-2.5 rounded text-left transition-colors font-sans truncate"
                >
                  📦 Audit dependencies, configs and package managers.
                </button>
                <button
                  onClick={() => handleAskQuickQuery('Generate a comprehensive onboarding checklist for a brand new developer.')}
                  className="bg-zinc-900/50 border border-zinc-900 text-zinc-300 hover:border-indigo-500/40 hover:bg-zinc-900/80 hover:text-indigo-400 p-2.5 rounded text-left transition-colors font-sans truncate"
                >
                  📋 Write a step-by-step onboarding developer outline.
                </button>
              </div>
            </div>
          )}

          {/* Bottom Chat Message Input box */}
          <div className="p-4 bg-zinc-900/20 border-t border-zinc-900 shrink-0 relative z-10 backdrop-blur-sm">
            <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto flex gap-2 relative">
              <input
                type="text"
                disabled={chatLoading}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask about architecture, functions, files, or configs..."
                className="flex-1 bg-zinc-950 border border-zinc-850 rounded-lg p-3 px-4 text-xs placeholder-zinc-500 text-zinc-100 focus:outline-hidden focus:ring-1 focus:ring-indigo-500/80 focus:border-indigo-500/80 transition-all font-sans pr-12"
              />
              <button
                type="submit"
                disabled={chatLoading || !inputValue.trim()}
                className="absolute right-2 top-2 p-1.5 rounded-md bg-indigo-500 hover:bg-indigo-600 disabled:opacity-30 disabled:hover:bg-indigo-500 text-white transition-all shadow-[0_0_10px_rgba(99,102,241,0.2)] shrink-0 flex items-center justify-center"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

        </main>
      </div>
    </div>
  );
}
