import React, { useEffect, useRef, useState } from "react";
import type { EnvStatus, PageId, RunSummary } from "../types";
import { api } from "../api";
import { useI18n } from "../i18n";
import { WorkbenchShell } from "../components/WorkbenchShell";
import { Icon, StatusDot } from "../components/Icons";
import { useToast } from "../components/Toast";

interface Props {
  env: EnvStatus | null;
  runs: RunSummary[];
  onNavigate: (p: PageId) => void;
  onOpenRun: (runId: string, isRunning: boolean) => void;
  onDeleteRun: (runId: string) => Promise<void>;
  onRefreshRuns: () => void;
  onRunSmokeTest: () => void;
}

const HOLD_MS = 1500;

export const HomePage: React.FC<Props> = ({ env, runs, onNavigate, onOpenRun, onDeleteRun, onRefreshRuns, onRunSmokeTest }) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<RunSummary | null>(null);
  const [holdPct, setHoldPct] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const holdStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const filtered = runs.filter((r) => r.batchId.toLowerCase().includes(query.toLowerCase()));

  const cancelHold = () => {
    holdStartRef.current = null;
    if (rafRef.current != null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    setHoldPct(0);
  };

  useEffect(() => () => { if (rafRef.current != null) cancelAnimationFrame(rafRef.current); }, []);

  const startHold = () => {
    if (!pendingDelete || deleting) return;
    holdStartRef.current = performance.now();
    const tick = (now: number) => {
      if (holdStartRef.current == null) return;
      const pct = Math.min(100, ((now - holdStartRef.current) / HOLD_MS) * 100);
      setHoldPct(pct);
      if (pct >= 100) {
        const target = pendingDelete;
        holdStartRef.current = null;
        rafRef.current = null;
        setDeleting(true);
        onDeleteRun(target.id)
          .then(() => showToast(t(`Deleted batch "${target.batchId}".`, `Batch "${target.batchId}" berhasil dihapus.`), "ok"))
          .catch(() => showToast(t("Failed to delete batch.", "Gagal menghapus batch."), "err"))
          .finally(() => { setDeleting(false); setPendingDelete(null); setHoldPct(0); });
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleCleanCache = async (r: RunSummary) => {
    try {
      const res = await api.cleanRunCache(r.id);
      if (res.ok) {
        showToast(t(`Cleared Nextflow work/ cache for "${r.batchId}" (results kept).`, `Cache work/ "${r.batchId}" dibersihkan (hasil tetap aman).`), "ok");
        onRefreshRuns();
      }
    } catch {
      showToast(t("Failed to clean work/ cache.", "Gagal membersihkan cache work/."), "err");
    }
  };

  return (
    <WorkbenchShell
      active="home"
      onNavigate={onNavigate}
      env={env}
      topLeft={
        <>
          <strong style={{ fontSize: 15 }}>{t("Overview", "Ringkasan")}</strong>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>· {t("Research Use Only — Not for clinical diagnosis", "Khusus Penelitian (Research Use Only)")}</span>
        </>
      }
      topRight={
        <button className="btn btn-primary" onClick={() => onNavigate("new")}>
          <Icon name="plus" size={14} color="#fff" />
          <span>{t("New Analysis", "Analisis Baru")}</span>
        </button>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 1120 }}>
        <div>
          <h1 style={{ margin: "0 0 4px", fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{t("Variant Calling Workspace", "Workspace Pemanggilan Varian")}</h1>
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>{t("Start a new paired-end run or inspect your saved analyses.", "Mulai analisis paired-end baru atau tinjau hasil analisis tersimpan.")}</p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1px 1fr 1px 1fr", background: "var(--bg-pane)", border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden" }}>
          <button onClick={() => onNavigate("new")} style={{ padding: "18px 22px", textAlign: "left", border: "none", background: "transparent", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <Icon name="folder" size={16} color="var(--ink)" />
              <strong style={{ fontSize: 14, color: "var(--ink)" }}>{t("Open FASTQ Folder", "Buka Folder FASTQ")}</strong>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>{t("Select local paired FASTQ reads & reference FASTA genome.", "Pilih folder FASTQ lokal & genom referensi FASTA.")}</p>
          </button>
          <div style={{ background: "var(--line)" }} />
          <button onClick={() => onNavigate("guide_sample")} style={{ padding: "18px 22px", textAlign: "left", border: "none", background: "transparent", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <Icon name="download" size={16} color="var(--ink)" />
              <strong style={{ fontSize: 14, color: "var(--ink)" }}>{t("Download Sample Dataset", "Unduh Dataset Contoh")}</strong>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>{t("Get the bundled 50 kb synthetic FASTQ + reference FASTA to test yourself.", "Unduh file FASTQ sintetis 50 kb + referensi FASTA untuk uji coba mandiri.")}</p>
          </button>
          <div style={{ background: "var(--line)" }} />
          <button onClick={onRunSmokeTest} style={{ padding: "18px 22px", textAlign: "left", border: "none", background: "transparent", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <Icon name="flask" size={16} color="var(--ink)" />
              <strong style={{ fontSize: 14, color: "var(--ink)" }}>{t("Quick Smoke Test", "Uji Coba Cepat")}</strong>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>{t("1-minute built-in test verifying 5/5 planted SNPs and MultiQC.", "Uji bawaan 1 menit memverifikasi 5/5 SNP tertanam dan MultiQC.")}</p>
          </button>
        </div>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <strong style={{ fontSize: 16 }}>{t("Saved Runs", "Riwayat Analisis Tersimpan")} ({runs.length})</strong>
            <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--bg-pane)", border: "1px solid var(--line)", borderRadius: 6, padding: "6px 10px", width: 240 }}>
              <Icon name="search" size={13} color="var(--subtle)" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search batch...", "Cari batch...")} style={{ border: "none", background: "transparent", outline: "none", fontSize: 12, width: "100%", color: "var(--ink)" }} />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div style={{ border: "1px dashed var(--line-strong)", borderRadius: 8, padding: "36px 24px", textAlign: "center", background: "var(--bg-pane)" }}>
              <strong style={{ fontSize: 14, display: "block", marginBottom: 6 }}>{runs.length === 0 ? t("No analysis runs yet", "Belum ada riwayat analisis") : t("No matching batches", "Tidak ada batch yang cocok")}</strong>
              <p style={{ margin: "0 auto 16px", fontSize: 13, color: "var(--muted)", maxWidth: 460, lineHeight: 1.55 }}>
                {t("Download the bundled sample dataset in the User Guide or open your own FASTQ folder to start.", "Unduh dataset contoh di Panduan Penggunaan atau pilih folder FASTQ Anda sendiri untuk memulai.")}
              </p>
              {runs.length === 0 && (
                <div style={{ display: "inline-flex", gap: 10 }}>
                  <button className="btn btn-primary btn-sm" onClick={() => onNavigate("guide_sample")}>{t("Download Sample Dataset", "Unduh Dataset Contoh")}</button>
                  <button className="btn btn-outline btn-sm" onClick={() => onNavigate("new")}>{t("New Analysis", "Analisis Baru")}</button>
                </div>
              )}
            </div>
          ) : (
            <table className="flat-table">
              <thead>
                <tr>
                  <th>{t("Batch Name", "Nama Batch")}</th>
                  <th>{t("Samples", "Sampel")}</th>
                  <th>{t("Summary", "Ringkasan")}</th>
                  <th>{t("Status", "Status")}</th>
                  <th>{t("Duration", "Durasi")}</th>
                  <th style={{ textAlign: "right" }}>{t("Actions", "Aksi")}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="mono" style={{ fontWeight: 600, color: "var(--ink)", cursor: r.hasResults || r.status === "running" ? "pointer" : "default" }} onClick={() => (r.hasResults || r.status === "running") && onOpenRun(r.id, r.status === "running")}>
                      {r.batchId}
                    </td>
                    <td>{r.sampleCount}</td>
                    <td style={{ color: "var(--ink)" }}>{r.resultSummary}</td>
                    <td>
                      <StatusDot
                        label={r.status === "running" ? t("Running", "Berjalan") : r.status === "failed" ? t("Failed", "Gagal") : r.status === "stopped" ? t("Stopped", "Dijeda") : t("Completed", "Selesai")}
                        color={r.status === "running" ? "var(--accent)" : r.status === "failed" ? "var(--err)" : r.status === "stopped" ? "var(--warn)" : "var(--ok)"}
                        textColor="var(--ink)"
                      />
                    </td>
                    <td className="mono" style={{ color: "var(--muted)" }}>{r.duration}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        {(r.hasResults || r.status === "running") && (
                          <button className="btn btn-outline btn-sm" style={{ padding: "4px 9px", fontSize: 11.5 }} onClick={() => onOpenRun(r.id, r.status === "running")}>
                            {r.status === "running" ? t("Monitor", "Pantau") : t("Variants", "Varian")}
                          </button>
                        )}
                        {r.hasMultiqc && (
                          <button className="btn btn-outline btn-sm" style={{ padding: "4px 9px", fontSize: 11.5 }} onClick={() => api.openMultiqc(r.id)}>MultiQC</button>
                        )}
                        <button className="btn btn-outline btn-sm" style={{ padding: "4px 9px", fontSize: 11.5 }} onClick={() => api.openRunFolder(r.id)}>{t("Folder", "Folder")}</button>
                        {r.hasWorkCache && r.status !== "running" && (
                          <button className="btn btn-outline btn-sm" style={{ padding: "4px 9px", fontSize: 11.5 }} onClick={() => handleCleanCache(r)}>{t("Clean Cache", "Hapus Cache")}</button>
                        )}
                        <button className="btn btn-danger btn-sm" style={{ padding: "4px 9px", fontSize: 11.5 }} onClick={() => { cancelHold(); setPendingDelete(r); }}>
                          {t("Delete", "Hapus")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {pendingDelete && (
        <div role="dialog" aria-modal="true" onClick={() => { if (!deleting) { cancelHold(); setPendingDelete(null); } }} style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(20,20,19,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 440, background: "#fff", borderRadius: 10, border: "1px solid var(--line)", padding: 24, boxShadow: "0 16px 40px rgba(0,0,0,0.16)", display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <strong style={{ fontSize: 16, display: "block", marginBottom: 6 }}>{t("Delete Analysis Run?", "Hapus Riwayat Analisis?")}</strong>
              <p style={{ margin: 0, fontSize: 13, color: "var(--body)", lineHeight: 1.55 }}>
                {t(`Permanently remove "${pendingDelete.batchId}" along with its VCFs, MultiQC, and work cache from disk.`, `Hapus permanen "${pendingDelete.batchId}" beserta VCF, MultiQC, dan cache dari disk.`)}
              </p>
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 6 }}>
              <button className="btn btn-outline" disabled={deleting} onClick={() => { cancelHold(); setPendingDelete(null); }}>{t("Cancel", "Batal")}</button>
              <button
                type="button"
                disabled={deleting}
                onPointerDown={startHold}
                onPointerUp={cancelHold}
                onPointerLeave={cancelHold}
                onPointerCancel={cancelHold}
                onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); startHold(); } }}
                onKeyUp={cancelHold}
                style={{ position: "relative", overflow: "hidden", minWidth: 210, padding: "9px 16px", borderRadius: 6, border: "1px solid #b91c1c", background: "#fef2f2", color: holdPct > 45 ? "#fff" : "#991b1b", fontSize: 13, fontWeight: 600, cursor: deleting ? "wait" : "pointer", userSelect: "none" }}
              >
                <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${holdPct}%`, background: "#b91c1c", transition: holdPct === 0 ? "width 0.15s ease" : "none" }} />
                <span style={{ position: "relative", zIndex: 1 }}>
                  {deleting ? t("Deleting...", "Menghapus...") : holdPct > 0 ? t(`Keep holding... ${Math.round(holdPct)}%`, `Tahan terus... ${Math.round(holdPct)}%`) : t("Hold 1.5s to Delete", "Tahan 1,5 dtk untuk Hapus")}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </WorkbenchShell>
  );
};
