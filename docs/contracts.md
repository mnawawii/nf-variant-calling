# Data Contracts Reference

> **Research Use Only:** This repository is part of a connected research bioinformatics portfolio and is not a validated clinical diagnostic tool.

All versioned data contracts for the connected TB genomics portfolio are maintained in one canonical location:

- **Canonical source:** [`tb-drug-resistance-pipeline/docs/contracts/`](https://github.com/mnawawii/tb-drug-resistance-pipeline/tree/phase-1-contracts/docs/contracts) (Contract version `1.0.0`)

## Contracts Relevant to `nf-variant-calling`

1. **Samplesheet v1 (`samplesheet.v1.schema.json`)** — Adopted in Phase 2 so `nf-variant-calling` and `tb-drug-resistance-pipeline` validate the exact same CSV header (`sample_id`, `fastq_1`, `fastq_2`, `platform`, `assay`, `batch_id`, optional `collection_date`, `pdst_file`) and pseudonymous `sample_id` rules.
2. **Results Manifest v1 (`results_manifest.sample.v1.schema.json`)** — Defines artifact paths (`multiqc_report`, `vcf`, `vcf_index`, `bam`, `bam_index`) produced by shared modules from this repository.
