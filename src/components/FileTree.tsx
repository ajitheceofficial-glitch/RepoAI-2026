import { useState } from 'react';
import { Folder, FolderOpen, FileCode, ChevronRight, ChevronDown } from 'lucide-react';
import { FileNode } from '../types.js';

interface FileTreeProps {
  node: FileNode;
  onFileSelect?: (path: string) => void;
}

export default function FileTree({ node, onFileSelect }: FileTreeProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    '': true, // Root expanded by default
  });

  const toggleExpand = (path: string) => {
    setExpanded((prev) => ({
      ...prev,
      [path]: !prev[path],
    }));
  };

  const renderNode = (currentNode: FileNode, depth = 0) => {
    const isDir = currentNode.type === 'directory';
    const hasChildren = currentNode.children && currentNode.children.length > 0;
    const isExpanded = expanded[currentNode.path] ?? false;
    const paddingLeft = `${depth * 12 + 8}px`;

    if (currentNode.name === 'root') {
      return (
        <div className="space-y-1">
          {currentNode.children?.map((child) => renderNode(child, depth))}
        </div>
      );
    }

    return (
      <div key={currentNode.path} className="select-none">
        {/* Row element */}
        <div
          onClick={() => {
            if (isDir) {
              toggleExpand(currentNode.path);
            } else if (onFileSelect) {
              onFileSelect(currentNode.path);
            }
          }}
          style={{ paddingLeft }}
          className={`flex items-center gap-2 py-1.5 px-2 rounded-sm cursor-pointer text-sm transition-all duration-150 ${
            isDir
              ? 'text-zinc-300 hover:bg-zinc-800/40 hover:text-white'
              : 'text-zinc-400 hover:bg-emerald-500/10 hover:text-emerald-400 border-l border-transparent hover:border-emerald-500/35'
          }`}
        >
          {/* Collapse/Expand indicator for directories */}
          {isDir ? (
            <span className="text-zinc-500 hover:text-zinc-300">
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </span>
          ) : (
            <span className="w-3.5" /> // Alignment block
          )}

          {/* Node Icon */}
          {isDir ? (
            isExpanded ? (
              <FolderOpen className="w-4 h-4 text-indigo-400 shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-indigo-400 shrink-0" />
            )
          ) : (
            <FileCode className="w-4 h-4 text-teal-400 shrink-0" />
          )}

          {/* File Name */}
          <span className="truncate flex-1 font-mono text-xs">{currentNode.name}</span>

          {/* Size designator for files */}
          {!isDir && currentNode.size !== undefined && (
            <span className="text-[10px] text-zinc-600 font-mono shrink-0">
              {(currentNode.size / 1024).toFixed(1)} KB
            </span>
          )}
        </div>

        {/* Children Render */}
        {isDir && isExpanded && hasChildren && (
          <div className="mt-0.5">
            {currentNode.children?.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-h-[600px] overflow-y-auto pr-1 custom-scrollbar">
      {renderNode(node)}
    </div>
  );
}
