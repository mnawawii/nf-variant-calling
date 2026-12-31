import type { EnvStatus, LiveRun, RunSummary, VariantResultsData } from "./types";

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export const api = {
  getEnv: () => jsonFetch<EnvStatus>("/api/env"),
  getRuns: () => jsonFetch<{ runs: RunSummary[] }>("/api/runs"),
  getResults: (runId: string) => jsonFetch<VariantResultsData>(`/api/results?runId=${encodeURIComponent(runId)}`),
  scanFolder: (folderPath: string) =>
    jsonFetch<{ samples: { sample_id: string; fastq_1: string; fastq_2: string }[]; referenceGuess?: string; error?: string }>(
      "/api/scan-folder",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folderPath }) }
    ),
  installNextflow: () => jsonFetch<{ started: boolean }>("/api/setup/nextflow", { method: "POST" }),
  pullContainers: (engine: string) =>
    jsonFetch<{ started: boolean }>("/api/setup/containers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engine }),
    }),
  startRun: (payload: Record<string, unknown>) =>
    jsonFetch<{ run: LiveRun }>("/api/runs/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  stopRun: (runId: string) => jsonFetch<{ stopped: boolean }>(`/api/runs/${encodeURIComponent(runId)}/stop`, { method: "POST" }),
  deleteRun: (runId: string) => jsonFetch<{ ok: boolean }>(`/api/runs/${encodeURIComponent(runId)}`, { method: "DELETE" }),
  cleanRunCache: (runId: string) => jsonFetch<{ ok: boolean }>(`/api/runs/${encodeURIComponent(runId)}/clean-cache`, { method: "POST" }),
  openRunFolder: (runId: string) => jsonFetch<{ ok: boolean }>(`/api/runs/${encodeURIComponent(runId)}/open-folder`, { method: "POST" }),
  openMultiqc: (runId: string) => jsonFetch<{ ok: boolean }>(`/api/runs/${encodeURIComponent(runId)}/open-multiqc`, { method: "POST" }),
  listSampleData: () => jsonFetch<{ available: boolean; files: { name: string; sizeBytes: number }[] }>("/api/sample-data/list"),
  saveSampleFolder: (folderPath?: string) =>
    jsonFetch<{ saved: boolean; folder: string; files: string[] }>("/api/sample-data/save-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderPath: folderPath || "" }),
    }),
};
