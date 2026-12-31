import React from "react";
import type { PageId, VariantResultsData } from "../types";
import { useI18n, LangSwitch } from "../i18n";
import { Icon } from "../components/Icons";
import { useToast } from "../components/Toast";

interface Props {
  results: VariantResultsData | null;
  onNavigate: (p: PageId) => void;
}

export const ReportPrintPage: React.FC<Props> = ({ results, onNavigate }) => {
  const { lang, t } = useI18n();
  const { showToast } = useToast();
  const today = new Date().toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", { day: "2-digit", month: "short", year: "numeric" });

  const handleExportPdf = async () => {
    const desktop = (window as unknown as { tbGuardDesktop?: { savePdf: (name: string) => Promise<{ saved: boolean; path?: string }> } }).tbGuardDesktop;
    if (desktop?.savePdf) {
      const fname = `${results?.batchId || "variantflow"}.report.pdf`;
      const res = await desktop.savePdf(fname);
      if (res?.saved) showToast(t(`Saved PDF: ${res.path || fname}`, `PDF tersimpan: ${res.path || fname}`), "ok");
      return;
    }
    window.print();
  };

  return (
    <div style={{ minHeight: "100vh", background: "#e5e5e2", paddingBottom: 48 }}>
      <div className="no-print" style={{ position: "sticky", top: 0, zIndex: 10, height: 56, background: "#fff", borderBottom: "1px solid var(--line)", padding: "0 28px", display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <button className="btn btn-outline btn-sm" onClick={() => onNavigate("results")}>{t("‹ Back to Variants", "‹ Kembali ke Varian")}</button>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>{t("A4 Print Preview", "Pratinjau Cetak A4")} · {results?.batchId}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <LangSwitch />
          <button className="btn btn-primary btn-sm" onClick={handleExportPdf}>
            <Icon name="printer" size={14} color="#fff" />
            <span>{t("Print / Save PDF (A4)", "Cetak / Simpan PDF (A4)")}</span>
          </button>
        </div>
      </div>

      {results && (
        <article className="a4-sheet">
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", paddingBottom: 8 }}>
                <div>
                  <h1 style={{ margin: 0, fontSize: 15, fontWeight: 700, letterSpacing: "0.02em" }}>{t("PAIRED-END VARIANT CALLING SUMMARY REPORT", "LAPORAN RINGKASAN VARIANT CALLING")}</h1>
                  <div style={{ fontSize: 11, color: "#666", marginTop: 2 }}>VariantFlow · nf-variant-calling v2.1.0 · Research Use Only</div>
                </div>
                <div style={{ textAlign: "right", fontSize: 11, color: "#444" }}>
                  <div>{t("Date", "Tanggal")}: {today}</div>
                  <div className="mono" style={{ color: "#666" }}>Batch: {results.batchId}</div>
                </div>
              </div>
              <div style={{ height: 1.5, background: "#111" }} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "7px 36px", fontSize: 11.5 }}>
              <div style={{ display: "flex", gap: 8 }}><span style={{ color: "#666", width: 130 }}>{t("Total Samples", "Total Sampel")}</span><span>:</span><strong>{results.totalSamples}</strong></div>
              <div style={{ display: "flex", gap: 8 }}><span style={{ color: "#666", width: 130 }}>{t("Total Variants", "Total Varian")}</span><span>:</span><strong>{results.totalVariants} ({results.snpCount} SNPs · {results.indelCount} Indels)</strong></div>
              <div style={{ display: "flex", gap: 8 }}><span style={{ color: "#666", width: 130 }}>Ploidy / Markdup</span><span>:</span><span className="mono">{results.ploidy} / {results.markDuplicates ? "ON" : "OFF"}</span></div>
              <div style={{ display: "flex", gap: 8 }}><span style={{ color: "#666", width: 130 }}>Filters (QUAL / DP)</span><span>:</span><span className="mono">≥ {results.minQual} / ≥ {results.minDepth}×</span></div>
            </div>

            <div>
              <h2 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700 }}>{t("1. Per-Sample Alignment & Variant Summary", "1. Ringkasan Alignment & Varian per Sampel")}</h2>
              <table className="booktabs">
                <thead>
                  <tr>
                    <th>{t("Sample ID", "ID Sampel")}</th>
                    <th style={{ textAlign: "right" }}>Reads</th>
                    <th style={{ textAlign: "right" }}>Mapped</th>
                    <th style={{ textAlign: "right" }}>Duplicates</th>
                    <th style={{ textAlign: "right" }}>SNPs</th>
                    <th style={{ textAlign: "right" }}>Indels</th>
                  </tr>
                </thead>
                <tbody>
                  {results.samples.map((s) => (
                    <tr key={s.sample_id}>
                      <td className="mono" style={{ fontWeight: 600 }}>{s.sample_id}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{s.totalReads.toLocaleString("en-US")}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{s.mappedPct.toFixed(2)}%</td>
                      <td className="mono" style={{ textAlign: "right" }}>{s.duplicates.toLocaleString("en-US")}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{s.snps}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{s.indels}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h2 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700 }}>{t("2. Top Filtered Variants (Normalized VCF)", "2. Daftar Varian Terfilter (VCF Ternormalisasi)")}</h2>
              <table className="booktabs">
                <thead>
                  <tr>
                    <th>Sample</th>
                    <th>CHROM : POS</th>
                    <th>REF → ALT</th>
                    <th>Type</th>
                    <th style={{ textAlign: "right" }}>QUAL</th>
                    <th style={{ textAlign: "right" }}>DP</th>
                    <th>GT</th>
                  </tr>
                </thead>
                <tbody>
                  {results.variants.slice(0, 25).map((v, i) => (
                    <tr key={`${v.sample_id}-${v.pos}-${i}`}>
                      <td className="mono">{v.sample_id}</td>
                      <td className="mono">{v.chrom}:{v.pos}</td>
                      <td className="mono" style={{ fontWeight: 600 }}>{v.ref} → {v.alt}</td>
                      <td className="mono">{v.type}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{v.qual.toFixed(1)}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{v.dp}×</td>
                      <td className="mono">{v.gt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <footer style={{ borderTop: "1px solid #d4d4d4", paddingTop: 10, display: "flex", justifyContent: "space-between", fontSize: 10, color: "#666" }}>
            <span className="mono">Nextflow DSL2 · BWA 0.7.19 · Samtools 1.22.1 · BCFtools 1.25 · MultiQC 1.35</span>
            <span>Research Use Only</span>
          </footer>
        </article>
      )}
    </div>
  );
};
