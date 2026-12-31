import React, { useState } from "react";
import type { EnvStatus, LiveRun, PageId, VariantResultsData } from "../types";
import { api } from "../api";
import { useI18n } from "../i18n";
import { WorkbenchShell } from "../components/WorkbenchShell";
import { Icon, StatusDot } from "../components/Icons";

interface Props {
  env: EnvStatus | null;
  activeRun: LiveRun | null;
  results: VariantResultsData | null;
  onNavigate: (p: PageId) => void;
}

export const MonitorPage: React.FC<Props> = ({ env, activeRun, results, onNavigate }) => {
  const { t } = useI18n();
  const [showLogs, setShowLogs] = useState(false);

  const stages = [
    { title: t("Validate Input", "Validasi Input"), sub: "Samplesheet v1" },
    { title: t("Read QC & Trim", "QC & Trimming"), sub: "FastQC & fastp" },
    { title: t("Align & Markdup", "Penyelarasan"), sub: "BWA-MEM & Samtools" },
    { title: t("Variant Calling", "Pemanggilan Varian"), sub: "BCFtools norm" },
    { title: t("Merge & MultiQC", "Gabung & MultiQC"), sub: "VCF, TSV & HTML" },
  ];

  const run = activeRun;

  return (
    <WorkbenchShell
      active="monitor"
      onNavigate={onNavigate}
      env={env}
      topLeft={
        <>
          <strong style={{ fontSize: 15 }}>{t("Run Queue", "Antrean Proses")}</strong>
          <StatusDot
            label={!run ? t("Idle", "Siap") : run.status === "running" ? t("1 active run", "1 proses aktif") : run.status === "failed" ? t("Failed", "Gagal") : run.status === "stopped" ? t("Stopped", "Dijeda") : t("Completed", "Selesai")}
            color={!run ? "var(--subtle)" : run.status === "running" ? "var(--accent)" : run.status === "failed" ? "var(--err)" : run.status === "stopped" ? "var(--warn)" : "var(--ok)"}
            textColor={run?.status === "failed" ? "var(--err)" : "var(--muted)"}
          />
        </>
      }
      topRight={
        !run ? (
          <button className="btn btn-primary" onClick={() => onNavigate("new")}>{t("New Analysis →", "Analisis Baru →")}</button>
        ) : run.status === "running" ? (
          <button className="btn btn-danger" onClick={() => api.stopRun(run.id)}>
            <Icon name="pause" size={14} color="var(--err)" />
            <span>{t("Stop (-resume safe)", "Hentikan (-resume aman)")}</span>
          </button>
        ) : (
          <button className="btn btn-primary" onClick={() => onNavigate("results")}>{t("Open Variants & QC →", "Buka Varian & QC →")}</button>
        )
      }
    >
      {!run ? (
        <div style={{ maxWidth: 680, padding: "24px 0", display: "flex", flexDirection: "column", gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{t("No Active Pipeline Run", "Tidak Ada Proses Pipeline Aktif")}</h1>
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", lineHeight: 1.6 }}>
            {t("Start a new run from New Analysis or download the bundled synthetic dataset in User Guide.", "Mulai analisis baru dari menu Analisis Baru atau unduh dataset contoh di Panduan Penggunaan.")}
          </p>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn btn-primary" onClick={() => onNavigate("new")}>{t("New Analysis", "Analisis Baru")}</button>
            <button className="btn btn-outline" onClick={() => onNavigate("guide_sample")}>{t("Download Sample Dataset", "Unduh Dataset Contoh")}</button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 1120 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            <div>
              <h1 className="mono" style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 700 }}>{run.batchId}</h1>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>{t("Elapsed", "Durasi")} {run.duration} · {run.stageLabel} · {run.progress}%</span>
            </div>
            <span style={{ fontSize: 12, color: "var(--muted)" }}>{t("Cache enabled (-resume): safe to pause anytime", "Cache aktif (-resume): aman dijeda kapan saja")}</span>
          </div>

          <div style={{ height: 5, background: "var(--bg-hover)", borderRadius: 99, overflow: "hidden" }}>
            <div style={{ width: `${run.progress}%`, height: "100%", background: "var(--accent)", transition: "width 0.3s ease" }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12 }}>
            {stages.map((st, idx) => {
              const done = run.status === "completed" || idx < run.stageIndex;
              const active = run.status === "running" && idx === run.stageIndex;
              return (
                <div key={st.title} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ width: 20, height: 20, borderRadius: 99, display: "inline-flex", alignItems: "center", justifyContent: "center", background: done ? "var(--ok)" : active ? "var(--accent-soft)" : "#fff", border: done ? "none" : active ? "2px solid var(--accent)" : "1.5px solid var(--line-strong)" }}>
                      {done && <Icon name="check" size={11} color="#fff" strokeWidth={2.2} />}
                      {active && <span style={{ width: 7, height: 7, borderRadius: 99, background: "var(--accent)" }} />}
                    </span>
                    {idx < stages.length - 1 && <div style={{ flex: 1, height: 2, background: done ? "var(--ok)" : "var(--line)" }} />}
                  </div>
                  <strong style={{ fontSize: 13, color: active ? "var(--accent)" : done ? "var(--ink)" : "var(--muted)" }}>{st.title}</strong>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>{st.sub}</span>
                </div>
              );
            })}
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
              <strong style={{ fontSize: 14 }}>{t("Execution Summary", "Ringkasan Eksekusi")}</strong>
              <button onClick={() => setShowLogs((v) => !v)} style={{ border: "none", background: "none", color: "var(--muted)", fontWeight: 600, fontSize: 12, cursor: "pointer" }}>
                {showLogs ? t("Hide Nextflow logs ▴", "Sembunyikan log Nextflow ▴") : t("Show Nextflow logs ▾", "Lihat log Nextflow ▾")}
              </button>
            </div>
            {showLogs && (
              <pre className="mono" style={{ margin: "12px 0", padding: 14, background: "var(--bg-pane)", border: "1px solid var(--line)", borderRadius: 6, fontSize: 11.5, maxHeight: 220, overflowY: "auto", color: "var(--body)" }}>
                {run.logs.join("\n")}
              </pre>
            )}
            {results && results.runId === run.id && (
              <p style={{ fontSize: 13, color: "var(--ok)", fontWeight: 600, marginTop: 12 }}>
                {t(`Completed: ${results.totalVariants} variants (${results.snpCount} SNPs, ${results.indelCount} Indels) across ${results.totalSamples} sample(s).`, `Selesai: ${results.totalVariants} varian (${results.snpCount} SNP, ${results.indelCount} Indel) pada ${results.totalSamples} sampel.`)}
              </p>
            )}
          </div>
        </div>
      )}
    </WorkbenchShell>
  );
};
