import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getActivePipelineDir, getAugmentedEnv, IS_WIN, RUNS_DIR, ensureAppDirs, toPosixOrWslPath } from "./env.mjs";

const activeRuns = new Map();

export function scanFastqFolder(folderPath) {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return { error: "Folder not found.", samples: [], referenceGuess: "" };
  }
  const allFiles = fs.readdirSync(folderPath).sort();
  const fastqs = allFiles.filter((f) => /\.(fastq|fq)(\.gz)?$/i.test(f));
  const refFile = allFiles.find((f) => /\.(fa|fasta|fna)$/i.test(f));
  const pairs = new Map();
  for (const f of fastqs) {
    const m = f.match(/^(.+?)(?:_R?([12])(?:\.|_))(.*)$/i);
    if (!m) continue;
    const sampleId = m[1];
    const readNum = m[2];
    if (!pairs.has(sampleId)) pairs.set(sampleId, { sample_id: sampleId, fastq_1: "", fastq_2: "" });
    const entry = pairs.get(sampleId);
    if (readNum === "1") entry.fastq_1 = path.join(folderPath, f);
    if (readNum === "2") entry.fastq_2 = path.join(folderPath, f);
  }
  const samples = Array.from(pairs.values()).filter((p) => p.fastq_1 && p.fastq_2);
  return {
    samples,
    totalFiles: fastqs.length,
    referenceGuess: refFile ? path.join(folderPath, refFile) : "",
  };
}

function buildSamplesheetCsv(batchId, samples, assay = "wgs") {
  const header = "sample_id,fastq_1,fastq_2,platform,assay,batch_id,collection_date,pdst_file";
  const rows = samples.map((s) =>
    [s.sample_id, toPosixOrWslPath(s.fastq_1), toPosixOrWslPath(s.fastq_2), "illumina", assay, batchId, "", ""].join(",")
  );
  return [header, ...rows].join("\n") + "\n";
}

function stageSafeFastqPaths(outDir, samples) {
  const inputsDir = path.join(outDir, "inputs");
  return samples.map((s) => {
    const safeId = String(s.sample_id).replace(/[^A-Za-z0-9._-]/g, "_");
    let f1 = s.fastq_1;
    let f2 = s.fastq_2;
    if (/\s/.test(f1) || /\s/.test(f2)) {
      fs.mkdirSync(inputsDir, { recursive: true });
      const b1 = path.basename(f1).replace(/\s+/g, "_");
      const b2 = path.basename(f2).replace(/\s+/g, "_");
      const l1 = path.join(inputsDir, b1);
      const l2 = path.join(inputsDir, b2);
      if (!fs.existsSync(l1)) fs.symlinkSync(f1, l1);
      if (!fs.existsSync(l2)) fs.symlinkSync(f2, l2);
      f1 = l1;
      f2 = l2;
    }
    return { ...s, sample_id: safeId, fastq_1: f1, fastq_2: f2 };
  });
}

function writeRunMeta(outDir, meta) {
  try {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "run_meta.json"), JSON.stringify(meta, null, 2));
  } catch {
    // ignore
  }
}

function readRunMeta(outDir) {
  try {
    const p = path.join(outDir, "run_meta.json");
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    // ignore
  }
  return null;
}

