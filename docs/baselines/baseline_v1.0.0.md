# Baseline Record — `nf-variant-calling` (`v1.0.0`, pre-Phase 2)

> **Research Use Only:** Recorded from committed deterministic synthetic test inputs and saved GitHub Actions CI logs. Not a clinical diagnostic tool.

**Recorded on (UTC):** 2026-12-27  
**Baseline `main` commit:** `fb9fdd4911fb4894487335ccc042ab5a31cf6c73`  
**Source:** Committed synthetic dataset (`assets/test_data/*`) and saved GitHub Actions CI run `51800617154`.

---

## 1. Saved CI Functional Test Baseline

- **Workflow:** `CI - Variant Calling Pipeline` (`.github/workflows/ci.yml`)
- **Run ID:** `51800617154` (`2026-12-25T14:35:28Z`, conclusion: `success`, duration: `1m 11s`)
- **Nextflow version observed in CI:** `26.10.9 build 15737` (Java 21 Temurin)
- **Command:** `nextflow run main.nf -profile test,docker`
- **Synthetic dataset:** `SEED = 42`, 50,000 bp `chr1` reference, 3,333 PE150 read pairs (~20× depth)
- **Observed outcome in CI log:**
  - `Expected SNPs : 5`
  - `Observed SNPs : 5`
  - `SUCCESS: All expected SNPs were detected.`
  - `results/multiqc/multiqc_report.html` generated (`MultiQC 1.35`).

### Ground-Truth Planted SNPs (`assets/test_data/expected_snps.txt`)

| CHROM | POS | REF | ALT |
| :--- | ---: | :---: | :---: |
| `chr1` | 5000 | C | T |
| `chr1` | 15000 | A | G |
| `chr1` | 25000 | G | A |
| `chr1` | 35000 | C | A |
| `chr1` | 45000 | T | G |

---

## 2. Baseline Input Artifact Checksums (SHA-256)

```text
b5a090047407253d0b7b377de95ee3316d37247de2a67c3ccaf52fea241a766a  assets/test_data/expected_snps.txt
d2817cac06c62a8527cc8059c9f9d2e64ba821c87c1724ad7fc6784994fbd7eb  assets/test_data/ref.fa
2d5eb4ecbd30f19ad56d7f84ac970c09c8cbe0fa08c19b7735f893f6da457ce5  assets/test_data/samplesheet.csv
317ea1eabe21e44a49e23d103840e376012b82af98d980af0785f24cc242d560  assets/test_data/sample1_R1.fastq.gz
c01a8cbd8f9d58b9928fa832daebf5ec93a5258694fa9434ad31a1c1a5c2a012  assets/test_data/sample1_R2.fastq.gz
```
