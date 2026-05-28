import { exec } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { FileNode } from '../src/types.js';

// Parsers for various formats of GitHub URLs
export function parseGitHubUrl(urlStr: string): { owner: string; name: string } | null {
  try {
    let cleanUrl = urlStr.trim();
    if (cleanUrl.endsWith('.git')) {
      cleanUrl = cleanUrl.substring(0, cleanUrl.length - 4);
    }

    // RegEx patterns
    // 1. Full HTTPS: https://github.com/owner/name
    // 2. SSH: git@github.com:owner/name
    // 3. Short format: owner/name
    const httpsPattern = /github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)/;
    const sshPattern = /git@github\.com:([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)/;
    const shortPattern = /^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/;

    let match = cleanUrl.match(httpsPattern);
    if (match) return { owner: match[1], name: match[2] };

    match = cleanUrl.match(sshPattern);
    if (match) return { owner: match[1], name: match[2] };

    match = cleanUrl.match(shortPattern);
    if (match) return { owner: match[1], name: match[2] };

    return null;
  } catch (err) {
    return null;
  }
}

// Shallow clone a git repository to a local folder
export function cloneRepo(url: string, targetDir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Escape string slightly to avoid basic injections
    const safeUrl = url.replace(/[^a-zA-Z0-9_:./-]/g, '');
    const cmd = `git clone --depth 1 ${safeUrl} "${targetDir}"`;

    exec(cmd, { timeout: 60000 }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(`Failed to clone repository: ${stderr || error.message}`));
      } else {
        resolve();
      }
    });
  });
}

// Ext-to-Language map with standard program extensions
const SUPPORTED_EXTENSIONS = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
  '.py',
  '.go',
  '.rs',
  '.java',
  '.cpp', '.c', '.h', '.hpp',
  '.cs',
  '.sh', '.bash',
  '.md', '.txt',
  '.json', '.yaml', '.yml', '.toml', '.xml',
  '.css', '.html', '.config'
]);

const EXCLUDE_DIRS = new Set([
  'node_modules',
  '.git',
  '.github',
  'dist',
  'build',
  '.next',
  '.output',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'venv',
  '.env',
  '__pycache__',
  'target'
]);

const MAX_FILE_SIZE_BYTES = 300 * 1024; // 300 KB max size to prevent memory bloat

export interface ScannedFile {
  relativePath: string;
  fullPath: string;
  content: string;
  size: number;
}

// Recursively scans cloned repo for supported code files
export async function scanDirectory(
  currentDir: string,
  baseDir: string = currentDir
): Promise<ScannedFile[]> {
  const results: ScannedFile[] = [];
  const entries = await fs.readdir(currentDir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relativePath = path.relative(baseDir, fullPath);

    if (entry.isDirectory()) {
      if (EXCLUDE_DIRS.has(entry.name)) {
        continue;
      }
      const dirFiles = await scanDirectory(fullPath, baseDir);
      results.push(...dirFiles);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      // Skip if not supported extension or looks like lock/image
      if (!SUPPORTED_EXTENSIONS.has(ext)) {
        continue;
      }

      try {
        const stats = await fs.stat(fullPath);
        if (stats.size > MAX_FILE_SIZE_BYTES) {
          continue; // Too big, skip
        }

        const content = await fs.readFile(fullPath, 'utf-8');
        // Simple heuristic to check if file is likely binary
        if (content.includes('\u0000')) {
          continue;
        }

        results.push({
          relativePath: relativePath.replace(/\\/g, '/'), // Force Unix slash for web
          fullPath,
          content,
          size: stats.size
        });
      } catch (err) {
        // Skip unreadable files silently
      }
    }
  }

  return results;
}

// Map extensions to human languages
export function getLanguage(ext: string): string {
  const mapping: Record<string, string> = {
    '.js': 'JavaScript',
    '.jsx': 'React JS',
    '.ts': 'TypeScript',
    '.tsx': 'React TS',
    '.py': 'Python',
    '.go': 'Go',
    '.rs': 'Rust',
    '.java': 'Java',
    '.cpp': 'C++',
    '.c': 'C',
    '.h': 'Header',
    '.cs': 'C#',
    '.sh': 'Shell Script',
    '.bash': 'Shell Script',
    '.md': 'Markdown',
    '.json': 'JSON',
    '.yaml': 'YAML',
    '.yml': 'YAML',
    '.toml': 'TOML',
    '.css': 'CSS',
    '.html': 'HTML'
  };
  return mapping[ext] || 'Text';
}

// Build a structured FileNode hierarchy from a flat list of subfolders
export function buildFileTree(files: { relativePath: string; size: number }[]): FileNode {
  const root: FileNode = {
    name: 'root',
    path: '',
    type: 'directory',
    children: []
  };

  for (const file of files) {
    const parts = file.relativePath.split('/');
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLast = i === parts.length - 1;
      const currentPath = parts.slice(0, i + 1).join('/');

      if (!current.children) {
        current.children = [];
      }

      let child = current.children.find(c => c.name === part);

      if (!child) {
        const ext = path.extname(part).toLowerCase();
        child = {
          name: part,
          path: currentPath,
          type: isLast ? 'file' : 'directory',
          size: isLast ? file.size : undefined,
          language: isLast ? getLanguage(ext) : undefined,
          children: isLast ? undefined : []
        };
        current.children.push(child);
      }

      current = child;
    }
  }

  // Sort directories first, then files alphabetically
  const sortNodes = (node: FileNode) => {
    if (node.children) {
      node.children.sort((a, b) => {
        if (a.type !== b.type) {
          return a.type === 'directory' ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
      node.children.forEach(sortNodes);
    }
  };

  sortNodes(root);
  return root;
}

// Safely delete a temporary directory recursively
export async function cleanUpFolder(dir: string): Promise<void> {
  try {
    await fs.rm(dir, { recursive: true, force: true });
  } catch (err) {
    console.error(`Failed to cleanup temp folder ${dir}:`, err);
  }
}
