import fs from "node:fs";
import path from "node:path";
import { RUNS_DIR } from "./env.mjs";

function parseFlagstat(filePath) {
  if (!fs.existsSync(filePath)) return { totalReads: 0, mappedPct: 0, duplicates: 0 };
  const txt = fs.readFileSync(filePath, "utf8");
  const totalMatch = txt.match(/^(\d+)\s+\+\s+\d+\s+in total/m);
  const mappedMatch = txt.match(/\(([0-9.]+)%\s*:/);
  const dupMatch = txt.match(/^(\d+)\s+\+\s+\d+\s+duplicates/m);
  return {
    totalReads: totalMatch ? Number(totalMatch[1]) : 0,
    mappedPct: mappedMatch ? Number(mappedMatch[1]) : 0,
    duplicates: dupMatch ? Number(dupMatch[1]) : 0,
  };
}

export function loadRunVariantsData(runId) {
  if (!runId) return null;
  const safeId = path.basename(String(runId));
  const runDir = path.join(RUNS_DIR, safeId);
  const variantsDir = path.join(runDir, "results", "variants");
  if (!fs.existsSync(variantsDir)) return null;

  let meta = {};
  try {
    const mp = path.join(runDir, "run_meta.json");
    if (fs.existsSync(mp)) meta = JSON.parse(fs.readFileSync(mp, "utf8"));
  } catch {
    // ignore
  }

  const summaryPath = path.join(variantsDir, "cohort.variants_summary.tsv");
  const variants = [];
  if (fs.existsSync(summaryPath)) {
    const lines = fs.readFileSync(summaryPath, "utf8").trim().split(/\r?\n/);
    for (const line of lines.slice(1)) {
      if (!line.trim()) continue;
      const cols = line.split("\t");
      const adParts = (cols[8] || "").split(",").map(Number).filter((n) => !Number.isNaN(n));
      const adTotal = adParts.reduce((a, b) => a + b, 0);
      const af = adParts.length >= 2 && adTotal > 0 ? Number(((adParts[1] / adTotal) * 100).toFixed(1)) : null;
      variants.push({
        sample_id: cols[0] || "",
        chrom: cols[1] || "",
        pos: Number(cols[2] || 0),
        ref: cols[3] || "",
        alt: cols[4] || "",
        type: cols[5] || "SNP",
        qual: Number(cols[6] || 0),
        dp: Number(cols[7] || 0),
        ad: cols[8] || "",
        af,
        gt: cols[9] || "",
        consequence: cols[10] && cols[10] !== "." ? cols[10] : "—",
      });
    }
  }

  const alignedDir = path.join(runDir, "results", "aligned");
  const sampleIds = new Set(variants.map((v) => v.sample_id));
  if (fs.existsSync(alignedDir)) {
    for (const f of fs.readdirSync(alignedDir)) {
      if (f.endsWith(".flagstat.txt")) sampleIds.add(f.replace(/\.flagstat\.txt$/, ""));
    }
  }

  const samples = Array.from(sampleIds)
    .sort()
    .map((sid) => {
      const fsInfo = parseFlagstat(path.join(alignedDir, `${sid}.flagstat.txt`));
      const sVars = variants.filter((v) => v.sample_id === sid);
      const snps = sVars.filter((v) => v.type === "SNP").length;
      const indels = sVars.length - snps;
      return {
        sample_id: sid,
        totalReads: fsInfo.totalReads,
        mappedPct: fsInfo.mappedPct,
        duplicates: fsInfo.duplicates,
        totalVariants: sVars.length,
        snps,
        indels,
      };
    });

  const snpCount = variants.filter((v) => v.type === "SNP").length;
  const indelCount = variants.length - snpCount;
  const meanQual = variants.length > 0 ? Number((variants.reduce((a, v) => a + v.qual, 0) / variants.length).toFixed(1)) : 0;
  const meanDepth = variants.length > 0 ? Number((variants.reduce((a, v) => a + v.dp, 0) / variants.length).toFixed(1)) : 0;
  const hasMultiqc = fs.existsSync(path.join(runDir, "results", "multiqc", "multiqc_report.html"));
  const hasMergedVcf = fs.existsSync(path.join(variantsDir, "cohort.merged.vcf.gz"));

  return {
    batchId: meta.batchId || safeId,
    runId: safeId,
    ploidy: meta.ploidy ?? 2,
    markDuplicates: meta.markDuplicates ?? true,
    minQual: meta.minQual ?? 20,
    minDepth: meta.minDepth ?? 5,
    totalSamples: samples.length,
    totalVariants: variants.length,
    snpCount,
    indelCount,
    meanQual,
    meanDepth,
    hasMultiqc,
    hasMergedVcf,
    samples,
    variants,
  };
}
