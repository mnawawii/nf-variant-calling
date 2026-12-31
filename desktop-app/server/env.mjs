import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const execFileAsync = promisify(execFile);

export const IS_WIN = process.platform === "win32";
export const APP_HOME = path.join(os.homedir(), ".local", "share", "variantflow");
export const BIN_DIR = path.join(APP_HOME, "bin");
export const SHARED_NF_BIN = path.join(os.homedir(), ".local", "share", "tb-guard", "bin");
export const PIPELINE_DIR = path.join(APP_HOME, "pipeline");
export const RUNS_DIR = path.join(APP_HOME, "runs");
export const REPO_URL = "https://github.com/mnawawii/nf-variant-calling.git";

const PARENT_REPO = path.resolve(__dirname, "..", "..");

export function ensureAppDirs() {
  for (const dir of [APP_HOME, BIN_DIR, RUNS_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function toPosixOrWslPath(inputPath) {
  if (!IS_WIN || !inputPath) return inputPath;
  const normalized = inputPath.replace(/\\/g, "/");
  const match = normalized.match(/^([A-Za-z]):\/(.*)$/);
  if (match) return `/mnt/${match[1].toLowerCase()}/${match[2]}`;
  return normalized;
}

export function getActivePipelineDir() {
  if (fs.existsSync(path.join(PARENT_REPO, "main.nf")) && fs.existsSync(path.join(PARENT_REPO, "subworkflows", "local", "align_and_call"))) {
    return PARENT_REPO;
  }
  if (fs.existsSync(path.join(PIPELINE_DIR, "main.nf"))) return PIPELINE_DIR;
  return PIPELINE_DIR;
}

export function getAugmentedEnv() {
  const sep = IS_WIN ? ";" : ":";
  return {
    ...process.env,
    PATH: `${BIN_DIR}${sep}${SHARED_NF_BIN}${sep}${process.env.PATH || ""}`,
  };
}

async function runCheck(cmd, args = ["--version"]) {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      env: getAugmentedEnv(),
      timeout: 6000,
    });
    const lines = (stdout || stderr || "")
      .replace(/\0/g, "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const versionLine = lines.find((l) => /version\s+\d/i.test(l));
    return { ok: true, detail: versionLine || lines[0] || "OK" };
  } catch (err) {
    return {
      ok: false,
      detail: err?.code === "ENOENT" ? "Not found" : (err?.message || "Inactive").split("\n")[0],
    };
  }
}

async function runWslCheck(bashCmd) {
  return runCheck("wsl", ["-e", "bash", "-lc", `export PATH="$HOME/.local/share/variantflow/bin:$HOME/.local/share/tb-guard/bin:$PATH"; ${bashCmd}`]);
}

export async function checkEnvironment() {
  ensureAppDirs();
  const wslInfo = IS_WIN ? await runCheck("wsl", ["--status"]) : { ok: true, detail: "Native POSIX" };

  const [dockerInfo, podmanInfo, javaInfo, nextflowInfo] = await Promise.all([
    runCheck("docker", ["info", "--format", "{{.ServerVersion}}"]),
    IS_WIN ? Promise.resolve({ ok: false, detail: "N/A" }) : runCheck("podman", ["--version"]),
    IS_WIN && wslInfo.ok ? runWslCheck("java -version 2>&1 | head -n 1") : runCheck("java", ["-version"]),
    IS_WIN && wslInfo.ok ? runWslCheck("nextflow -version 2>&1") : runCheck("nextflow", ["-version"]),
  ]);

  const containerRuntime = dockerInfo.ok
    ? { ok: true, engine: "docker", detail: `Docker ${dockerInfo.detail}` }
    : podmanInfo.ok
      ? { ok: true, engine: "podman", detail: podmanInfo.detail }
      : { ok: false, engine: null, detail: IS_WIN ? "Docker Desktop (WSL2) inactive" : "Docker / Podman inactive" };

  let containersReady = false;
  if (containerRuntime.ok) {
    try {
      const { stdout } = await execFileAsync(
        containerRuntime.engine,
        ["images", "--format", "{{.Repository}}:{{.Tag}}"],
        { env: getAugmentedEnv(), timeout: 6000 }
      );
      if (stdout && stdout.includes("bcftools")) containersReady = true;
    } catch {
      containersReady = false;
    }
  }

  const pipelineDir = getActivePipelineDir();
  const pipelineReady = fs.existsSync(path.join(pipelineDir, "main.nf"));
  const osLabel =
    process.platform === "linux" ? "Linux" : process.platform === "darwin" ? "macOS" : wslInfo.ok ? "Windows (WSL2)" : "Windows (WSL2 required)";

  return {
    os: { platform: process.platform, arch: process.arch, release: os.release(), label: osLabel, wsl: wslInfo },
    container: containerRuntime,
    java: javaInfo,
    nextflow: nextflowInfo,
    pipeline: { ok: pipelineReady, path: pipelineDir },
    biocontainers: { ok: containersReady, sizeHint: "~1.4 GB" },
  };
}

export function installNextflowAndPipeline(onLog, onDone) {
  ensureAppDirs();
  const targetBin = IS_WIN ? "$HOME/.local/share/variantflow/bin" : BIN_DIR;
  const targetPipe = IS_WIN ? toPosixOrWslPath(PIPELINE_DIR) : PIPELINE_DIR;

  const script = [
    `set -e`,
    `mkdir -p "${targetBin}"`,
    `if [ ! -x "${targetBin}/nextflow" ] && ! command -v nextflow >/dev/null 2>&1; then`,
    `  echo "[1/2] Downloading Nextflow to ${targetBin}/nextflow ..."`,
    `  curl -sSL https://get.nextflow.io -o "${targetBin}/nextflow"`,
    `  chmod +x "${targetBin}/nextflow"`,
    `else`,
    `  echo "[1/2] Nextflow is already available."`,
    `fi`,
    `if [ ! -f "${targetPipe}/main.nf" ]; then`,
    `  echo "[2/2] Cloning nf-variant-calling ..."`,
    `  git clone --depth 1 "${REPO_URL}" "${targetPipe}"`,
    `else`,
    `  echo "[2/2] Syncing nf-variant-calling ..."`,
    `  git -C "${targetPipe}" pull --ff-only || true`,
    `fi`,
    `echo "DONE: Nextflow & nf-variant-calling pipeline are ready."`,
  ].join("\n");

  const child = IS_WIN
    ? spawn("wsl", ["-e", "bash", "-lc", script], { env: getAugmentedEnv() })
    : spawn("bash", ["-c", script], { env: getAugmentedEnv() });

  child.stdout.on("data", (d) => onLog(d.toString()));
  child.stderr.on("data", (d) => onLog(d.toString()));
  child.on("error", (err) => onDone(false, `Failed to start setup: ${err.message}`));
  child.on("close", (code) => onDone(code === 0, code === 0 ? "Completed" : `Failed (exit ${code})`));
}

const BIOCONTAINER_IMAGES = [
  "quay.io/biocontainers/fastqc:0.13.0--hdfd78af_0",
  "quay.io/biocontainers/fastp:1.4.0--h43da1c4_0",
  "quay.io/biocontainers/mulled-v2-fe8faa35dbf6dc65a0f7f5d4ea12e31a79f73e40:f45ad9036aa41bb10f875a330fa877d8869018a1-0",
  "quay.io/biocontainers/bcftools:1.25",
  "quay.io/biocontainers/multiqc:1.35--pyhdfd78af_2",
];

export function pullBioContainers(engine = "docker", onLog, onDone) {
  let idx = 0;
  const pullNext = () => {
    if (idx >= BIOCONTAINER_IMAGES.length) {
      onDone(true, "All BioContainers ready");
      return;
    }
    const img = BIOCONTAINER_IMAGES[idx++];
    onLog(`[${idx}/${BIOCONTAINER_IMAGES.length}] Pulling ${img} ...`);
    const child = spawn(engine, ["pull", img], { env: getAugmentedEnv() });
    child.stdout.on("data", (d) => onLog(d.toString()));
    child.stderr.on("data", (d) => onLog(d.toString()));
    child.on("error", (err) => onDone(false, `Failed to run ${engine}: ${err.message}`));
    child.on("close", (code) => {
      if (code !== 0) onDone(false, `Pull failed for ${img} (exit ${code})`);
      else pullNext();
    });
  };
  pullNext();
}
