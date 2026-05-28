import express from 'express';
import path from 'path';
import os from 'os';
import { createServer as createViteServer } from 'vite';
import { parseGitHubUrl, cloneRepo, scanDirectory, buildFileTree, cleanUpFolder } from './server/git.js';
import { indexRepository, streamRAGExplainer, loadCacheFromDisk, getAllRepositories, getRepository } from './server/rag.js';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Restore existing vector database state from cached JSON indices
  await loadCacheFromDisk();

  // API 1: Healthcheck
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', serverTime: new Date().toISOString() });
  });

  // API 2: Get all indexed repositories
  app.get('/api/repositories', (req, res) => {
    try {
      const repos = getAllRepositories();
      res.json({ success: true, repositories: repos });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API 3: Get detailed tree/summary of a single repository
  app.get('/api/repositories/:owner/:name', (req, res) => {
    try {
      const { owner, name } = req.params;
      const id = `${owner}/${name}`.toLowerCase();
      const repo = getRepository(id);

      if (!repo) {
        res.status(404).json({ success: false, error: 'Repository index not found.' });
        return;
      }

      res.json({
        success: true,
        metadata: repo.metadata,
        fileTree: repo.fileTree,
        files: repo.files
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API 4: Main workflow - Clone and Index a public Github repo
  app.post('/api/index-repo', async (req, res) => {
    const { url } = req.body;

    if (!url) {
      res.status(400).json({ success: false, error: 'GitHub URL is required.' });
      return;
    }

    const parsed = parseGitHubUrl(url);
    if (!parsed) {
      res.status(400).json({
        success: false,
        error: 'Invalid GitHub URL. Must be formatted like "https://github.com/owner/name" or "owner/name".'
      });
      return;
    }

    const { owner, name } = parsed;
    const repoId = `${owner}/${name}`.toLowerCase();

    // Check if repository has already been indexed to save embeddings API quota
    const existing = getRepository(repoId);
    if (existing) {
      console.log(`Repository ${repoId} already index in cache. Hooking up immediate response.`);
      res.json({
        success: true,
        isCached: true,
        repoId,
        metadata: existing.metadata,
        fileTree: existing.fileTree
      });
      return;
    }

    // Allocate temporary path to clone repo
    const tempDirName = `repomind_${owner}_${name}_${Date.now()}`;
    const tempPath = path.join(os.tmpdir(), tempDirName);

    try {
      console.log(`Starting index pipeline for: ${url} inside: ${tempPath}`);
      
      // 1. Clone shallow --depth 1
      await cloneRepo(url, tempPath);
      console.log(`Repository cloned successfully to ${tempPath}`);

      // 2. Scan file system
      const scannedFiles = await scanDirectory(tempPath);
      if (scannedFiles.length === 0) {
        throw new Error('No supported code or markdown files found in the repository.');
      }

      // 3. Construct Hierarchy Tree
      const tree = buildFileTree(scannedFiles.map(f => ({
        relativePath: f.relativePath,
        size: f.size
      })));

      // 4. Index via embedding and RAG pipeline
      const metadata = await indexRepository(url, owner, name, scannedFiles, tree);

      res.json({
        success: true,
        isCached: false,
        repoId,
        metadata,
        fileTree: tree
      });
    } catch (err: any) {
      console.error(`Failed indexing pipeline for ${owner}/${name}:`, err);
      res.status(500).json({
        success: false,
        error: err.message || 'An internal error occurred during indexing.'
      });
    } finally {
      // 5. Clean up local files immediately to free space / remain private
      await cleanUpFolder(tempPath);
    }
  });

  // API 5: Semantic chat with SSE streaming response
  app.post('/api/chat', async (req, res) => {
    const { repoId, message, history } = req.body;

    if (!repoId || !message) {
      res.status(400).json({ error: 'repoId and message are required.' });
      return;
    }

    const repo = getRepository(repoId);
    if (!repo) {
      res.status(404).json({ error: 'Selected repository index not found.' });
      return;
    }

    // Set Server-Sent Events headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // Helper to send individual chunk envelopes inside compliant SSE format
    const sendEvent = (type: string, data: any) => {
      res.write(`data: ${JSON.stringify({ type, data })}\n\n`);
    };

    try {
      await streamRAGExplainer(
        repoId,
        message,
        history || [],
        (textChunk, citations) => {
          if (citations) {
            sendEvent('citations', citations);
          }
          if (textChunk) {
            sendEvent('text', textChunk);
          }
        }
      );
      sendEvent('done', {});
    } catch (err: any) {
      sendEvent('error', err.message || 'An error occurred during search.');
    } finally {
      res.end();
    }
  });

  // Vite middleware integration for asset serving & HMR
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RepoMind AI Server running at http://localhost:${PORT}`);
  });
}

startServer();
