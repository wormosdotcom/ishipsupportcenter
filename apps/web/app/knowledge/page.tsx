"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, GlassCard, Input, PageShell, Pill } from "@wormos/ui";
import {
  knowledgeAsk,
  knowledgeSearch,
  listKnowledgeFiles,
  uploadKnowledgeFile,
} from "../lib/api";
import type { KnowledgeBaseFile, KnowledgeSearchResult } from "@wormos/shared";
import { CloudUpload, FileText, Loader2, Search, Sparkles } from "lucide-react";
import { navItems } from "../nav";

export default function KnowledgePage() {
  const [files, setFiles] = useState<KnowledgeBaseFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<KnowledgeSearchResult[]>([]);
  const [askAnswer, setAskAnswer] = useState<string>("");
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [loadingAsk, setLoadingAsk] = useState(false);

  const loadFiles = useCallback(async () => {
    const list = await listKnowledgeFiles();
    setFiles(list);
  }, []);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleUpload = async (file?: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      await uploadKnowledgeFile(file);
      await loadFiles();
    } finally {
      setUploading(false);
    }
  };

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoadingSearch(true);
    try {
      const res = await knowledgeSearch(query);
      setResults(res);
    } finally {
      setLoadingSearch(false);
    }
  };

  const handleAsk = async () => {
    if (!query.trim()) return;
    setLoadingAsk(true);
    try {
      const res = await knowledgeAsk(query);
      setAskAnswer(res.answerText);
      setResults(res.citations);
    } finally {
      setLoadingAsk(false);
    }
  };

  return (
    <PageShell
      title="Knowledge Workspace"
      description="Upload playbooks and ask the iShip Support assistant with RAG citations."
      navItems={navItems}
      actions={
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm">
          <CloudUpload className="h-4 w-4" />
          {uploading ? "Uploading…" : "Upload"}
          <input
            type="file"
            accept=".pdf,.txt,.docx"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files?.[0])}
            disabled={uploading}
          />
        </label>
      }
    >
      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <GlassCard className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-700">
              <FileText className="h-4 w-4" />
              <p className="text-sm font-semibold">Files</p>
            </div>
          </div>
          <div className="space-y-2">
            {files.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2 text-sm shadow-inner shadow-slate-200/70"
              >
                <div>
                  <p className="font-semibold text-slate-900">{f.fileName}</p>
                  <p className="text-xs text-slate-500">
                    {(f.fileSize ?? 0) / 1024 ** 2 < 0.1 ? `${Math.round((f.fileSize ?? 0) / 1024)} KB` : `${((f.fileSize ?? 0) / 1024 ** 2).toFixed(1)} MB`}
                  </p>
                </div>
                <Pill tone={f.status === "READY" ? "emerald" : f.status === "FAILED" ? "red" : "amber"}>{f.status}</Pill>
              </div>
            ))}
            {files.length === 0 && <p className="text-sm text-slate-500">No files uploaded yet.</p>}
          </div>
        </GlassCard>

        <GlassCard className="p-5 space-y-4">
          <div className="flex items-center gap-2 rounded-2xl border border-white/60 bg-white/70 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or ask the KB…"
            />
            <Button onClick={handleSearch} size="sm" disabled={loadingSearch}>
              {loadingSearch ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
            </Button>
            <Button onClick={handleAsk} size="sm" variant="secondary" disabled={loadingAsk}>
              {loadingAsk ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            </Button>
          </div>
          <div className="space-y-3">
            {askAnswer ? (
              <div className="rounded-2xl bg-white/80 p-4 shadow-inner shadow-slate-200/70">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Answer</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{askAnswer}</p>
              </div>
            ) : null}
            <div className="space-y-2">
              {results.map((r) => (
                <div key={r.id} className="rounded-xl bg-white/80 p-3 text-sm text-slate-800 shadow-inner shadow-slate-200/70">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{r.fileName}</span>
                    <Pill tone="blue">Score {(r.similarity * 100).toFixed(1)}%</Pill>
                  </div>
                  <p className="mt-1 text-slate-700">{r.excerpt}</p>
                  <p className="text-[11px] text-slate-500">Source: {r.sourceLabel}</p>
                </div>
              ))}
              {results.length === 0 && <p className="text-sm text-slate-500">No results yet.</p>}
            </div>
          </div>
        </GlassCard>
      </div>
    </PageShell>
  );
}
