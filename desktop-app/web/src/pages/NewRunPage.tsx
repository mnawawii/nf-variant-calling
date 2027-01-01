import React, { useEffect, useState } from "react";
import type { EnvStatus, PageId } from "../types";
import { api } from "../api";
import { useI18n } from "../i18n";
import { WorkbenchShell } from "../components/WorkbenchShell";
import { Icon, StatusDot } from "../components/Icons";
import { useToast } from "../components/Toast";

interface Props {
  env: EnvStatus | null;
  initialFolder?: string;
  onNavigate: (p: PageId) => void;
  onLaunchRun: (payload: Record<string, unknown>) => void;
}

export const NewRunPage: React.FC<Props> = ({ env, initialFolder, onNavigate, onLaunchRun }) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const isDesktop = Boolean((window as unknown as { tbGuardDesktop?: { isDesktop?: boolean } }).tbGuardDesktop?.isDesktop);
  const [batchId, setBatchId] = useState(`VC-BATCH-${new Date().toISOString().slice(5, 10).replace("-", "")}`);
  const [folderPath, setFolderPath] = useState(initialFolder || "");
  const [referencePath, setReferencePath] = useState("");
  const [regionsBed, setRegionsBed] = useState("");
  const [gffPath, setGffPath] = useState("");
  const [ploidy, setPloidy] = useState<1 | 2>(2);
  const [markDuplicates, setMarkDuplicates] = useState(true);
  const [minQual, setMinQual] = useState(20);
  const [minDepth, setMinDepth] = useState(5);
  const [samples, setSamples] = useState<{ sample_id: string; fastq_1: string; fastq_2: string }[]>([]);
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  const handleScanFolder = async (target?: string) => {
    const p = (target ?? folderPath).trim();
    if (!p) return;
    const res = await api.scanFolder(p);
    if (res.error) {
      setScanMsg(res.error);
      showToast(res.error, "err");
    } else {
      setSamples(res.samples);
      if (res.referenceGuess && !referencePath) setReferencePath(res.referenceGuess);
      const msg = t(`Detected ${res.samples.length} paired FASTQ samples.`, `Ditemukan ${res.samples.length} pasangan sampel FASTQ.`);
      setScanMsg(msg);
      showToast(msg, res.samples.length > 0 ? "ok" : "info");
    }
  };

  useEffect(() => {
    if (initialFolder) {
      setFolderPath(initialFolder);
      handleScanFolder(initialFolder);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFolder]);

  const pickFolder = async () => {
    const desktop = (window as unknown as { tbGuardDesktop?: { pickFolder: () => Promise<string | null> } }).tbGuardDesktop;
    if (!desktop?.pickFolder) return;
    const chosen = await desktop.pickFolder();
    if (chosen) { setFolderPath(chosen); await handleScanFolder(chosen); }
  };

  const pickFile = async (title: string, exts: string[], setter: (v: string) => void) => {
    const desktop = (window as unknown as { tbGuardDesktop?: { pickFile?: (opts: Record<string, unknown>) => Promise<string | null> } }).tbGuardDesktop;
    if (!desktop?.pickFile) return;
    const chosen = await desktop.pickFile({ title, filters: [{ name: title, extensions: exts }] });
    if (chosen) setter(chosen);
  };

  const hasSamples = samples.length > 0;
  const hasReference = referencePath.trim().length > 0;
  const canRunLocal = hasSamples && hasReference;
  const missingRefOnly = hasSamples && !hasReference;

  return (
    <WorkbenchShell
      active="new"
      onNavigate={onNavigate}
      env={env}
      noPad
      topLeft={<><strong style={{ fontSize: 15 }}>{t("New Analysis", "Analisis Baru")}</strong><span className="mono" style={{ fontSize: 13, color: "var(--muted)" }}>/ {batchId}</span></>}
      topRight={<button className="btn btn-outline" onClick={() => onNavigate("home")}>{t("Cancel", "Batal")}</button>}
    >
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        <div style={{ flex: 1, overflowY: "auto", padding: "28px 32px", display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 16 }}>{t(`Input Reads (${samples.length} paired samples)`, `Input Read (${samples.length} sampel berpasangan)`)}</strong>
            <StatusDot label="Samplesheet v1" color="var(--ok)" textColor="var(--muted)" />
          </div>

          <div style={{ background: "var(--bg-pane)", border: "1px dashed var(--line-strong)", borderRadius: 8, padding: "18px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", gap: 8 }}>
              <input value={folderPath} onChange={(e) => setFolderPath(e.target.value)} placeholder="/path/to/fastq_folder" className="mono" style={{ flex: 1, padding: "8px 12px", borderRadius: 6, border: "1px solid var(--line-strong)", fontSize: 12.5, background: "#fff" }} />
              <button className="btn btn-outline btn-sm" onClick={() => handleScanFolder()}>{t("Scan Folder", "Pindai Folder")}</button>
              {isDesktop && <button className="btn btn-primary btn-sm" onClick={pickFolder}>{t("Browse Folder…", "Pilih Folder…")}</button>}
            </div>
            {scanMsg && <span style={{ fontSize: 12, color: "var(--accent)" }}>{scanMsg}</span>}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: missingRefOnly ? "var(--warn)" : "var(--body)" }}>{t("Reference Genome FASTA (.fa / .fasta) *", "Genom Referensi FASTA (.fa / .fasta) *")}</span>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                value={referencePath}
                onChange={(e) => setReferencePath(e.target.value)}
                placeholder="/path/to/reference.fa"
                className="mono"
                style={{
                  flex: 1,
                  padding: "8px 12px",
                  borderRadius: 6,
                  border: missingRefOnly ? "1.5px solid var(--warn)" : "1px solid var(--line-strong)",
                  fontSize: 12.5,
                  background: missingRefOnly ? "#FFFBEB" : "#fff",
                }}
              />
              {isDesktop && (
                <button
                  className={missingRefOnly ? "btn btn-primary btn-sm" : "btn btn-outline btn-sm"}
                  onClick={() => pickFile("Select Reference FASTA", ["fa", "fasta", "fna"], setReferencePath)}
                >
                  {t("Browse…", "Pilih…")}
                </button>
              )}
            </div>
            {missingRefOnly && (
              <span style={{ fontSize: 12, color: "var(--warn)", fontWeight: 500 }}>
                {t(
                  `Required to run your ${samples.length} detected samples. Click "Browse…" to select a reference FASTA file.`,
                  `Wajib diisi untuk menjalankan ${samples.length} sampel terdeteksi. Klik "Pilih…" untuk memilih file referensi FASTA.`
                )}
              </span>
            )}
          </div>

          {samples.length > 0 ? (
            <table className="flat-table">
              <thead><tr><th>{t("Sample ID", "ID Sampel")}</th><th>Read 1</th><th>Read 2</th><th style={{ textAlign: "right" }}>Status</th></tr></thead>
              <tbody>
                {samples.map((s) => (
                  <tr key={s.sample_id}>
                    <td className="mono" style={{ fontWeight: 600 }}>{s.sample_id}</td>
                    <td className="mono" style={{ fontSize: 12 }}>{s.fastq_1.split("/").pop()}</td>
                    <td className="mono" style={{ fontSize: 12 }}>{s.fastq_2.split("/").pop()}</td>
                    <td style={{ textAlign: "right", color: "var(--ok)", fontWeight: 600, fontSize: 12 }}>{t("Paired", "Cocok")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ border: "1px dashed var(--line-strong)", borderRadius: 8, padding: "26px 20px", textAlign: "center", background: "var(--bg-pane)" }}>
              <strong style={{ fontSize: 13.5, display: "block", marginBottom: 4 }}>{t("No FASTQ folder selected yet", "Belum ada folder FASTQ dipilih")}</strong>
              <p style={{ margin: "0 auto 12px", fontSize: 12.5, color: "var(--muted)", maxWidth: 420 }}>
                {t("Select a folder above or download the bundled 50 kb synthetic dataset from the User Guide.", "Pilih folder di atas atau unduh dataset sintetis 50 kb di Panduan Penggunaan.")}
              </p>
              <button className="btn btn-outline btn-sm" onClick={() => onNavigate("guide_sample")}>{t("Download Sample Dataset", "Unduh Dataset Contoh")}</button>
            </div>
          )}
        </div>

        <aside style={{ width: 416, flexShrink: 0, background: "var(--bg-pane)", borderLeft: "1px solid var(--line)", padding: 28, display: "flex", flexDirection: "column", justifyContent: "space-between", overflowY: "auto" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <strong style={{ fontSize: 16 }}>{t("Variant Calling Settings", "Pengaturan Variant Calling")}</strong>

            <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--body)" }}>{t("Batch Name", "Nama Batch")}</span>
              <input value={batchId} onChange={(e) => setBatchId(e.target.value)} className="mono" style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--line-strong)", fontSize: 13, background: "#fff" }} />
            </label>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--body)" }}>Ploidy</span>
              <div style={{ display: "flex", gap: 4, background: "var(--bg-hover)", padding: 3, borderRadius: 7, border: "1px solid var(--line)" }}>
                {([2, 1] as const).map((p) => (
                  <button key={p} onClick={() => setPloidy(p)} style={{ flex: 1, padding: "6px 8px", borderRadius: 5, border: ploidy === p ? "1px solid var(--line)" : "1px solid transparent", background: ploidy === p ? "#fff" : "transparent", fontSize: 12, fontWeight: ploidy === p ? 600 : 500, cursor: "pointer" }}>
                    {p === 2 ? t("Diploid (2)", "Diploid (2)") : t("Haploid (1 · Bacteria)", "Haploid (1 · Bakteri)")}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--body)" }}>Min QUAL</span>
                <input type="number" min={0} value={minQual} onChange={(e) => setMinQual(Number(e.target.value))} className="mono" style={{ padding: "7px 10px", borderRadius: 6, border: "1px solid var(--line-strong)", fontSize: 12.5, background: "#fff" }} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--body)" }}>Min Depth (DP)</span>
                <input type="number" min={1} value={minDepth} onChange={(e) => setMinDepth(Number(e.target.value))} className="mono" style={{ padding: "7px 10px", borderRadius: 6, border: "1px solid var(--line-strong)", fontSize: 12.5, background: "#fff" }} />
              </label>
            </div>

            <label style={{ display: "flex", gap: 10, cursor: "pointer", alignItems: "flex-start", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              <input type="checkbox" checked={markDuplicates} onChange={(e) => setMarkDuplicates(e.target.checked)} style={{ marginTop: 3, accentColor: "var(--ink)" }} />
              <div>
                <strong style={{ fontSize: 13, display: "block" }}>{t("Mark PCR Duplicates (samtools markdup)", "Tandai Duplikat PCR (samtools markdup)")}</strong>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>{t("Recommended for WGS; uncheck for amplicon sequencing.", "Disarankan untuk WGS; matikan untuk sekuensing amplikon.")}</span>
              </div>
            </label>

            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--body)" }}>{t("Target Regions BED (Optional)", "Target Regions BED (Opsional)")}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <input value={regionsBed} onChange={(e) => setRegionsBed(e.target.value)} placeholder="/path/to/targets.bed" className="mono" style={{ flex: 1, padding: "7px 10px", borderRadius: 6, border: "1px solid var(--line-strong)", fontSize: 11.5, background: "#fff" }} />
                {isDesktop && <button type="button" className="btn btn-outline btn-sm" onClick={() => pickFile("Select Target BED", ["bed"], setRegionsBed)}>{t("Browse…", "Pilih…")}</button>}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--body)" }}>{t("Annotation GFF3 (Optional · bcftools csq)", "Anotasi GFF3 (Opsional · bcftools csq)")}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <input value={gffPath} onChange={(e) => setGffPath(e.target.value)} placeholder="/path/to/genes.gff3" className="mono" style={{ flex: 1, padding: "7px 10px", borderRadius: 6, border: "1px solid var(--line-strong)", fontSize: 11.5, background: "#fff" }} />
                {isDesktop && <button type="button" className="btn btn-outline btn-sm" onClick={() => pickFile("Select GFF3 Annotation", ["gff", "gff3"], setGffPath)}>{t("Browse…", "Pilih…")}</button>}
              </div>
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            {!canRunLocal && (
              <div style={{ fontSize: 12, color: missingRefOnly ? "var(--warn)" : "var(--muted)", background: missingRefOnly ? "#FFFBEB" : "var(--bg-hover)", border: `1px solid ${missingRefOnly ? "#FDE68A" : "var(--line)"}`, borderRadius: 6, padding: "8px 10px", lineHeight: 1.45 }}>
                {missingRefOnly
                  ? t("Reference Genome FASTA (.fa / .fasta) is required before running your samples.", "Genom Referensi FASTA (.fa / .fasta) wajib dipilih sebelum menjalankan sampel Anda.")
                  : !hasSamples && hasReference
                    ? t("Select a folder containing paired FASTQ files (_R1/_R2) to start.", "Pilih folder berisi file FASTQ berpasangan (_R1/_R2) untuk memulai.")
                    : t("Select a FASTQ folder and a Reference Genome FASTA to start.", "Pilih folder FASTQ dan Genom Referensi FASTA untuk memulai.")}
              </div>
            )}
            <button
              className="btn btn-primary"
              disabled={!canRunLocal}
              style={{ width: "100%", padding: "11px 16px", opacity: canRunLocal ? 1 : 0.48, cursor: canRunLocal ? "pointer" : "not-allowed" }}
              onClick={() => {
                if (!canRunLocal) return;
                onLaunchRun({
                  batchId,
                  mode: "local",
                  engine: env?.container.engine || "docker",
                  samples,
                  reference: referencePath.trim(),
                  ploidy,
                  markDuplicates,
                  minQual,
                  minDepth,
                  regionsBed: regionsBed.trim(),
                  gff: gffPath.trim(),
                });
              }}
            >
              {hasSamples
                ? t(`Run Variant Calling (${samples.length} Samples)`, `Jalankan Variant Calling (${samples.length} Sampel)`)
                : t("Run Variant Calling", "Jalankan Variant Calling")}
            </button>
            {!hasSamples && (
              <button
                className="btn btn-outline btn-sm"
                style={{ width: "100%" }}
                onClick={() => onLaunchRun({ batchId, mode: "smoke_test", engine: env?.container.engine || "docker" })}
              >
                {t("Or Run Built-in 50 kb Smoke Test (Demo)", "Atau Jalankan Uji Coba Bawaan 50 kb (Demo)")}
              </button>
            )}
          </div>
        </aside>
      </div>
    </WorkbenchShell>
  );
};
