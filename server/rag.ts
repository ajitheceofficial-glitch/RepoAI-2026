import { GoogleGenAI } from '@google/genai';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { RepositoryMetadata, FileNode, SourceCitation } from '../src/types.js';

// Setup Gemini API client
const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({
  apiKey: apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

export interface ChunkEntry {
  id: string;   // Unique ID
  path: string; // File path
  text: string; // Code chunk
  lineStart: number;
  lineEnd: number;
  vector: number[];
}

export interface IndexedRepository {
  metadata: RepositoryMetadata;
  fileTree: FileNode;
  files: string[];
  chunks: ChunkEntry[];
}

// Global in-memory cache for loaded indices
const GLOBAL_REPOS = new Map<string, IndexedRepository>();
const CACHE_FILE_PATH = path.join(os.tmpdir(), 'repomind_rag_cache.json');

// Helper to save current index map to disk cache
async function saveCacheToDisk() {
  try {
    const data: Record<string, IndexedRepository> = {};
    for (const [key, value] of GLOBAL_REPOS.entries()) {
      data[key] = value;
    }
    await fs.writeFile(CACHE_FILE_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save indices to disk cache:', err);
  }
}

// Helper to load indexes from disk cache on startup
export async function loadCacheFromDisk() {
  try {
    const exists = await fs.access(CACHE_FILE_PATH).then(() => true).catch(() => false);
    if (!exists) return;

    const content = await fs.readFile(CACHE_FILE_PATH, 'utf-8');
    const data = JSON.parse(content) as Record<string, IndexedRepository>;
    for (const [key, value] of Object.entries(data)) {
      GLOBAL_REPOS.set(key, value);
    }
    console.log(`Successfully restored ${GLOBAL_REPOS.size} indexed repositories from cache.`);
  } catch (err) {
    console.log('No cache found or failed to restore cache (silent skip):');
  }
}

export function getRepository(repoId: string): IndexedRepository | undefined {
  return GLOBAL_REPOS.get(repoId);
}

export function getAllRepositories(): RepositoryMetadata[] {
  return Array.from(GLOBAL_REPOS.values()).map(r => r.metadata);
}

// Helper: Custom implementation of recursive chunking optimized for code
export function chunkCodeFile(filePath: string, content: string, chunkSize: number = 1000, chunkOverlap: number = 200): Omit<ChunkEntry, 'id' | 'vector'>[] {
  const lines = content.split('\n');
  const chunks: Omit<ChunkEntry, 'id' | 'vector'>[] = [];

  let currentChunkLines: string[] = [];
  let currentWordCount = 0;
  let startLineNum = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    currentChunkLines.push(line);
    currentWordCount += line.length + 1; // Accouting for newline

    if (currentWordCount >= chunkSize) {
      const endLineNum = i + 1;
      const text = currentChunkLines.join('\n');
      
      chunks.push({
        path: filePath,
        text,
        lineStart: startLineNum,
        lineEnd: endLineNum
      });

      // Keep overlap using line heuristic (last 6 lines or ~200 chars)
      const overlapLineCount = Math.min(6, currentChunkLines.length);
      currentChunkLines = currentChunkLines.slice(currentChunkLines.length - overlapLineCount);
      startLineNum = endLineNum - overlapLineCount + 1;
      currentWordCount = currentChunkLines.join('\n').length;
    }
  }

  // Flush remaining text
  if (currentChunkLines.length > 0) {
    const text = currentChunkLines.join('\n');
    if (text.trim().length > 5) { // Skip empty/tiny trailing code
      chunks.push({
        path: filePath,
        text,
        lineStart: startLineNum,
        lineEnd: lines.length
      });
    }
  }

  return chunks;
}

// Compute single or batch embeddings using 'gemini-embedding-2-preview'
async function generateEmbedding(text: string): Promise<number[]> {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not defined in system environment.');
  }

  const response = await ai.models.embedContent({
    model: 'gemini-embedding-2-preview',
    contents: text,
  });

  const resp = response as any;
  const values = resp.embeddings?.[0]?.values || resp.embedding?.values || resp.embeddings?.values;

  if (!values) {
    throw new Error('Failed to fetch embedding from Gemini.');
  }

  return values;
}

// Parallelized batch generator with throttling concurrency control
async function batchEmbedChunks(
  rawChunks: Omit<ChunkEntry, 'id' | 'vector'>[],
  concurrencyLimit = 10
): Promise<ChunkEntry[]> {
  const chunks: ChunkEntry[] = [];
  let index = 0;

  async function worker() {
    while (index < rawChunks.length) {
      const currentIndex = index++;
      const raw = rawChunks[currentIndex];
      try {
        // Embed content
        const vector = await generateEmbedding(raw.text);
        chunks.push({
          id: `${raw.path}-[${raw.lineStart}-${raw.lineEnd}]`,
          path: raw.path,
          text: raw.text,
          lineStart: raw.lineStart,
          lineEnd: raw.lineEnd,
          vector
        });
      } catch (err) {
        console.error(`Error embedding chunk from ${raw.path}:`, err);
        // Fallback mock zero-vector or just omit chunk to prevent failure
      }
    }
  }

  // Fire up worker pool
  const workers = Array.from({ length: Math.min(concurrencyLimit, rawChunks.length) }, worker);
  await Promise.all(workers);

  return chunks;
}

// Normalizes vector values for cosine calculation
function cosineSimilarity(v1: number[], v2: number[]): number {
  if (v1.length !== v2.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < v1.length; i++) {
    dotProduct += v1[i] * v2[i];
    normA += v1[i] * v1[i];
    normB += v2[i] * v2[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Index a repository fully: chunk code, embed, analyze stats, run summary
export async function indexRepository(
  repoUrl: string,
  owner: string,
  name: string,
  scannedFiles: { relativePath: string; content: string; size: number }[],
  fileTree: FileNode
): Promise<RepositoryMetadata> {
  const repoId = `${owner}/${name}`.toLowerCase();
  console.log(`Indexing codebase for ${repoId} (${scannedFiles.length} files)...`);

  // 1. Core Chunks
  const rawChunks: Omit<ChunkEntry, 'id' | 'vector'>[] = [];
  let totalLines = 0;

  for (const file of scannedFiles) {
    const fileLines = file.content.split('\n').length;
    totalLines += fileLines;

    const fileChunks = chunkCodeFile(file.relativePath, file.content);
    rawChunks.push(...fileChunks);
  }

  console.log(`Generated ${rawChunks.length} logical chunks. Acquiring semantic embeddings...`);

  // 2. Call batch embedding (rate-limiting dynamically)
  const chunks = await batchEmbedChunks(rawChunks, 8);

  console.log(`Successfully embedded ${chunks.length} chunks.`);

  // 3. Generate architectural / high-level summary
  // Provide full scanned file listings and fileTree structure to let the LLM map the directory perfectly
  const fileSummaryPrompt = `
You are analyzing the structure of a public GitHub repository called "${owner}/${name}".
The repository has ${scannedFiles.length} code/documentation files and ${totalLines} total lines of code.

Here is a list of all indexed files and folders in this codebase:
${scannedFiles.map(f => `- ${f.relativePath}`).slice(0, 50).join('\n')}
${scannedFiles.length > 50 ? `...and ${scannedFiles.length - 50} other files.` : ''}

Please write a highly polished, developer-friendly architectural overview and technology stack analysis of this repository. Include:
1. **Core Technologies**: A list of the primary languages, frameworks, databases, package configurations, or dependencies detected (based on build files, package.json, extensions, etc.).
2. **Project Architecture**: Explain how the project is organized (e.g., MVC, Layered Frontend, Frontend/Backend split, Monolith) and what the key folders do.
3. **Key Components**: Document 3 to 5 critical paths or primary files (e.g., routing controllers, auth middlewares, main entry points) and summarize their purpose.
4. **Getting Started Snapshot**: A highly descriptive 2-line summary explaining what code files a developer should inspect first to understand the control flow.

Format your response as a professional startup dashboard summary using pristine Markdown syntax. Avoid generic templates.
  `;

  let repoSummary = 'No summary generated.';
  let recommendedReadme = 'No readme advice.';

  try {
    const summaryResponse = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: fileSummaryPrompt,
    });
    repoSummary = summaryResponse.text || repoSummary;

    // Generate AI Recommended Readme suggestions
    const readmePrompt = `
Given the codebase for "${owner}/${name}" with overview:
${repoSummary}

Write an "Onboarding Checklist & Interactive AI README" section. Format as standard beautiful Markdown including clean code blocks. This will serve as an AI-powered onboarding booster for developers.
    `;
    const readmeResponse = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: readmePrompt,
    });
    recommendedReadme = readmeResponse.text || recommendedReadme;

  } catch (err) {
    console.error('Failed to generate AI repo summary:', err);
  }

  const metadata: RepositoryMetadata = {
    id: repoId,
    url: repoUrl,
    owner,
    name,
    description: `A repository indexing project code for semantic explanations and onboarding chat.`,
    stars: 0, // Mocked or can fetch from github API if we had direct tokens, but safe mock is perfectly fine!
    forks: 0,
    language: scannedFiles.length > 0 ? getPrimaryLanguage(scannedFiles.map(f => f.relativePath)) : 'Unknown',
    indexedAt: new Date().toISOString(),
    fileCount: scannedFiles.length,
    totalLines,
    summary: repoSummary,
    recommendedReadme
  };

  GLOBAL_REPOS.set(repoId, {
    metadata,
    fileTree,
    files: scannedFiles.map(f => f.relativePath),
    chunks
  });

  // Persist cache to disk
  await saveCacheToDisk();

  return metadata;
}

