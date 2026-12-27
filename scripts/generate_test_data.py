#!/usr/bin/env python3
"""
Generate a deterministic synthetic paired-end sequencing dataset with known
homozygous SNPs for validating the nf-variant-calling Nextflow pipeline.

Uses only the Python standard library and a fixed random seed so outputs are
100% reproducible across runs.
"""

from __future__ import annotations

import argparse
import csv
import gzip
from pathlib import Path
import random


SEED = 42
GENOME_LENGTH = 50_000
CHROM_NAME = "chr1"
READ_LENGTH = 150
TARGET_COVERAGE = 20
INSERT_MEAN = 350
INSERT_SD = 30
MIN_INSERT = 250
MAX_INSERT = 500
BASE_ERROR_RATE = 0.001

# 1-based coordinates for 5 planted homozygous SNPs (well away from contig edges)
SNP_POSITIONS = [5_000, 15_000, 25_000, 35_000, 45_000]

BASES = ("A", "C", "G", "T")
COMPLEMENT = str.maketrans("ACGTacgtNn", "TGCAtgcaNn")


def reverse_complement(seq: str) -> str:
    return seq.translate(COMPLEMENT)[::-1]


def generate_reference(length: int, rng: random.Random) -> str:
    return "".join(rng.choices(BASES, k=length))


def introduce_snps(
    ref_seq: str, positions: list[int], rng: random.Random
) -> tuple[str, list[tuple[str, int, str, str]]]:
    """Introduce deterministic homozygous SNPs at 1-based genomic coordinates."""
    seq_list = list(ref_seq)
    records: list[tuple[str, int, str, str]] = []

    for pos in positions:
        idx = pos - 1
        ref_base = seq_list[idx]
        # Choose a deterministic transition/transversion different from ref_base
        alt_choices = [b for b in BASES if b != ref_base]
        alt_base = rng.choice(alt_choices)
        seq_list[idx] = alt_base
        records.append((CHROM_NAME, pos, ref_base, alt_base))

    return "".join(seq_list), records


def mutate_with_sequencing_errors(
    seq: str, error_rate: float, rng: random.Random
) -> tuple[str, str]:
    """Apply low-rate base substitution errors and generate realistic Phred+33 scores."""
    out_bases: list[str] = []
    out_quals: list[str] = []
    read_len = len(seq)

    for i, base in enumerate(seq):
        # Slight realistic quality taper toward the 3' end (Q37 -> Q31)
        mean_q = 37 - int(6 * (i / read_len))
        q_score = max(25, min(40, mean_q + rng.randint(-2, 2)))

        if rng.random() < error_rate:
            alt_bases = [b for b in BASES if b != base]
            out_bases.append(rng.choice(alt_bases))
            q_score = rng.randint(20, 25)
        else:
            out_bases.append(base)

        out_quals.append(chr(q_score + 33))

    return "".join(out_bases), "".join(out_quals)


def write_fasta(path: Path, chrom: str, seq: str, width: int = 80) -> None:
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(f">{chrom}\n")
        for i in range(0, len(seq), width):
            fh.write(seq[i : i + width] + "\n")


def write_expected_snps(path: Path, snps: list[tuple[str, int, str, str]]) -> None:
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write("CHROM\tPOS\tREF\tALT\n")
        for chrom, pos, ref_base, alt_base in snps:
            fh.write(f"{chrom}\t{pos}\t{ref_base}\t{alt_base}\n")


def generate_paired_reads(
    sample_seq: str,
    r1_path: Path,
    r2_path: Path,
    sample_name: str,
    coverage: int,
    read_len: int,
    rng: random.Random,
) -> int:
    genome_len = len(sample_seq)
    num_pairs = round((genome_len * coverage) / (2 * read_len))

    with (
        gzip.GzipFile(filename=str(r1_path), mode="wb", mtime=0) as gz1,
        gzip.GzipFile(filename=str(r2_path), mode="wb", mtime=0) as gz2,
    ):
        for pair_idx in range(1, num_pairs + 1):
            insert_size = int(round(rng.gauss(INSERT_MEAN, INSERT_SD)))
            insert_size = max(MIN_INSERT, min(MAX_INSERT, insert_size))

            start = rng.randint(0, genome_len - insert_size)
            fragment = sample_seq[start : start + insert_size]

            raw_r1 = fragment[:read_len]
            raw_r2 = reverse_complement(fragment[-read_len:])

            seq_r1, qual_r1 = mutate_with_sequencing_errors(
                raw_r1, BASE_ERROR_RATE, rng
            )
            seq_r2, qual_r2 = mutate_with_sequencing_errors(
                raw_r2, BASE_ERROR_RATE, rng
            )

            header_r1 = f"@{sample_name}:{pair_idx}:1:1:1/1\n"
            header_r2 = f"@{sample_name}:{pair_idx}:1:1:1/2\n"

            gz1.write(f"{header_r1}{seq_r1}\n+\n{qual_r1}\n".encode("ascii"))
            gz2.write(f"{header_r2}{seq_r2}\n+\n{qual_r2}\n".encode("ascii"))

    return num_pairs


