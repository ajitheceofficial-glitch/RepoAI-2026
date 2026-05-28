export interface RepositoryMetadata {
  id: string;
  url: string;
  owner: string;
  name: string;
  description: string;
  stars: number;
  forks: number;
  language: string;
  indexedAt: string;
  fileCount: number;
  totalLines: number;
  summary: string;
  recommendedReadme?: string;
}

export interface FileNode {
  name: string;
  path: string; // Relative path from repo root
  type: 'file' | 'directory';
  size?: number;
  language?: string;
  children?: FileNode[];
}

export interface SourceCitation {
  path: string;
  snippet: string;
  score: number;
  lineStart: number;
  lineEnd: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sources?: SourceCitation[];
}

export interface IndexResponse {
  success: boolean;
  repoId: string;
  metadata: RepositoryMetadata;
  fileTree: FileNode;
}

export interface RepoDetailsResponse {
  metadata: RepositoryMetadata;
  fileTree: FileNode;
  files: string[];
}
