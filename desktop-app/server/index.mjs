import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkEnvironment, installNextflowAndPipeline, pullBioContainers, RUNS_DIR } from "./env.mjs";
import { loadRunVariantsData } from "./data.mjs";
import { scanFastqFolder, listRuns, startPipelineRun, stopPipelineRun, deleteRun, cleanRunWorkCache, openRunFolder } from "./pipeline.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.join(__dirname, "..", "web", "dist");
const SAMPLE_DATA_DIR = path.join(__dirname, "..", "sample-data");
const PORT = Number(process.env.PORT || 4795);

const sseClients = new Set();

function broadcast(payload) {
  const msg = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try { res.write(msg); } catch { sseClients.delete(res); }
  }
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch { resolve({}); }
    });
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
};

export function createVariantFlowServer(webDistDir = WEB_DIST) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }

    if (pathname === "/api/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "Access-Control-Allow-Origin": "*" });
      res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    if (pathname === "/api/env" && req.method === "GET") {
      return sendJson(res, 200, await checkEnvironment());
    }

    if (pathname === "/api/setup/nextflow" && req.method === "POST") {
      installNextflowAndPipeline(
        (line) => broadcast({ type: "setup_log", target: "nextflow", line }),
        (ok, message) => broadcast({ type: "setup_done", target: "nextflow", ok, message })
      );
      return sendJson(res, 202, { started: true });
    }

    if (pathname === "/api/setup/containers" && req.method === "POST") {
      const body = await readBody(req);
      pullBioContainers(
        body.engine || "docker",
        (line) => broadcast({ type: "setup_log", target: "containers", line }),
        (ok, message) => broadcast({ type: "setup_done", target: "containers", ok, message })
      );
      return sendJson(res, 202, { started: true });
    }

    if (pathname === "/api/scan-folder" && req.method === "POST") {
      const body = await readBody(req);
      return sendJson(res, 200, scanFastqFolder(body.folderPath));
    }

    if (pathname === "/api/results" && req.method === "GET") {
      const runId = url.searchParams.get("runId");
      if (!runId) return sendJson(res, 404, { error: "No run selected" });
      const data = loadRunVariantsData(runId);
      return sendJson(res, data ? 200 : 404, data || { error: "Run results not found" });
    }

    if (pathname === "/api/vcf" && req.method === "GET") {
      const runId = path.basename(url.searchParams.get("runId") || "");
      const vcfPath = path.join(RUNS_DIR, runId, "results", "variants", "cohort.merged.vcf.gz");
      if (!runId || !fs.existsSync(vcfPath)) return sendJson(res, 404, { error: "Merged VCF not found" });
      res.writeHead(200, { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="${runId}.cohort.merged.vcf.gz"` });
      fs.createReadStream(vcfPath).pipe(res);
      return;
    }

    if (pathname === "/api/sample-data/list" && req.method === "GET") {
      const files = fs.existsSync(SAMPLE_DATA_DIR)
        ? fs.readdirSync(SAMPLE_DATA_DIR).sort().map((name) => ({ name, sizeBytes: fs.statSync(path.join(SAMPLE_DATA_DIR, name)).size }))
        : [];
      return sendJson(res, 200, { available: files.length > 0, files });
    }

    if (pathname === "/api/sample-data/download" && req.method === "GET") {
      const file = path.basename(url.searchParams.get("file") || "");
      const fullPath = path.join(SAMPLE_DATA_DIR, file);
      if (!file || !fs.existsSync(fullPath)) return sendJson(res, 404, { error: "Sample file not found" });
      res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${file}"` });
      fs.createReadStream(fullPath).pipe(res);
      return;
    }

    if (pathname === "/api/sample-data/save-folder" && req.method === "POST") {
      const body = await readBody(req);
      const targetDir = (body.folderPath || "").trim() || path.join(os.homedir(), "Downloads", "variantflow-sample-data");
      if (!fs.existsSync(SAMPLE_DATA_DIR)) return sendJson(res, 404, { error: "Sample dataset not found." });
      const files = fs.readdirSync(SAMPLE_DATA_DIR).sort();
      fs.mkdirSync(targetDir, { recursive: true });
      for (const f of files) fs.copyFileSync(path.join(SAMPLE_DATA_DIR, f), path.join(targetDir, f));
      return sendJson(res, 200, { saved: true, folder: targetDir, files });
    }

    if (pathname === "/api/runs" && req.method === "GET") {
      return sendJson(res, 200, { runs: listRuns() });
    }

    if (pathname === "/api/runs/start" && req.method === "POST") {
      const body = await readBody(req);
      return sendJson(res, 202, { run: startPipelineRun(body, broadcast) });
    }

    if (pathname.startsWith("/api/runs/") && pathname.endsWith("/stop") && req.method === "POST") {
      const runId = decodeURIComponent(pathname.split("/")[3] || "");
      return sendJson(res, 200, { stopped: stopPipelineRun(runId, broadcast) });
    }

    if (pathname.startsWith("/api/runs/") && pathname.endsWith("/open-folder") && req.method === "POST") {
      const runId = decodeURIComponent(pathname.split("/")[3] || "");
      const out = openRunFolder(runId, "results");
      return sendJson(res, out.ok ? 200 : 404, out);
    }

    if (pathname.startsWith("/api/runs/") && pathname.endsWith("/open-multiqc") && req.method === "POST") {
      const runId = decodeURIComponent(pathname.split("/")[3] || "");
      const out = openRunFolder(runId, path.join("results", "multiqc", "multiqc_report.html"));
      return sendJson(res, out.ok ? 200 : 404, out);
    }

    if (pathname.startsWith("/api/runs/") && pathname.endsWith("/clean-cache") && req.method === "POST") {
      try {
        const runId = decodeURIComponent(pathname.split("/")[3] || "");
        const out = cleanRunWorkCache(runId);
        return sendJson(res, out.ok ? 200 : 400, out);
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err?.message || "Clean cache failed" });
      }
    }

    if (pathname.startsWith("/api/runs/") && req.method === "DELETE") {
      try {
        const runId = decodeURIComponent(pathname.split("/")[3] || "");
        const out = deleteRun(runId);
        return sendJson(res, out.ok ? 200 : 400, out);
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err?.message || "Delete failed" });
      }
    }

    if (fs.existsSync(webDistDir)) {
      let filePath = path.join(webDistDir, pathname === "/" ? "index.html" : pathname);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(webDistDir, "index.html");
      const ext = path.extname(filePath);
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    sendJson(res, 200, { app: "VariantFlow API", status: "running" });
  });
}

export function startServer(port = PORT, webDistDir = WEB_DIST) {
  const srv = createVariantFlowServer(webDistDir);
  return new Promise((resolve) => {
    srv.listen(port, "127.0.0.1", () => {
      const addr = srv.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      resolve({ server: srv, port: actualPort, url: `http://127.0.0.1:${actualPort}` });
    });
  });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  startServer(PORT).then(({ url }) => console.log(`VariantFlow backend running at ${url}`));
}
