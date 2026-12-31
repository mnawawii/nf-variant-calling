import React, { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { EnvStatus, LiveRun, PageId, RunSummary, VariantResultsData } from "./types";
import { WelcomePage } from "./pages/WelcomePage";
import { GuidePage } from "./pages/GuidePage";
import { HomePage } from "./pages/HomePage";
import { NewRunPage } from "./pages/NewRunPage";
import { MonitorPage } from "./pages/MonitorPage";
import { ResultsPage } from "./pages/ResultsPage";
import { ReportPrintPage } from "./pages/ReportPrintPage";

export const App: React.FC = () => {
  const [page, setPage] = useState<PageId>("welcome");
  const [env, setEnv] = useState<EnvStatus | null>(null);
  const [results, setResults] = useState<VariantResultsData | null>(null);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [activeRun, setActiveRun] = useState<LiveRun | null>(null);
  const [setupLogs, setSetupLogs] = useState<string[]>([]);
  const [setupBusyTarget, setSetupBusyTarget] = useState<string | null>(null);
  const [prefillFolder, setPrefillFolder] = useState("");

  const loadRunResults = useCallback((runId?: string) => {
    if (!runId) {
      setResults(null);
      return;
    }
    api.getResults(runId).then(setResults).catch(() => setResults(null));
  }, []);

  const refreshEnv = useCallback(() => {
    api.getEnv().then(setEnv).catch(() => {});
  }, []);

  const refreshRuns = useCallback(
    (autoLoadLatest = false) => {
      api
        .getRuns()
        .then((r) => {
          setRuns(r.runs);
          if (autoLoadLatest) {
            const latest = r.runs.find((x) => x.hasResults);
            if (latest) loadRunResults(latest.id);
            else setResults(null);
          }
        })
        .catch(() => {});
    },
    [loadRunResults]
  );

  useEffect(() => {
    refreshEnv();
    refreshRuns(true);

    const ev = new EventSource("/api/events");
    ev.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === "setup_log" && msg.line) {
          setSetupLogs((prev) => [...prev.slice(-120), msg.line.trimEnd()]);
        } else if (msg.type === "setup_done") {
          setSetupLogs((prev) => [...prev, `--- ${msg.message} ---`]);
          setSetupBusyTarget((curr) => (curr === msg.target ? null : curr));
          refreshEnv();
        } else if (msg.type === "run_update" && msg.run) {
          setActiveRun(msg.run);
          refreshRuns(false);
          if (msg.run.status === "completed") loadRunResults(msg.run.id || msg.run.batchId);
        }
      } catch {
        // ignore
      }
    };
    return () => ev.close();
  }, [refreshEnv, refreshRuns, loadRunResults]);

  const handleOpenRun = (runId: string, isRunning: boolean) => {
    if (!isRunning) loadRunResults(runId);
    setPage(isRunning ? "monitor" : "results");
  };

  const handleDeleteRun = async (runId: string) => {
    await api.deleteRun(runId);
    if (activeRun?.id === runId) setActiveRun(null);
    refreshRuns(results?.runId === runId);
  };

  const handleLaunchRun = async (payload: Record<string, unknown>) => {
    const res = await api.startRun(payload);
    setActiveRun(res.run);
    refreshRuns(false);
    setPage("monitor");
  };

  const handleRunSmokeTest = () => {
    handleLaunchRun({ batchId: `VC-TEST-${new Date().toISOString().slice(11, 16).replace(":", "")}`, mode: "smoke_test", engine: env?.container.engine || "docker" });
  };

  const handleUseSampleFolder = (folder: string) => {
    setPrefillFolder(folder);
    setPage("new");
  };

  if (page === "welcome") return <WelcomePage env={env} onNavigate={setPage} onRefreshEnv={refreshEnv} />;
  if (page === "guide" || page === "guide_install" || page === "guide_sample") {
    return (
      <GuidePage
        tab={page === "guide_install" ? "install" : page === "guide_sample" ? "sample" : "workflow"}
        env={env}
        setupLogs={setupLogs}
        setupBusyTarget={setupBusyTarget}
        onSetSetupBusy={setSetupBusyTarget}
        onClearSetupLogs={() => setSetupLogs([])}
        onRefreshEnv={refreshEnv}
        onNavigate={setPage}
        onRunSmokeTest={handleRunSmokeTest}
        onUseSampleFolder={handleUseSampleFolder}
      />
    );
  }
  if (page === "home") {
    return (
      <HomePage
        env={env}
        runs={runs}
        onNavigate={setPage}
        onOpenRun={handleOpenRun}
        onDeleteRun={handleDeleteRun}
        onRefreshRuns={() => refreshRuns(false)}
        onRunSmokeTest={handleRunSmokeTest}
      />
    );
  }
  if (page === "new") return <NewRunPage env={env} initialFolder={prefillFolder} onNavigate={setPage} onLaunchRun={handleLaunchRun} />;
  if (page === "monitor") return <MonitorPage env={env} activeRun={activeRun} results={results} onNavigate={setPage} />;
  if (page === "results") return <ResultsPage env={env} results={results} onNavigate={setPage} />;
  return <ReportPrintPage results={results} onNavigate={setPage} />;
};
