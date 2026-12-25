# nf-variant-calling

[![CI - Variant Calling Pipeline](https://github.com/mnawawii/nf-variant-calling/actions/workflows/ci.yml/badge.svg)](https://github.com/mnawawii/nf-variant-calling/actions/workflows/ci.yml)

A modular, containerized **Nextflow (DSL2)** bioinformatics pipeline for germline short-variant (SNP/indel) calling from Illumina paired-end FASTQ reads, packaged with pinned **BioContainers** Docker images, a deterministic synthetic validation suite, and automated GitHub Actions CI.

## Biological Objective

Identifying single-nucleotide polymorphisms (SNPs) and small indels from short-read whole-genome or targeted sequencing data requires a reproducible sequence of quality control, read preprocessing, reference alignment, and probabilistic variant calling:

1. **Raw Read Quality Control (`FastQC`)** — Evaluates base-call quality distributions, GC content, sequence duplication, and adapter contamination before filtering.
2. **Adapter Trimming & Quality Filtering (`fastp`)** — Removes paired-end adapter sequences and low-quality bases (`Q < 20`, reads `< 50 bp`) to reduce alignment artifacts and false-positive variant calls.
3. **Reference Indexing & Alignment (`BWA-MEM` + `Samtools`)** — Aligns cleaned paired-end reads to a reference FASTA with standardized `@RG` read-group metadata, producing coordinate-sorted, indexed BAM alignments and alignment statistics (`flagstat`, `stats`).
4. **Variant Calling & Filtering (`BCFtools`)** — Computes genotype likelihoods (`bcftools mpileup`), calls consensus variants (`bcftools call -mv`), applies quality and depth filtering (`QUAL >= 20`, `INFO/DP >= 5`), indexes the resulting BGZF VCF, and computes variant metrics (`bcftools stats`).
5. **QC Aggregation (`MultiQC`)** — Consolidates FastQC, fastp, Samtools, and BCFtools metrics into a single interactive HTML report.

## Workflow Architecture

```mermaid
flowchart LR
    SS["samplesheet.csv<br/>(sample, fastq_1, fastq_2)"] --> FASTQC["FASTQC<br/>(Raw read QC)"]
    SS --> FASTP["FASTP<br/>(Adapter & quality trimming)"]
    REF["Reference Genome<br/>(ref.fa)"] --> IDX["BWA_INDEX<br/>(bwa index + samtools faidx)"]
    FASTP --> ALIGN["BWA_ALIGN<br/>(bwa mem | samtools sort & index)"]
    IDX --> ALIGN
    ALIGN --> CALL["BCFTOOLS_CALL<br/>(mpileup -> call -> filter)"]
    IDX --> CALL

    FASTQC --> MQC["MULTIQC<br/>(Aggregated QC report)"]
    FASTP --> MQC
    ALIGN --> MQC
    CALL --> MQC

    CALL --> VCF["results/variants/<br/>*.filtered.vcf.gz (.tbi)"]
    MQC --> RPT["results/multiqc/<br/>multiqc_report.html"]
```

## Containerized Toolchain (BioContainers)

Every process uses a version-pinned official BioContainers image from `quay.io/biocontainers`:

| Process | Tools | Pinned Image |
| :--- | :--- | :--- |
| `FASTQC` | FastQC 0.13.0 | `quay.io/biocontainers/fastqc:0.13.0--hdfd78af_0` |
| `FASTP` | fastp 1.4.0 | `quay.io/biocontainers/fastp:1.4.0--h43da1c4_0` |
| `BWA_INDEX` / `BWA_ALIGN` | BWA 0.7.19 + Samtools 1.22.1 | `quay.io/biocontainers/mulled-v2-fe8faa35dbf6dc65a0f7f5d4ea12e31a79f73e40:f45ad9036aa41bb10f875a330fa877d8869018a1-0` |
| `BCFTOOLS_CALL` | BCFtools 1.25 | `quay.io/biocontainers/bcftools:1.25` |
| `MULTIQC` | MultiQC 1.35 | `quay.io/biocontainers/multiqc:1.35--pyhdfd78af_2` |

## Quickstart

### Prerequisites
- **Nextflow** `>= 22.10.0` (requires Java 17+)
- **Docker** (running daemon with permission to pull from `quay.io`)

### Run on the Built-in Synthetic Test Dataset

```bash
git clone https://github.com/mnawawii/nf-variant-calling.git
cd nf-variant-calling
nextflow run main.nf -profile test,docker
```

### Run on Custom Data

Prepare a CSV samplesheet with the header `sample,fastq_1,fastq_2`:

```csv
sample,fastq_1,fastq_2
patient_01,/path/to/patient_01_R1.fastq.gz,/path/to/patient_01_R2.fastq.gz
```

Execute the pipeline:

```bash
nextflow run main.nf \
    -profile docker \
    --input samplesheet.csv \
    --reference /path/to/reference.fa \
    --outdir results \
    --min_qual 20 \
    --min_depth 5
```

## Output Structure

```text
results/
├── qc/
│   ├── fastqc/
│   │   ├── <sample>_R1_fastqc.html
│   │   ├── <sample>_R1_fastqc.zip
│   │   ├── <sample>_R2_fastqc.html
│   │   └── <sample>_R2_fastqc.zip
│   └── fastp/
│       ├── <sample>.fastp.html
│       └── <sample>.fastp.json
├── aligned/
│   ├── <sample>.sorted.bam
│   ├── <sample>.sorted.bam.bai
│   ├── <sample>.flagstat.txt
│   └── <sample>.stats.txt
├── variants/
│   ├── <sample>.filtered.vcf.gz
│   ├── <sample>.filtered.vcf.gz.tbi
│   └── <sample>.bcftools_stats.txt
└── multiqc/
    ├── multiqc_report.html
    └── multiqc_data/
```

## Synthetic Validation

To guarantee deterministic, self-contained end-to-end testing (both locally and in GitHub Actions CI), [`scripts/generate_test_data.py`](scripts/generate_test_data.py) uses only the Python standard library with a fixed seed (`SEED = 42`) to synthesize:

- **`assets/test_data/ref.fa`** — A 50,000 bp random reference contig (`chr1`).
- **`assets/test_data/expected_snps.txt`** — Ground-truth table of 5 planted homozygous SNPs at coordinates `chr1:5000`, `chr1:15000`, `chr1:25000`, `chr1:35000`, and `chr1:45000`.
- **`assets/test_data/sample1_R1.fastq.gz` & `sample1_R2.fastq.gz`** — 3,333 paired-end 150 bp read pairs (~20x mean depth, mean insert size 350 bp, realistic Phred+33 quality profiles and 0.1% substitution error rate) sampled from the mutated genome.
- **`assets/test_data/samplesheet.csv`** — Ready-to-run samplesheet pointing to the synthetic FASTQ files.

Regenerate the test dataset at any time with:

```bash
python3 scripts/generate_test_data.py
```

In CI (`.github/workflows/ci.yml`), every push runs `nextflow run main.nf -profile test,docker` and verifies that all 5 ground-truth SNPs in `expected_snps.txt` are recovered in `results/variants/sample1.filtered.vcf.gz` and that `results/multiqc/multiqc_report.html` is generated.
