# RepoMind AI 🧠✨

A modern, highly polished, full-stack AI-powred Retrieval-Augmented Generation (RAG) SaaS application designed to help developers immediately unpack, explain, and onboard onto any public GitHub codebase. 

---

## ⚡ Key Features

- **Instant GitHub URL Indexing**: Paste any public GitHub URL (e.g., `expressjs/express`). RepoMind cloner is automatically triggered, fetches files, and extracts structural codebases.
- **Hierarchical File Tree**: Browse the file hierarchy dynamically within the collapsible sidebar explorer.
- **High-Performance Semantic Chunking**: Files are smartly partitioned into overlapping window segments to preserve structural and conceptual code blocks.
- **Vector Space Grounding**: Generates semantic representation vectors using Google's official `gemini-embedding-2-preview` model and holds them in an fully restored vector memory index.
- **RAG Explainer Streaming Chat**: Talk to the code! Ask about authentication flows, database controllers, routing schemas, or dependency audits. Answers are streamed immediately.
- **Accurate Source Citations**: Every response lists precise file paths, line ranges, and relevance similarity scores. Click on files to inspect original source codes side-by-side!
- **Interactive AI Developer Onboarding Guide**: Provides automatic technical project checklists and documentation advice instantly.
- **Export Reports**: Download complete codebase audits and chat transcripts as formatted Markdown (`.md`) or Plain Text (`.txt`).

---

## 🏗️ Technical Architecture Diagram

```mermaid
graph TD
    A[User Inputs GitHub URL] --> B[Server Shallow-Clones Repo]
    B --> C[Internal Recursive Scan & File Tree Compilation]
    C --> D[Recursive Overlapping Chunk Splitting]
    D --> E[Gemini Embedded Array Generation]
    E --> F[In-Memory Spatial Index Catalog]
    G[Developer Asks Query] --> H[Semantic Cosine Similarity Lookup]
    H --> I[Assembled Relevant Snippets Context]
    I --> J[Gemini 3.5 LLM Answer Streaming]
    J --> K[Interactive UI Chat with Citations]
```

---

## 🛠️ Technology Stack

### Frontend & UI
- **React 19 & TypeScript 5**: Reliable state engine framework.
- **Tailwind CSS v4 & Lucide Icons**: Elegant dark-theme visual aesthetics inspired by Vercel, Linear, and Perplexity.
- **React-Markdown**: Pristine rendering for codeblocks, lists, and headings.

### Backend & AI Routing
- **Express (NodeJS)**: Lightweight REST servers hosting API routes.
- **@google/genai SDK**: Serves embedding generation and LLM text streaming on the fly.
- **Vite Integration**: Real-time dev proxy routing configuration.

---

## 📦 How to Run Internationally / Locally

### Prerequisites
1. **Node.js**: Ready with version `v20` or higher.
2. **Git**: Installed and configured on your shell.
3. **Gemini API Key**: Obtain a key easily from [Google AI Studio](https://aistudio.google.com/).

### Setup & Launch

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Configure Environment**
   Create a `.env` file in the root catalog:
   ```env
   GEMINI_API_KEY="YOUR_ACTUAL_GEMINI_API_KEY"
   ```

3. **Start Development Server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` to interact with your local instance!

4. **Production Build**
   ```bash
   npm run build
   ```
   The build pipeline bundles client assets into `/dist` and compiles the Node backend into `dist/server.cjs` for high performance execution using:
   ```bash
   npm run start
   ```

---

## 📄 License
This project is licensed under the Apache 2.0 License - see the `LICENSE` file for details.
