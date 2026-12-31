import React from "react";
import type { EnvStatus, PageId } from "../types";
import { useI18n, LangSwitch } from "../i18n";
import { Icon, StatusDot } from "../components/Icons";

interface Props {
  env: EnvStatus | null;
  onNavigate: (p: PageId) => void;
  onRefreshEnv: () => void;
}

export const WelcomePage: React.FC<Props> = ({ env, onNavigate, onRefreshEnv }) => {
  const { t } = useI18n();

  return (
    <div style={{ display: "flex", height: "100vh", background: "var(--bg-white)" }}>
      <div style={{ flex: "0 0 56%", padding: "56px 72px 44px", display: "flex", flexDirection: "column", justifyContent: "space-between", borderRight: "1px solid var(--line)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="mono" style={{ width: 28, height: 28, borderRadius: 6, background: "var(--ink)", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700 }}>
              VF
            </span>
            <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.02em" }}>VariantFlow</span>
            <span className="mono" style={{ fontSize: 12, color: "var(--subtle)" }}>v1.0 · nf-variant-calling v2.1</span>
          </div>
          <LangSwitch />
        </div>

        <div style={{ maxWidth: 580, display: "flex", flexDirection: "column", gap: 22 }}>
          <h1 style={{ margin: 0, fontSize: 36, lineHeight: 1.24, fontWeight: 700, letterSpacing: "-0.03em" }}>
            {t("Paired-end variant calling", "Pemanggilan varian genom")}
            <br />
            {t("without the command line.", "tanpa baris perintah.")}
          </h1>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65, color: "var(--body)" }}>
            {t(
              "A local desktop workbench for running nf-variant-calling (Nextflow DSL2 · FastQC, fastp, BWA-MEM, Samtools markdup, BCFtools normalized calling & merging, and MultiQC) — from FASTQ & Reference FASTA to Excel CSV and print-ready A4 PDF reports.",
              "Antarmuka lokal untuk menjalankan pipeline nf-variant-calling (Nextflow DSL2 · FastQC, fastp, BWA-MEM, Samtools markdup, BCFtools normalisasi & merge, serta MultiQC) — dari FASTQ & Reference FASTA hingga tabel CSV Excel dan laporan PDF A4."
            )}
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 6 }}>
            <button className="btn btn-primary btn-lg" onClick={() => onNavigate("guide")}>
              <Icon name="book" size={15} color="#fff" />
              <span>{t("Open User Guide →", "Buka Panduan Penggunaan →")}</span>
            </button>
            <button className="btn btn-outline btn-lg" onClick={() => onNavigate("home")}>
              {t("Go to Workspace", "Langsung ke Workspace")}
            </button>
          </div>
        </div>

        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
          <p style={{ margin: 0, fontSize: 12, color: "var(--muted)", lineHeight: 1.6, maxWidth: 600 }}>
            {t(
              "Research Use Only — Not a validated clinical diagnostic tool and must not be used for patient diagnosis or treatment decisions.",
              "Khusus Penelitian (Research Use Only) — Tidak divalidasi sebagai alat diagnostik klinis dan tidak boleh digunakan untuk keputusan diagnosis atau pengobatan pasien."
            )}
          </p>
        </div>
      </div>

      <div style={{ flex: 1, background: "var(--bg-pane)", padding: "56px 56px 44px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--subtle)", letterSpacing: "0.06em" }}>
            {t("COMPONENT & SETUP STATUS", "STATUS KOMPONEN & INSTALASI")} ({env?.os.label || "Linux"})
          </span>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{t("Automated Pipeline Environment", "Lingkungan Pipeline Otomatis")}</h2>
          <p style={{ margin: 0, fontSize: 13, color: "var(--body)", lineHeight: 1.6 }}>
            {t("All bioinformatics tools run inside digest-pinned BioContainers so you never have to install them manually.", "Semua perangkat bioinformatika dijalankan melalui kontainer BioContainers digest-pinned tanpa instalasi manual.")}
          </p>
        </div>

        <div style={{ borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
          {[
            {
              title: "Nextflow & Java",
              sub: env?.nextflow.ok ? `${env.nextflow.detail} · ${env.java.detail}` : t("Nextflow not installed yet — 1-click setup available in User Guide.", "Nextflow belum terpasang — tersedia instalasi 1-klik di Panduan."),
              status: env?.nextflow.ok ? t("Installed", "Terpasang") : t("Setup needed", "Perlu unduh"),
              color: env?.nextflow.ok ? "var(--ok)" : "var(--accent)",
            },
            {
              title: "Container Engine (Docker / Podman)",
              sub: env?.container.ok ? `${env.container.detail} — ready.` : t("Not running. Start Docker or Podman service.", "Belum aktif. Pastikan layanan Docker atau Podman berjalan."),
              status: env?.container.ok ? t("Active", "Aktif") : t("Inactive", "Belum aktif"),
              color: env?.container.ok ? "var(--ok)" : "var(--warn)",
            },
            {
              title: "BioContainers (BWA · Samtools · BCFtools · MultiQC)",
              sub: "FastQC 0.13, fastp 1.4, BWA 0.7.19 + Samtools 1.22.1, BCFtools 1.25, MultiQC 1.35 (~1.4 GB).",
              status: env?.biocontainers.ok ? t("Cached locally", "Tersedia lokal") : t("Ready to pull", "Siap unduh"),
              color: env?.biocontainers.ok ? "var(--ok)" : "var(--accent)",
            },
          ].map((item, idx) => (
            <div key={item.title} style={{ padding: "16px 0", borderTop: idx > 0 ? "1px solid var(--line-soft)" : "none", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{item.title}</span>
                <StatusDot label={item.status} color={item.color} textColor={item.color} />
              </div>
              <span style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>{item.sub}</span>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>{t("Downloaded once and cached locally.", "Cukup diunduh sekali di awal.")}</span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-outline btn-sm" onClick={onRefreshEnv}>{t("Re-check", "Cek Ulang")}</button>
            <button className="btn btn-primary btn-sm" onClick={() => onNavigate("guide_install")}>
              <Icon name="download" size={13} color="#fff" />
              <span>{t("Prepare Components", "Siapkan Komponen")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
