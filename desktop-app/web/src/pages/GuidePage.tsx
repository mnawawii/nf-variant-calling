import React, { useEffect, useState } from "react";
import type { EnvStatus, PageId } from "../types";
import { api } from "../api";
import { useI18n, LangSwitch } from "../i18n";
import { Icon, StatusDot } from "../components/Icons";
import { useToast } from "../components/Toast";

interface Props {
  tab: "workflow" | "install" | "sample";
  env: EnvStatus | null;
  setupLogs: string[];
  setupBusyTarget: string | null;
  onSetSetupBusy: (target: string | null) => void;
  onClearSetupLogs: () => void;
  onRefreshEnv: () => void;
  onNavigate: (p: PageId) => void;
  onRunSmokeTest: () => void;
  onUseSampleFolder: (folder: string) => void;
}

export const GuidePage: React.FC<Props> = ({
  tab, env, setupLogs, setupBusyTarget, onSetSetupBusy, onClearSetupLogs, onRefreshEnv, onNavigate, onRunSmokeTest, onUseSampleFolder,
}) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const [section, setSection] = useState<"workflow" | "install" | "sample">(tab);
  const [sampleFiles, setSampleFiles] = useState<{ name: string; sizeBytes: number }[]>([]);
  const [savedFolder, setSavedFolder] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setSection(tab); }, [tab]);
  useEffect(() => { api.listSampleData().then((r) => setSampleFiles(r.files || [])).catch(() => {}); }, []);

  const handleInstallNextflow = async () => {
    onClearSetupLogs();
    onSetSetupBusy("nextflow");
    try { await api.installNextflow(); } catch { onSetSetupBusy(null); }
  };

  const handlePullContainers = async () => {
    onClearSetupLogs();
    onSetSetupBusy("containers");
    try { await api.pullContainers(env?.container.engine || "docker"); } catch { onSetSetupBusy(null); }
  };

  const handleSaveSample = async () => {
    setSaving(true);
    try {
      const desktop = (window as unknown as { tbGuardDesktop?: { pickFolder: () => Promise<string | null> } }).tbGuardDesktop;
      const chosen = desktop?.pickFolder ? await desktop.pickFolder() : "";
      const res = await api.saveSampleFolder(chosen || "");
      if (res.saved) {
        setSavedFolder(res.folder);
        showToast(t(`Saved sample dataset to ${res.folder}`, `Dataset contoh tersimpan di ${res.folder}`), "ok");
      }
    } finally {
      setSaving(false);
    }
  };

  const toc = [
    { id: "workflow" as const, label: t("Quick Workflow", "Alur Kerja Singkat") },
    { id: "install" as const, label: t("Tools & Environment Setup", "Instalasi & Komponen Tools") },
    { id: "sample" as const, label: t("Sample Dataset & FASTQ Prep", "Dataset Contoh & Persiapan FASTQ") },
  ];

  return (
    <div style={{ display: "flex", height: "100vh", background: "var(--bg-white)" }}>
      <aside className="wb-rail" style={{ width: 256 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "2px 8px" }}>
            <span className="mono" style={{ width: 24, height: 24, borderRadius: 5, background: "var(--ink)", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>VF</span>
            <span style={{ fontSize: 14, fontWeight: 700 }}>{t("VariantFlow Guide", "Panduan VariantFlow")}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 10, fontWeight: 600, color: "var(--subtle)", letterSpacing: "0.06em", padding: "0 10px 4px" }}>{t("CONTENTS", "DAFTAR ISI")}</span>
            {toc.map((item) => (
              <button key={item.id} className={`nav-item ${section === item.id ? "active" : ""}`} onClick={() => setSection(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ borderTop: "1px solid var(--line)", padding: "12px 8px 4px" }}>
          <button onClick={() => onNavigate("welcome")} style={{ border: "none", background: "transparent", color: "var(--muted)", fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0 }}>
            {t("‹ Back to Welcome", "‹ Kembali ke Selamat Datang")}
          </button>
        </div>
      </aside>

      <div className="wb-main">
        <header className="wb-topbar">
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>
            {t("User Guide", "Panduan Penggunaan")} / {toc.find((x) => x.id === section)?.label}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <LangSwitch />
            <button className="btn btn-primary" onClick={() => onNavigate("home")}>{t("Start Using VariantFlow →", "Mulai Gunakan VariantFlow →")}</button>
          </div>
        </header>

        <main className="wb-content" style={{ display: "flex", justifyContent: "center" }}>
          <div style={{ width: "100%", maxWidth: 800, display: "flex", flexDirection: "column", gap: 22 }}>
            {section === "workflow" && (
              <>
                <div>
                  <h1 style={{ margin: "0 0 6px", fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em" }}>{t("Variant Calling in 4 Steps", "Pemanggilan Varian dalam 4 Langkah")}</h1>
                  <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", lineHeight: 1.6 }}>
                    {t("Run FastQC, fastp, BWA-MEM + Samtools markdup, BCFtools normalized variant calling, and MultiQC without typing CLI commands.", "Jalankan FastQC, fastp, BWA-MEM + Samtools markdup, BCFtools normalisasi, dan MultiQC tanpa mengetik perintah CLI.")}
                  </p>
                </div>
                <div style={{ borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
                  {[
                    ["01", t("Prepare paired FASTQ files & Reference FASTA", "Siapkan pasangan FASTQ & Reference FASTA"), t("Put *_R1.fastq.gz / *_R2.fastq.gz in a folder along with your reference .fa/.fasta genome (or download our bundled 50 kb synthetic dataset).", "Letakkan *_R1.fastq.gz / *_R2.fastq.gz dalam satu folder beserta referensi .fa/.fasta (atau unduh dataset sintetis 50 kb bawaan).")],
                    ["02", t("Configure Ploidy, Markdup & Filters", "Atur Ploidy, Markdup & Filter"), t("Choose Diploid (2) or Haploid (1 for bacteria), toggle PCR duplicate marking, and optionally attach a target BED or GFF3 annotation file.", "Pilih Diploid (2) atau Haploid (1 untuk bakteri), atur penandaan duplikat PCR, serta lampirkan BED target atau GFF3 anotasi opsional.")],
                    ["03", t("Monitor Live Progress (-resume safe)", "Pantau Progres Langsung (-resume aman)"), t("Every step runs inside digest-pinned BioContainers. Stop anytime and resume without repeating completed tasks.", "Semua proses berjalan dalam BioContainers digest-pinned. Aman dijeda dan dilanjutkan kapan saja.")],
                    ["04", t("Inspect Variants, Export CSV / VCF & A4 PDF", "Tinjau Varian, Ekspor CSV / VCF & PDF A4"), t("Filter SNPs and Indels interactively, open the full MultiQC HTML report, download merged VCF, export Excel CSV, or print an A4 summary report.", "Filter SNP/Indel interaktif, buka laporan MultiQC HTML, unduh VCF gabungan, ekspor CSV Excel, atau cetak laporan A4 PDF.")],
                  ].map(([num, title, desc], i) => (
                    <div key={num} style={{ display: "flex", gap: 24, padding: "18px 0", borderTop: i > 0 ? "1px solid var(--line-soft)" : "none" }}>
                      <span className="mono" style={{ fontSize: 22, fontWeight: 700, color: "var(--subtle)", width: 38 }}>{num}</span>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <strong style={{ fontSize: 15 }}>{title}</strong>
                        <p style={{ margin: 0, fontSize: 14, color: "var(--body)", lineHeight: 1.6 }}>{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <button onClick={() => setSection("sample")} style={{ border: "none", background: "none", color: "var(--accent)", fontWeight: 600, fontSize: 13, cursor: "pointer", padding: 0 }}>
                    {t("Download Sample Dataset →", "Unduh Dataset Contoh →")}
                  </button>
                  <button className="btn btn-primary" onClick={() => onNavigate("home")}>{t("Continue to Workspace →", "Lanjut ke Workspace →")}</button>
                </div>
              </>
            )}

            {section === "install" && (
              <>
                <div>
                  <h1 style={{ margin: "0 0 6px", fontSize: 26, fontWeight: 700 }}>{t("Tools & Environment Setup", "Instalasi & Komponen Tools")}</h1>
                  <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", lineHeight: 1.6 }}>
                    {t("Verify Docker/Podman, install Nextflow & nf-variant-calling v2.1, and pull the pinned BioContainers once.", "Pastikan Docker/Podman aktif, pasang Nextflow & nf-variant-calling v2.1, lalu tarik BioContainers cukup sekali.")}
                  </p>
                </div>
                <div style={{ borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 20, padding: "16px 0", alignItems: "flex-start" }}>
                    <div style={{ display: "flex", gap: 20 }}>
                      <span className="mono" style={{ fontSize: 20, fontWeight: 700, color: "var(--subtle)", width: 34 }}>01</span>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
                          <strong style={{ fontSize: 15 }}>Docker Engine / Podman ({env?.os.label || "Linux"})</strong>
                          <StatusDot label={env?.container.ok ? env.container.detail : t("Inactive", "Belum aktif")} color={env?.container.ok ? "var(--ok)" : "var(--warn)"} textColor={env?.container.ok ? "var(--ok)" : "var(--warn)"} />
                        </div>
                        <p style={{ margin: 0, fontSize: 13, color: "var(--body)", maxWidth: 520 }}>{t("Required to run isolated BioContainers.", "Dibutuhkan untuk menjalankan kontainer BioContainers.")}</p>
                      </div>
                    </div>
                    <button className="btn btn-outline btn-sm" onClick={onRefreshEnv}>{t("Re-check", "Cek Ulang")}</button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", gap: 20, padding: "16px 0", borderTop: "1px solid var(--line-soft)", alignItems: "flex-start" }}>
                    <div style={{ display: "flex", gap: 20 }}>
                      <span className="mono" style={{ fontSize: 20, fontWeight: 700, color: "var(--subtle)", width: 34 }}>02</span>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
                          <strong style={{ fontSize: 15 }}>{t("Nextflow & Pipeline Repository", "Nextflow & Repository Pipeline")}</strong>
                          <StatusDot label={env?.nextflow.ok && env?.pipeline.ok ? t("Installed", "Terpasang") : t("Setup needed", "Perlu pasang")} color={env?.nextflow.ok && env?.pipeline.ok ? "var(--ok)" : "var(--accent)"} textColor={env?.nextflow.ok && env?.pipeline.ok ? "var(--ok)" : "var(--accent)"} />
                        </div>
                        <p style={{ margin: 0, fontSize: 13, color: "var(--body)", maxWidth: 520 }}>{t("Installs Nextflow and syncs mnawawii/nf-variant-calling (v2.1.0).", "Memasang Nextflow dan menyinkronkan mnawawii/nf-variant-calling (v2.1.0).")}</p>
                      </div>
                    </div>
                    <button className="btn btn-primary btn-sm" disabled={setupBusyTarget === "nextflow"} onClick={handleInstallNextflow}>
                      <Icon name="download" size={13} color="#fff" />
                      <span>{setupBusyTarget === "nextflow" ? t("Installing...", "Memasang...") : t("Auto Install", "Pasang Otomatis")}</span>
                    </button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", gap: 20, padding: "16px 0", borderTop: "1px solid var(--line-soft)", alignItems: "flex-start" }}>
                    <div style={{ display: "flex", gap: 20 }}>
                      <span className="mono" style={{ fontSize: 20, fontWeight: 700, color: "var(--subtle)", width: 34 }}>03</span>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
                          <strong style={{ fontSize: 15 }}>BioContainers (~1.4 GB)</strong>
                          <StatusDot label={env?.biocontainers.ok ? t("Cached locally", "Tersedia lokal") : t("Ready to pull", "Siap unduh")} color={env?.biocontainers.ok ? "var(--ok)" : "var(--accent)"} textColor={env?.biocontainers.ok ? "var(--ok)" : "var(--accent)"} />
                        </div>
                        <p style={{ margin: 0, fontSize: 13, color: "var(--body)", maxWidth: 520 }}>FastQC 0.13, fastp 1.4, BWA 0.7.19 + Samtools 1.22.1, BCFtools 1.25, MultiQC 1.35.</p>
                      </div>
                    </div>
                    <button className="btn btn-outline btn-sm" disabled={setupBusyTarget === "containers"} onClick={handlePullContainers}>
                      <Icon name="download" size={13} />
                      <span>{setupBusyTarget === "containers" ? t("Pulling...", "Mengunduh...") : t("Pull Containers", "Unduh Kontainer")}</span>
                    </button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", gap: 20, padding: "16px 0", borderTop: "1px solid var(--line-soft)", alignItems: "flex-start" }}>
                    <div style={{ display: "flex", gap: 20 }}>
                      <span className="mono" style={{ fontSize: 20, fontWeight: 700, color: "var(--subtle)", width: 34 }}>04</span>
                      <div>
                        <strong style={{ fontSize: 15, display: "block", marginBottom: 4 }}>{t("Quick Verification (~1 min)", "Verifikasi Cepat (~1 menit)")}</strong>
                        <p style={{ margin: 0, fontSize: 13, color: "var(--body)", maxWidth: 520 }}>{t("Runs the built-in 50 kb synthetic test (5 planted SNPs) to verify everything end-to-end.", "Menjalankan uji sintetis 50 kb (5 SNP tertanam) untuk memastikan seluruh pipeline berjalan normal.")}</p>
                      </div>
                    </div>
                    <button className="btn btn-outline btn-sm" onClick={onRunSmokeTest}>
                      <Icon name="flask" size={13} />
                      <span>{t("Run Smoke Test", "Jalankan Uji Coba")}</span>
                    </button>
                  </div>
                </div>

                {setupLogs.length > 0 && (
                  <pre className="mono" style={{ margin: 0, padding: 14, background: "var(--bg-pane)", border: "1px solid var(--line)", borderRadius: 6, fontSize: 11.5, maxHeight: 180, overflowY: "auto", color: "var(--body)" }}>
                    {setupLogs.join("\n")}
                  </pre>
                )}
              </>
            )}

            {section === "sample" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                <div>
                  <h1 style={{ margin: "0 0 6px", fontSize: 24, fontWeight: 700 }}>{t("Sample Dataset & FASTQ Preparation", "Dataset Contoh & Persiapan FASTQ")}</h1>
                  <p style={{ margin: 0, color: "var(--body)", lineHeight: 1.65 }}>
                    {t(
                      "Place paired Illumina reads (*_R1.fastq.gz / *_R2.fastq.gz) in a folder alongside your reference genome (.fa/.fasta). Below is a bundled 50 kb synthetic dataset with 5 planted homozygous SNPs so you can test VariantFlow right away.",
                      "Letakkan pasangan file Illumina (*_R1.fastq.gz / *_R2.fastq.gz) di dalam satu folder bersama genom referensi (.fa/.fasta). Di bawah ini tersedia dataset sintetis 50 kb dengan 5 SNP tertanam agar Anda dapat langsung mencoba VariantFlow."
                    )}
                  </p>
                </div>

                <div style={{ border: "1px solid var(--line)", borderRadius: 8, background: "var(--bg-pane)", padding: "20px 22px", display: "flex", flexDirection: "column", gap: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
                    <div>
                      <strong style={{ fontSize: 15, display: "block", marginBottom: 4 }}>
                        {t("Bundled Synthetic Test Dataset (50 kb · 5 Planted SNPs)", "Dataset Uji Sintetis Bawaan (50 kb · 5 SNP Tertanam)")}
                      </strong>
                      <p style={{ margin: 0, fontSize: 13, color: "var(--body)", lineHeight: 1.55 }}>
                        {t("Includes sample1_R1.fastq.gz, sample1_R2.fastq.gz, and ref.fa (~770 KB total). Works 100% offline.", "Berisi sample1_R1.fastq.gz, sample1_R2.fastq.gz, dan ref.fa (total ~770 KB). Dapat digunakan 100% offline.")}
                      </p>
                    </div>
                    <button className="btn btn-primary btn-sm" disabled={saving || sampleFiles.length === 0} onClick={handleSaveSample} style={{ whiteSpace: "nowrap" }}>
                      <Icon name="download" size={13} color="#fff" />
                      <span>{saving ? t("Saving...", "Menyimpan...") : t("Save Dataset to Folder…", "Simpan ke Folder…")}</span>
                    </button>
                  </div>

                  {sampleFiles.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                      {sampleFiles.map((f) => (
                        <div key={f.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <div>
                            <code className="mono" style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>{f.name}</code>
                            <span className="mono" style={{ fontSize: 11.5, color: "var(--muted)", marginLeft: 10 }}>{(f.sizeBytes / 1024).toFixed(0)} KB</span>
                          </div>
                          <a href={`/api/sample-data/download?file=${encodeURIComponent(f.name)}`} download={f.name} className="btn btn-outline btn-sm" style={{ textDecoration: "none", fontSize: 11.5 }}>
                            {t("Download", "Unduh")}
                          </a>
                        </div>
                      ))}
                    </div>
                  )}

                  {savedFolder && (
                    <div className="left-callout ok" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                      <div>
                        <strong style={{ fontSize: 12.5, display: "block" }}>{t("Saved sample dataset to:", "Dataset contoh tersimpan di:")}</strong>
                        <code className="mono" style={{ fontSize: 11.5, color: "var(--body)" }}>{savedFolder}</code>
                      </div>
                      <button className="btn btn-primary btn-sm" onClick={() => onUseSampleFolder(savedFolder)}>
                        {t("Open in New Analysis →", "Buka di Analisis Baru →")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