def write_samplesheet(path: Path, sample_name: str, r1_rel: str, r2_rel: str) -> None:
    with path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow([
            "sample_id",
            "fastq_1",
            "fastq_2",
            "platform",
            "assay",
            "batch_id",
            "collection_date",
            "pdst_file",
        ])
        writer.writerow([
            sample_name,
            r1_rel,
            r2_rel,
            "illumina",
            "wgs",
            "SYNTHETIC-TEST-01",
            "",
            "",
        ])


def parse_args() -> argparse.Namespace:
    repo_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Generate deterministic synthetic reference and paired-end reads with known SNPs."
    )
    parser.add_argument(
        "--outdir",
        type=Path,
        default=repo_root / "assets" / "test_data",
        help="Output directory for synthetic test files (default: assets/test_data).",
    )
    parser.add_argument(
        "--sample",
        type=str,
        default="sample1",
        help="Sample identifier (default: sample1).",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=SEED,
        help=f"Random seed for deterministic generation (default: {SEED}).",
    )
    parser.add_argument(
        "--coverage",
        type=int,
        default=TARGET_COVERAGE,
        help=f"Target sequencing depth (default: {TARGET_COVERAGE}x).",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    outdir: Path = args.outdir
    outdir.mkdir(parents=True, exist_ok=True)

    rng = random.Random(args.seed)

    ref_seq = generate_reference(GENOME_LENGTH, rng)
    mutated_seq, snps = introduce_snps(ref_seq, SNP_POSITIONS, rng)

    ref_path = outdir / "ref.fa"
    snps_path = outdir / "expected_snps.txt"
    r1_path = outdir / f"{args.sample}_R1.fastq.gz"
    r2_path = outdir / f"{args.sample}_R2.fastq.gz"
    samplesheet_path = outdir / "samplesheet.csv"

    write_fasta(ref_path, CHROM_NAME, ref_seq)
    write_expected_snps(snps_path, snps)
    num_pairs = generate_paired_reads(
        sample_seq=mutated_seq,
        r1_path=r1_path,
        r2_path=r2_path,
        sample_name=args.sample,
        coverage=args.coverage,
        read_len=READ_LENGTH,
        rng=rng,
    )

    # Paths relative to repository root so the samplesheet is portable across machines/CI
    repo_root = Path(__file__).resolve().parent.parent
    try:
        r1_rel = r1_path.resolve().relative_to(repo_root).as_posix()
        r2_rel = r2_path.resolve().relative_to(repo_root).as_posix()
    except ValueError:
        r1_rel = str(r1_path.resolve())
        r2_rel = str(r2_path.resolve())

    write_samplesheet(samplesheet_path, args.sample, r1_rel, r2_rel)

    achieved_cov = (num_pairs * 2 * READ_LENGTH) / GENOME_LENGTH
    print(f"Generated synthetic test dataset in: {outdir}")
    print(f"  Reference : {ref_path.name} ({GENOME_LENGTH:,} bp, contig '{CHROM_NAME}')")
    print(
        f"  Reads     : {r1_path.name}, {r2_path.name} "
        f"({num_pairs:,} pairs x {READ_LENGTH} bp, {achieved_cov:.2f}x coverage)"
    )
    print(f"  SNPs      : {snps_path.name} ({len(snps)} homozygous SNPs)")
    for chrom, pos, ref_base, alt_base in snps:
        print(f"              {chrom}:{pos} {ref_base} -> {alt_base}")
    print(f"  Sheet     : {samplesheet_path.name}")


if __name__ == "__main__":
    main()
