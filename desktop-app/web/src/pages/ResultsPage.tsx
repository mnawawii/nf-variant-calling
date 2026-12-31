import React, { useState } from "react";
import type { EnvStatus, PageId, VariantResultsData } from "../types";
import { api } from "../api";
import { useI18n } from "../i18n";
import { WorkbenchShell } from "../components/WorkbenchShell";
import { Icon } from "../components/Icons";
import { useToast } from "../components/Toast";

interface Props {
  env: EnvStatus | null;
  results: VariantResultsData | null;
  onNavigate: (p: PageId) => void;
}

export const ResultsPage: React.FC<Props> = ({ env, results, onNavigate }) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const [sampleFilter, setSampleFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "SNP" | "INDEL">("ALL");
  const [search, setSearch] = useState("");

  const variants = results?.variants || [];
  const filtered = variants.filter((v) => {
    if (sampleFilter !== "ALL" && v.sample_id !== sampleFilter) return false;
    if (typeFilter === "SNP" && v.type !== "SNP") return false;
    if (typeFilter === "INDEL" && v.type === "SNP") return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        v.sample_id.toLowerCase().includes(q) ||
        v.chrom.toLowerCase().includes(q) ||
        String(v.pos).includes(q) ||
        v.consequence.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExportCsv = () => {
    if (!results) return;
    const cell = (v: unknown) => {
      const s = String(v ?? "");
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = ["sample_id", "chrom", "pos", "ref", "alt", "type", "qual", "depth", "ad", "af_pct", "gt", "consequence"];
    const rows = filtered.map((v) => [v.sample_id, v.chrom, v.pos, v.ref, v.alt, v.type, v.qual, v.dp, v.ad, v.af ?? "", v.gt, v.consequence]);
    const csv = "\uFEFF" + [headers, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${results.batchId}.variants.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(t(`Exported ${filtered.length} variants to CSV.`, `Berhasil ekspor ${filtered.length} varian ke CSV.`), "ok");
  };

  return (
    <WorkbenchShell
      active="results"
      onNavigate={onNavigate}
      env={env}
      noPad
      topLeft={<><strong style={{ fontSize: 15 }}>{t("Variants & QC", "Varian & QC")}</strong>{results && <span className="mono" style={{ fontSize: 13, color: "var(--muted)" }}>/ {results.batchId}</span>}</>}
      topRight={
        results ? (
          <>
            {results.hasMultiqc && (
              <button className="btn btn-outline" onClick={() => api.openMultiqc(results.runId)}>MultiQC HTML</button>
            )}
            {results.hasMergedVcf && (
              <button
                className="btn btn-outline"
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = `/api/vcf?runId=${encodeURIComponent(results.runId)}`;
                  a.download = `${results.batchId}.cohort.merged.vcf.gz`;
                  a.click();
                  showToast(t("Downloading merged VCF...", "Mengunduh VCF gabungan..."), "info");
                }}
              >
                <Icon name="download" size={14} />
                <span>Merged VCF</span>
              </button>
            )}
            <button className="btn btn-outline" onClick={handleExportCsv}>
              <Icon name="download" size={14} />
              <span>Export CSV</span>
            </button>
            <button className="btn btn-primary" onClick={() => onNavigate("report")}>
              <Icon name="printer" size={14} color="#fff" />
              <span>{t("A4 PDF Report", "Laporan A4 PDF")}</span>
            </button>
          </>
        ) : (
          <button className="btn btn-primary" onClick={() => onNavigate("new")}>{t("New Analysis", "Analisis Baru")}</button>
        )
      }
    >
      {!results ? (
        <div style={{ padding: "36px 40px", maxWidth: 700, display: "flex", flexDirection: "column", gap: 14 }}>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{t("No Variant Results Loaded", "Belum Ada Hasil Varian")}</h1>
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", lineHeight: 1.6 }}>
            {t("Run a variant calling analysis from New Analysis or select a completed batch from Overview.", "Jalankan analisis dari menu Analisis Baru atau pilih batch yang sudah selesai di Ringkasan.")}
          </p>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn btn-primary" onClick={() => onNavigate("new")}>{t("New Analysis", "Analisis Baru")}</button>
            <button className="btn btn-outline" onClick={() => onNavigate("guide_sample")}>{t("Download Sample Dataset", "Unduh Dataset Contoh")}</button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", borderBottom: "1px solid var(--line)", background: "#fff", flexShrink: 0 }}>
            {[
              { lbl: t("TOTAL VARIANTS", "TOTAL VARIAN"), val: String(results.totalVariants), sub: `${results.totalSamples} ${t("sample(s)", "sampel")}`, col: "var(--ink)" },
              { lbl: "SNPs / INDELs", val: `${results.snpCount} / ${results.indelCount}`, sub: `Ploidy ${results.ploidy} · Markdup ${results.markDuplicates ? "ON" : "OFF"}`, col: "var(--accent)" },
              { lbl: t("MEAN QUAL", "RATA-RATA QUAL"), val: String(results.meanQual), sub: `Filter QUAL ≥ ${results.minQual}`, col: "var(--ink)" },
              { lbl: t("MEAN DEPTH", "RATA-RATA DEPTH"), val: `${results.meanDepth}×`, sub: `Filter DP ≥ ${results.minDepth}`, col: "var(--ok)" },
            ].map((m, i) => (
              <div key={m.lbl} style={{ padding: "14px 24px", borderLeft: i > 0 ? "1px solid var(--line)" : "none", display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--muted)", letterSpacing: "0.04em" }}>{m.lbl}</span>
                <strong style={{ fontSize: 22, fontWeight: 700, color: m.col }}>{m.val}</strong>
                <span style={{ fontSize: 12, color: "var(--subtle)" }}>{m.sub}</span>
              </div>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "18px 24px", display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <select value={sampleFilter} onChange={(e) => setSampleFilter(e.target.value)} style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid var(--line)", background: "#fff", fontSize: 12 }}>
                  <option value="ALL">{t("All Samples", "Semua Sampel")} ({results.samples.length})</option>
                  {results.samples.map((s) => <option key={s.sample_id} value={s.sample_id}>{s.sample_id} ({s.totalVariants})</option>)}
                </select>
                {(["ALL", "SNP", "INDEL"] as const).map((tp) => (
                  <button key={tp} className={`btn btn-sm ${typeFilter === tp ? "btn-primary" : "btn-outline"}`} onClick={() => setTypeFilter(tp)}>
                    {tp}
                  </button>
                ))}
              </div>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Filter chrom, pos, consequence...", "Filter kromosom, posisi...")} style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid var(--line)", background: "var(--bg-pane)", fontSize: 12, width: 220 }} />
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="flat-table">
                <thead>
                  <tr>
                    <th>{t("Sample", "Sampel")}</th>
                    <th>CHROM</th>
                    <th style={{ textAlign: "right" }}>POS</th>
                    <th>REF → ALT</th>
                    <th>TYPE</th>
                    <th style={{ textAlign: "right" }}>QUAL</th>
                    <th style={{ textAlign: "right" }}>DP</th>
                    <th style={{ textAlign: "right" }}>AF</th>
                    <th>GT</th>
                    <th>{t("Consequence (GFF3)", "Konsekuensi (GFF3)")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 500).map((v, idx) => (
                    <tr key={`${v.sample_id}-${v.chrom}-${v.pos}-${v.alt}-${idx}`}>
                      <td className="mono" style={{ fontWeight: 600 }}>{v.sample_id}</td>
                      <td className="mono">{v.chrom}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{v.pos.toLocaleString("en-US")}</td>
                      <td className="mono" style={{ fontWeight: 600 }}>{v.ref} → {v.alt}</td>
                      <td className="mono" style={{ fontSize: 11.5, color: v.type === "SNP" ? "var(--accent)" : "var(--warn)", fontWeight: 600 }}>{v.type}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{v.qual.toFixed(1)}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{v.dp}×</td>
                      <td className="mono" style={{ textAlign: "right" }}>{v.af != null ? `${v.af}%` : "—"}</td>
                      <td className="mono">{v.gt}</td>
                      <td className="mono" style={{ fontSize: 11.5, color: "var(--muted)" }}>{v.consequence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length > 500 && (
                <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 10 }}>
                  {t(`Showing first 500 of ${filtered.length} variants. Click Export CSV to inspect all rows.`, `Menampilkan 500 pertama dari ${filtered.length} varian. Klik Export CSV untuk melihat seluruh baris.`)}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </WorkbenchShell>
  );
};
