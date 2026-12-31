export type PageId =
  | "welcome"
  | "guide"
  | "guide_install"
  | "guide_sample"
  | "home"
  | "new"
  | "monitor"
  | "results"
  | "report";

export interface EnvStatus {
  os: { platform: string; arch: string; release: string; label: string };
  container: { ok: boolean; engine: string | null; detail: string };
  java: { ok: boolean; detail: string };
  nextflow: { ok: boolean; detail: string };
  pipeline: { ok: boolean; path: string };
  biocontainers: { ok: boolean; sizeHint: string };
}

export interface RunSummary {
  id: string;
  batchId: string;
  sampleCount: number;
  variantCount: number;
  resultSummary: string;
  status: string;
  duration: string;
  startedAt?: number;
  hasResults?: boolean;
  hasMultiqc?: boolean;
  hasWorkCache?: boolean;
  source: string;
}

export interface LiveRun {
  id: string;
  batchId: string;
  sampleCount: number;
  status: string;
  progress: number;
  stageIndex: number;
  stageLabel: string;
  duration: string;
  command: string;
  logs: string[];
}

export interface SampleAlignmentStat {
  sample_id: string;
  totalReads: number;
  mappedPct: number;
  duplicates: number;
  totalVariants: number;
  snps: number;
  indels: number;
}

export interface VariantRecord {
  sample_id: string;
  chrom: string;
  pos: number;
  ref: string;
  alt: string;
  type: string;
  qual: number;
  dp: number;
  ad: string;
  af: number | null;
  gt: string;
  consequence: string;
}

export interface VariantResultsData {
  batchId: string;
  runId: string;
  ploidy: number;
  markDuplicates: boolean;
  minQual: number;
  minDepth: number;
  totalSamples: number;
  totalVariants: number;
  snpCount: number;
  indelCount: number;
  meanQual: number;
  meanDepth: number;
  hasMultiqc: boolean;
  hasMergedVcf: boolean;
  samples: SampleAlignmentStat[];
  variants: VariantRecord[];
}