function formatElapsed(start, end) {
  const sec = Math.max(0, Math.floor(((end || Date.now()) - start) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

function sanitizeBatchId(raw) {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || `VC-${Date.now()}`;
}

export function listRuns() {
  ensureAppDirs();
  const diskRuns = [];
  if (fs.existsSync(RUNS_DIR)) {
    const dirs = fs.readdirSync(RUNS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory());
    for (const d of dirs) {
      if (activeRuns.has(d.name)) continue;
      const runDir = path.join(RUNS_DIR, d.name);
      const stat = fs.statSync(runDir);
      const meta = readRunMeta(runDir);
      const summaryTsv = path.join(runDir, "results", "variants", "cohort.variants_summary.tsv");
      const hasResults = fs.existsSync(summaryTsv);
      const hasMultiqc = fs.existsSync(path.join(runDir, "results", "multiqc", "multiqc_report.html"));
      const hasWorkCache = fs.existsSync(path.join(runDir, "work"));

      if (hasResults) {
        const lines = fs.readFileSync(summaryTsv, "utf8").trim().split(/\r?\n/);
        const varCount = Math.max(0, lines.length - 1);
        diskRuns.push({
          id: d.name,
          batchId: meta?.batchId || d.name,
          sampleCount: meta?.sampleCount || 1,
          variantCount: varCount,
          resultSummary: `${varCount} variants called (ploidy ${meta?.ploidy ?? 2})`,
          status: "completed",
          duration: meta?.duration || "Saved",
          startedAt: meta?.startedAt || stat.mtimeMs,
          hasResults: true,
          hasMultiqc,
          hasWorkCache,
          source: "disk",
        });
      } else if (meta || fs.existsSync(path.join(runDir, ".nextflow.log"))) {
        const st = meta?.status === "running" ? "stopped" : meta?.status || "failed";
        diskRuns.push({
          id: d.name,
          batchId: meta?.batchId || d.name,
          sampleCount: meta?.sampleCount || 0,
          variantCount: 0,
          resultSummary: meta?.stageLabel || (st === "stopped" ? "Stopped (-resume safe)" : "Incomplete / Failed"),
          status: st,
          duration: meta?.duration || "Saved",
          startedAt: meta?.startedAt || stat.mtimeMs,
          hasResults: false,
          hasMultiqc,
          hasWorkCache,
          source: "disk",
        });
      }
    }
  }

  const live = Array.from(activeRuns.values()).map((r) => ({
    id: r.id,
    batchId: r.batchId,
    sampleCount: r.sampleCount,
    variantCount: 0,
    resultSummary: r.stageLabel,
    status: r.status,
    duration: formatElapsed(r.startedAt, r.endedAt),
    startedAt: r.startedAt,
    hasResults: r.status === "completed",
    hasMultiqc: r.status === "completed",
    hasWorkCache: true,
    source: "live",
  }));

  return [...live, ...diskRuns].sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
}

function moveToTrashAndCleanAsync(targetPath, trashPrefix) {
  const resolvedRuns = path.resolve(RUNS_DIR);
  const resolvedTarget = path.resolve(targetPath);
  if (!resolvedTarget.startsWith(resolvedRuns + path.sep)) {
    return { ok: false, error: "Refused to remove path outside runs directory." };
  }
  if (!fs.existsSync(resolvedTarget)) return { ok: true, cleaned: false };

  const trashRoot = path.join(path.dirname(resolvedRuns), ".trash");
  const trashName = `${trashPrefix}-${Date.now()}`;
  const trashPath = path.join(trashRoot, trashName);
  try {
    fs.mkdirSync(trashRoot, { recursive: true });
    fs.renameSync(resolvedTarget, trashPath);
  } catch (err) {
    return { ok: false, error: err.message };
  }

  setImmediate(() => {
    try {
      fs.rmSync(trashPath, { recursive: true, force: true });
    } catch {
      const cleanupScript = [
        `IMG=$(docker images --format '{{.Repository}}:{{.Tag}}' 2>/dev/null | grep -v '<none>' | head -n 1)`,
        `if [ -n "$IMG" ]; then docker run --rm --entrypoint /bin/sh -v "${trashRoot}:/cleanup" "$IMG" -c 'rm -rf "/cleanup/${trashName}"' >/dev/null 2>&1 || true; fi`,
      ].join("; ");
      const child = spawn("bash", ["-c", cleanupScript], { detached: true, stdio: "ignore", env: getAugmentedEnv() });
      child.unref();
    }
  });
  return { ok: true, cleaned: true };
}

export function deleteRun(runId) {
  const safeId = path.basename(String(runId || ""));
  if (!safeId || safeId === "." || safeId === "..") return { ok: false, error: "Invalid run ID." };
  const active = activeRuns.get(safeId);
  if (active) {
    if (active.child) try { active.child.kill("SIGINT"); } catch { /* ignore */ }
    activeRuns.delete(safeId);
  }
  return moveToTrashAndCleanAsync(path.join(RUNS_DIR, safeId), safeId);
}

export function cleanRunWorkCache(runId) {
  const safeId = path.basename(String(runId || ""));
  if (!safeId || safeId === "." || safeId === "..") return { ok: false, error: "Invalid run ID." };
  const active = activeRuns.get(safeId);
  if (active && active.status === "running") return { ok: false, error: "Cannot clean cache while run is active." };
  return moveToTrashAndCleanAsync(path.join(RUNS_DIR, safeId, "work"), `${safeId}-work`);
}

export function openRunFolder(runId, subPath = "results") {
  const safeId = path.basename(String(runId || ""));
  const runDir = path.join(RUNS_DIR, safeId);
  const target = fs.existsSync(path.join(runDir, subPath)) ? path.join(runDir, subPath) : fs.existsSync(runDir) ? runDir : null;
  if (!target) return { ok: false, error: "Folder or file not found." };
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
  const child = spawn(cmd, [target], { detached: true, stdio: "ignore" });
  child.unref();
  return { ok: true, path: target };
}

export function startPipelineRun(opts, broadcast) {
  ensureAppDirs();
  const runId = sanitizeBatchId(opts.batchId);
  const outDir = path.join(RUNS_DIR, runId);
  fs.mkdirSync(outDir, { recursive: true });

  const pipelineDir = getActivePipelineDir();
  const mainNf = toPosixOrWslPath(path.join(pipelineDir, "main.nf"));
  const engineProfile = opts.engine === "podman" ? "podman" : "docker";
  const args = ["run", mainNf];

  const ploidy = Number(opts.ploidy || 2);
  const markDuplicates = opts.markDuplicates !== false;
  const minQual = Number(opts.minQual ?? 20);
  const minDepth = Number(opts.minDepth ?? 5);

  if (opts.mode === "smoke_test") {
    args.push("-profile", `test,${engineProfile}`);
  } else {
    args.push("-profile", engineProfile);
    if (opts.samples && opts.samples.length > 0) {
      const staged = stageSafeFastqPaths(outDir, opts.samples);
      const ssPath = path.join(outDir, "samplesheet.v1.csv");
      fs.writeFileSync(ssPath, buildSamplesheetCsv(runId, staged, markDuplicates ? "wgs" : "tngs_amplicon"));
      args.push("--input", toPosixOrWslPath(ssPath));
    }
    if (opts.reference) args.push("--reference", toPosixOrWslPath(opts.reference));
    args.push("--mark_duplicates", String(markDuplicates));
    args.push("--ploidy", String(ploidy));
    args.push("--min_qual", String(minQual));
    args.push("--min_depth", String(minDepth));
    if (opts.regionsBed) args.push("--regions_bed", toPosixOrWslPath(opts.regionsBed));
    if (opts.gff) args.push("--gff", toPosixOrWslPath(opts.gff));
    args.push("-resume");
  }
  args.push("--outdir", toPosixOrWslPath(path.join(outDir, "results")));

  const runState = {
    id: runId,
    batchId: runId,
    mode: opts.mode || "local",
    sampleCount: opts.mode === "smoke_test" ? 1 : opts.samples?.length || 0,
    ploidy,
    markDuplicates,
    minQual,
    minDepth,
    status: "running",
    progress: 5,
    stageIndex: 0,
    stageLabel: "Validate Input",
    startedAt: Date.now(),
    endedAt: null,
    outDir,
    command: `nextflow ${args.join(" ")}`,
    logs: [],
    child: null,
  };

  activeRuns.set(runId, runState);
  const saveMeta = () =>
    writeRunMeta(outDir, {
      id: runState.id,
      batchId: runState.batchId,
      mode: runState.mode,
      sampleCount: runState.sampleCount,
      ploidy: runState.ploidy,
      markDuplicates: runState.markDuplicates,
      minQual: runState.minQual,
      minDepth: runState.minDepth,
      status: runState.status,
      stageLabel: runState.stageLabel,
      startedAt: runState.startedAt,
      endedAt: runState.endedAt,
      duration: formatElapsed(runState.startedAt, runState.endedAt),
    });
  saveMeta();

  const pushLog = (line) => {
    const clean = line.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "").replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").trim();
    if (!clean) return;
    runState.logs.push(clean);
    if (runState.logs.length > 200) runState.logs.shift();
    if (/^\[[0-9a-f]{2}\/[0-9a-f]{6}\]/i.test(clean)) {
      if (/FASTP|FASTQC/i.test(clean) && runState.stageIndex < 1) {
        runState.stageIndex = 1; runState.progress = 25; runState.stageLabel = "Read QC & Trimming (fastp)";
      } else if (/BWA_INDEX|BWA_ALIGN/i.test(clean) && runState.stageIndex < 2) {
        runState.stageIndex = 2; runState.progress = 50; runState.stageLabel = "BWA-MEM Alignment & Markdup";
      } else if (/BCFTOOLS_CALL/i.test(clean) && runState.stageIndex < 3) {
        runState.stageIndex = 3; runState.progress = 72; runState.stageLabel = "BCFtools Normalized Calling";
      } else if (/BCFTOOLS_MERGE/i.test(clean) && runState.stageIndex < 4) {
        runState.stageIndex = 4; runState.progress = 88; runState.stageLabel = "Cohort Merge & TSV Summary";
      } else if (/MULTIQC/i.test(clean)) {
        runState.stageIndex = 4; runState.progress = 95; runState.stageLabel = "MultiQC Aggregation";
      }
    }
    broadcast({ type: "run_update", run: serializeRun(runState) });
  };

  const child = IS_WIN
    ? spawn("wsl", ["-e", "bash", "-lc", `export PATH="$HOME/.local/share/variantflow/bin:$HOME/.local/share/tb-guard/bin:$PATH"; cd "${toPosixOrWslPath(outDir)}" && nextflow ${args.map((a) => `"${a}"`).join(" ")}`], { env: getAugmentedEnv() })
    : spawn("nextflow", args, { cwd: outDir, env: getAugmentedEnv() });
  runState.child = child;
  pushLog(`Running: ${runState.command}`);

  child.stdout.on("data", (d) => d.toString().split(/\r?\n/).forEach(pushLog));
  child.stderr.on("data", (d) => d.toString().split(/\r?\n/).forEach(pushLog));
  child.on("error", (err) => {
    runState.status = "failed";
    runState.endedAt = Date.now();
    runState.stageLabel = `Failed to start Nextflow: ${err.message}`;
    saveMeta();
    pushLog(runState.stageLabel);
    broadcast({ type: "run_update", run: serializeRun(runState) });
  });
  child.on("close", (code) => {
    runState.endedAt = Date.now();
    if (runState.status === "running") {
      runState.status = code === 0 ? "completed" : "failed";
      runState.progress = code === 0 ? 100 : runState.progress;
      runState.stageLabel = code === 0 ? "Completed — Variants & MultiQC ready" : `Exited with code ${code}`;
      saveMeta();
      broadcast({ type: "run_update", run: serializeRun(runState) });
    }
  });

  return serializeRun(runState);
}

export function stopPipelineRun(runId, broadcast) {
  const r = activeRuns.get(runId);
  if (!r || !r.child) return false;
  r.status = "stopped";
  r.endedAt = Date.now();
  r.stageLabel = "Stopped by user (resumable with -resume)";
  if (r.outDir) {
    writeRunMeta(r.outDir, {
      id: r.id, batchId: r.batchId, mode: r.mode, sampleCount: r.sampleCount,
      ploidy: r.ploidy, markDuplicates: r.markDuplicates, minQual: r.minQual, minDepth: r.minDepth,
      status: r.status, stageLabel: r.stageLabel, startedAt: r.startedAt, endedAt: r.endedAt,
      duration: formatElapsed(r.startedAt, r.endedAt),
    });
  }
  r.child.kill("SIGINT");
  broadcast({ type: "run_update", run: serializeRun(r) });
  return true;
}

export function serializeRun(r) {
  const { child, ...safe } = r;
  return { ...safe, duration: formatElapsed(r.startedAt, r.endedAt) };
}