// Intelligent heuristic to extract the primary programming language from scanned files
function getPrimaryLanguage(files: string[]): string {
  const counts: Record<string, number> = {};
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (['.ts', '.tsx'].includes(ext)) counts['TypeScript'] = (counts['TypeScript'] || 0) + 1;
    else if (['.js', '.jsx'].includes(ext)) counts['JavaScript'] = (counts['JavaScript'] || 0) + 1;
    else if (['.py'].includes(ext)) counts['Python'] = (counts['Python'] || 0) + 1;
    else if (['.go'].includes(ext)) counts['Go'] = (counts['Go'] || 0) + 1;
    else if (['.rs'].includes(ext)) counts['Rust'] = (counts['Rust'] || 0) + 1;
    else if (['.java'].includes(ext)) counts['Java'] = (counts['Java'] || 0) + 1;
    else if (['.cpp', '.hpp', '.c', '.h'].includes(ext)) counts['C/C++'] = (counts['C/C++'] || 0) + 1;
    else if (['.sh', '.bash'].includes(ext)) counts['Shell'] = (counts['Shell'] || 0) + 1;
    else if (['.cs'].includes(ext)) counts['C#'] = (counts['C#'] || 0) + 1;
  }

  let topLang = 'TypeScript';
  let maxCount = 0;
  for (const [lang, count] of Object.entries(counts)) {
    if (count > maxCount) {
      maxCount = count;
      topLang = lang;
    }
  }
  return topLang;
}

