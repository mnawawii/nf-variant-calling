# nf-variant-calling

[![CI - Variant Calling Pipeline](https://github.com/mnawawii/nf-variant-calling/actions/workflows/ci.yml/badge.svg)](https://github.com/mnawawii/nf-variant-calling/actions/workflows/ci.yml)

> **Research Use Only:** This repository is a bioinformatics research and portfolio project built exclusively on synthetic or public sequencing data. It is **not** a validated clinical diagnostic tool and must **not** be used for patient diagnosis or treatment decisions.

A modular, containerized **Nextflow (DSL2)** short-variant calling pipeline and **reusable shared module library** (`v2.1.0`) with digest-pinned **BioContainers** images, PCR duplicate marking (`samtools markdup`), normalized VCF calling (`bcftools norm`, configurable `--ploidy`, optional `--regions_bed` and `--gff` consequence annotation), cohort VCF merging + TSV summaries, Samplesheet v1 contract validation, `nf-test` unit/integration tests, and automated GitHub Actions CI.

## Role in the Connected TB Genomics Portfolio

`nf-variant-calling` serves both as a standalone paired-end SNP/indel calling pipeline and as the **pinned shared module library** consumed by [`tb-drug-resistance-pipeline`](https://github.com/mnawawii/tb-drug-resistance-pipeline) (via git-tagged release + SHA-256 lockfile-verified vendoring). See the [Connected TB Genomics Portfolio Series Overview](https://github.com/mnawawii/portfolio/blob/main/docs/SERIES_OVERVIEW.md).

```mermaid
flowchart TB
    subgraph LIB["nf-variant-calling v2.0.0 (Shared DSL2 Modules & Subworkflows)"]
        VS["VALIDATE_SAMPLESHEET<br/>(Samplesheet v1 + Pseudonymous IDs)"]
        FQC["FASTQC<br/>(0.13.0)"]
        FP["FASTP<br/>(1.4.0)"]
        BWA["BWA_INDEX + BWA_ALIGN<br/>(0.7.19 / Samtools 1.22.1)"]
        BCF["BCFTOOLS_CALL<br/>(1.25)"]
        MQC["MULTIQC<br/>(1.35)"]
    end

    VS --> FQC
    VS --> FP
    FP --> BWA
    BWA --> BCF
    FQC --> MQC
    FP --> MQC
    BWA --> MQC
    BCF --> MQC

    LIB -. "Pinned git tag + SHA-256 lockfile" .-> TB["tb-drug-resistance-pipeline<br/>(Reuses VALIDATE_SAMPLESHEET, PREPROCESS_QC, MULTIQC,<br/>BWA_ALIGN, BCFTOOLS_CALL)"]
```

## Shared Data Contracts

This pipeline validates **Samplesheet v1** (`sample_id,fastq_1,fastq_2,platform,assay,batch_id,collection_date,pdst_file`) defined in [`tb-drug-resistance-pipeline/docs/contracts/`](https://github.com/mnawawii/tb-drug-resistance-pipeline/tree/main/docs/contracts) (see [`docs/contracts.md`](docs/contracts.md)).

## Containerized Toolchain (Digest-Pinned BioContainers)

| Process | Tools | Pinned Image & Digest |
| :--- | :--- | :--- |
| `FASTQC` | FastQC `0.13.0` | `quay.io/biocontainers/fastqc:0.13.0--hdfd78af_0@sha256:edb831dc...` |
| `FASTP` | fastp `1.4.0` | `quay.io/biocontainers/fastp:1.4.0--h43da1c4_0@sha256:7dcc9e12...` |
| `BWA_INDEX` / `BWA_ALIGN` | BWA `0.7.19` + Samtools `1.22.1` | `quay.io/biocontainers/mulled-v2-fe8faa...:f45ad903...@sha256:be6c03d4...` |
| `BCFTOOLS_CALL` | BCFtools `1.25` | `quay.io/biocontainers/bcftools:1.25@sha256:029a49c9...` (multi-arch `amd64`/`arm64`) |
| `MULTIQC` | MultiQC `1.35` | `quay.io/biocontainers/multiqc:1.35--pyhdfd78af_2@sha256:ceace1ca...` |

## Quickstart

### Prerequisites
- **Nextflow** `>= 22.10.0` (CI pinned to `26.10.9`, Java 21)
- **Docker** or **Singularity**
- **nf-test** `0.9.5` (for module/workflow tests)

### View Help & Parameter Schema

```bash
nextflow run main.nf --help
```

All parameters are documented in [`nextflow_schema.json`](nextflow_schema.json).

### Run on the Built-in Synthetic Test Dataset

```bash
nextflow run main.nf -profile test,docker
# Or with Singularity:
nextflow run main.nf -profile test,singularity
```

### Run on Custom Data (Samplesheet v1)

Prepare a Samplesheet v1 CSV (`sample_id` must be pseudonymous — no spaces, emails, or `YYYYMMDD` dates):

```csv
sample_id,fastq_1,fastq_2,platform,assay,batch_id,collection_date,pdst_file
SYN-001,/path/to/SYN-001_R1.fastq.gz,/path/to/SYN-001_R2.fastq.gz,illumina,wgs,BATCH-01,2026-03-15,
```

Execute the pipeline:

```bash
nextflow run main.nf \
    -profile docker \
    --input samplesheet.csv \
    --reference /path/to/reference.fa \
    --outdir results \
    --mark_duplicates true \
    --ploidy 2 \
    --min_qual 20 \
    --min_depth 5
```

*(Also supports `-profile podman`, `-profile singularity`, `--regions_bed targets.bed` for targeted/amplicon panels, and `--gff annotation.gff3` for functional consequence prediction via `bcftools csq`. Legacy 3-column `sample,fastq_1,fastq_2` sheets remain supported with `--allow_legacy_samplesheet true`.)*

## Testing

```bash
# Run nf-test module, subworkflow, and end-to-end pipeline tests
nf-test test --profile docker

# Regenerate deterministic synthetic test dataset (SEED = 42, 5 planted SNPs)
python3 scripts/generate_test_data.py
```

## Output Structure

```text
results/
├── qc/
│   ├── fastqc/
│   └── fastp/
├── aligned/
│   ├── <sample_id>.sorted.bam (.bai)
│   ├── <sample_id>.flagstat.txt
│   └── <sample_id>.stats.txt
├── variants/
│   ├── <sample_id>.filtered.vcf.gz (.tbi)
│   ├── <sample_id>.variants.tsv
│   ├── <sample_id>.bcftools_stats.txt
│   ├── cohort.merged.vcf.gz (.tbi)
│   └── cohort.variants_summary.tsv
├── pipeline_info/
│   ├── software_versions.yml
│   ├── execution_report.html
│   ├── execution_timeline.html
│   └── execution_trace.txt
└── multiqc/
    ├── multiqc_report.html
    └── multiqc_data/
```

## Limitations

- Designed for haploid/diploid short-read Illumina paired-end workflows; long-read Nanopore alignment and somatic/low-frequency calling are outside this standalone pipeline's scope (see `tb-drug-resistance-pipeline` for TB-specific heteroresistance screening).
- CI verification uses a synthetic 50 kb reference with 5 planted homozygous SNPs (`SEED = 42`); real genomic studies require organism-specific QC cutoffs and validation.

## Desktop Application — VariantFlow (Beta · Under Active Development)

A cross-platform **Electron + React + TypeScript** desktop workbench (`desktop-app/`, English default with Bahasa Indonesia toggle) is included so laboratory staff and students can run `nf-variant-calling` without the command line:

- Auto-pairs local `_R1/_R2` FASTQ folders and detects reference `.fa/.fasta` files
- GUI controls for `--ploidy` (`1` / `2`), `--mark_duplicates`, `--min_qual`, `--min_depth`, optional `--regions_bed`, and optional `--gff` (`bcftools csq`)
- Persistent run history with **Hold-to-Confirm** delete, instant **Clean Cache (`work/`)**, interactive Variant Explorer, 1-click **Export CSV (Excel)**, **Merged VCF**, **MultiQC HTML**, and monochrome *booktabs* **A4 PDF** reports
- Bundled 50 kb synthetic sample dataset in the User Guide so users can test offline immediately

## Citation & License

- **Citation:** See [`CITATION.cff`](CITATION.cff).
- **License:** Released under the [MIT License](LICENSE).