// Perform Vector Semantic Search on chunks
export async function querySimilarity(
  repoId: string,
  query: string,
  topK = 5
): Promise<{ chunk: ChunkEntry; score: number }[]> {
  const repo = getRepository(repoId);
  if (!repo || repo.chunks.length === 0) return [];

  // Generate embedding for query
  const queryVector = await generateEmbedding(query);

  const scored = repo.chunks.map(chunk => {
    const score = cosineSimilarity(queryVector, chunk.vector);
    return { chunk, score };
  });

  // Sort and pick top results
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

// Execute RAG Streaming response using Gemini Content Stream
export async function streamRAGExplainer(
  repoId: string,
  query: string,
  history: { role: 'user' | 'assistant'; content: string }[],
  onChunk: (text: string, citations?: SourceCitation[]) => void
): Promise<void> {
  const repo = getRepository(repoId);
  if (!repo) {
    onChunk('Repository is not indexed yet.');
    return;
  }

  // 1. Semantic retrieval
  const topResults = await querySimilarity(repoId, query, 5);
  const citations: SourceCitation[] = topResults.map(r => ({
    path: r.chunk.path,
    snippet: r.chunk.text,
    score: parseFloat(r.score.toFixed(3)),
    lineStart: r.chunk.lineStart,
    lineEnd: r.chunk.lineEnd
  }));

  // Limit background contexts
  const contextBlock = topResults
    .map(r => `--- FILE SOURCE: ${r.chunk.path} (Lines ${r.chunk.lineStart}-${r.chunk.lineEnd}, Similarity: ${(r.score * 100).toFixed(1)}%) ---\n${r.chunk.text}`)
    .join('\n\n');

  // Load system directions
  const systemInstruction = `
You are "RepoMind AI", an elite AI-powered RAG SaaS engineering assistant styled similarly to Linear and Vercel's tech design.
Your task is to answer inquiries regarding the repository "${repo.metadata.owner}/${repo.metadata.name}" in a precise, professional, and technical manner.

You have access to highly relevant retrieved files/snippets corresponding to the user's question:
${contextBlock}

GUIDELINES:
1. Focus strictly on answering the query using the context code, but bring in your extensive expert knowledge of software patterns if needed to fill in gaps.
2. In your answer, refer to specific file paths, functions, variables, and designs present in the source files. Format file names inside backticks (e.g., \`server.ts\`).
3. Offer concrete code examples alongside written explanations to help onboarding developers. Customize code syntax perfectly depending on language.
4. Try to group your breakdown with clean structure, bullet points, and neat typography.
  `;

  // Standardize the conversation history mapped to GoogleGenAI scheme
  const messagesPattern: any[] = [];
  
  // Format history
  for (const item of history) {
    messagesPattern.push({
      role: item.role === 'user' ? 'user' : 'model',
      parts: [{ text: item.content }]
    });
  }

  // Push user's leading message
  messagesPattern.push({
    role: 'user',
    parts: [{ text: query }]
  });

  try {
    // Generate stream from Gemini LLM
    const stream = await ai.models.generateContentStream({
      model: 'gemini-3.5-flash',
      contents: messagesPattern,
      config: {
        systemInstruction,
        temperature: 0.2
      }
    });

    // Provide citation context immediately so the client can show citations while streaming!
    onChunk('', citations);

    for await (const chunk of stream) {
      if (chunk.text) {
        onChunk(chunk.text);
      }
    }
  } catch (err: any) {
    console.error('Error generating streaming response from Gemini:', err);
    onChunk(`\n\n[Error from Gemini API]: ${err.message || err}. Please try again later.`);
  }
}
