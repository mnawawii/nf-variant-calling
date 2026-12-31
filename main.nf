nextflow.enable.dsl = 2

include { VALIDATE_SAMPLESHEET } from './subworkflows/local/validate_samplesheet/main'
include { PREPROCESS_QC        } from './subworkflows/local/preprocess_qc/main'
include { ALIGN_AND_CALL       } from './subworkflows/local/align_and_call/main'
include { BCFTOOLS_MERGE       } from './modules/local/bcftools_merge/main'
include { MULTIQC              } from './modules/local/multiqc/main'

def helpMessage() {
    log.info """
    =====================================================================
     nf-variant-calling v${workflow.manifest.version} : Paired-End Variant Calling Pipeline
     RESEARCH USE ONLY — NOT A VALIDATED CLINICAL DIAGNOSTIC TOOL
    =====================================================================
    Usage:
      nextflow run main.nf -profile test,docker
      nextflow run main.nf -profile docker --input samplesheet.csv --reference ref.fa --outdir results

    Required arguments (unless using -profile test):
      --input <path>                    Samplesheet v1 CSV (sample_id,fastq_1,fastq_2,platform,assay,batch_id,...)
      --reference <path>                Reference genome FASTA file

    Optional arguments:
      --outdir <path>                   Output directory [default: ${params.outdir}]
      --mark_duplicates <bool>          Mark PCR duplicates via samtools markdup [default: ${params.mark_duplicates}]
      --ploidy <int>                    BCFtools calling ploidy (1=haploid/bacteria, 2=diploid) [default: ${params.ploidy}]
      --min_qual <int>                  Minimum BCFtools QUAL filter [default: ${params.min_qual}]
      --min_depth <int>                 Minimum BCFtools INFO/DP filter [default: ${params.min_depth}]
      --regions_bed <path>              Optional BED file for targeted / amplicon / exome calling [default: null]
      --gff <path>                      Optional GFF3 file for functional annotation (bcftools csq) [default: null]
      --limit <int>                     Optional maximum number of samples to process [default: null]
      --allow_legacy_samplesheet <bool> Accept legacy 3-column samplesheets [default: ${params.allow_legacy_samplesheet}]
      --max_cpus <int>                  Maximum CPUs per process [default: ${params.max_cpus}]
      --max_memory <str>                Maximum memory per process [default: ${params.max_memory}]
      --help                            Show this help message and exit

    Profiles:
      -profile docker                   Run with digest-pinned BioContainers via Docker
      -profile podman                   Run with digest-pinned BioContainers via Podman
      -profile singularity              Run with digest-pinned BioContainers via Singularity
      -profile test,docker              Run built-in deterministic synthetic test (5 planted SNPs)
    =====================================================================
    """.stripIndent()
}

workflow {
    if (params.help) {
        helpMessage()
        exit 0
    }

    if (!params.input) {
        error "Missing required parameter: --input <samplesheet.csv>. Run with '--help' or '-profile test,docker'."
    }
    if (!params.reference) {
        error "Missing required parameter: --reference <ref.fa>. Run with '--help' or '-profile test,docker'."
    }

    log.info """
    =====================================================================
     nf-variant-calling v${workflow.manifest.version} : Paired-End Variant Calling Pipeline
     RESEARCH USE ONLY — NOT A VALIDATED CLINICAL DIAGNOSTIC TOOL
    =====================================================================
     Samplesheet     : ${params.input}
     Reference       : ${params.reference}
     Output dir      : ${params.outdir}
     Mark Duplicates : ${params.mark_duplicates}
     Ploidy          : ${params.ploidy}
     Min QUAL        : ${params.min_qual}
     Min Depth       : ${params.min_depth}
     Regions BED     : ${params.regions_bed ?: 'whole-genome'}
     Annotation GFF3 : ${params.gff ?: 'none'}
    =====================================================================
    """.stripIndent()

    // 1. Validate Samplesheet v1 (local paired-end reads)
    ch_samplesheet = Channel.fromPath(params.input, checkIfExists: true)
    VALIDATE_SAMPLESHEET(ch_samplesheet, params.allow_legacy_samplesheet, params.limit)

    VALIDATE_SAMPLESHEET.out.remote_reads.subscribe { row ->
        error "Remote FASTQ URIs are not downloaded directly by nf-variant-calling (sample '${row[0]}'). Download locally first or use tb-drug-resistance-pipeline."
    }

    ch_reference = Channel.value(file(params.reference, checkIfExists: true))

    // 2. Raw read QC & adapter/quality trimming
    PREPROCESS_QC(VALIDATE_SAMPLESHEET.out.local_reads)

    // 3. Reference indexing, BWA-MEM alignment (+ optional markdup), and BCFtools normalized variant calling
    ALIGN_AND_CALL(PREPROCESS_QC.out.trimmed_reads, ch_reference)

    // 4. Cohort-level VCF merge and unified variants_summary.tsv
    BCFTOOLS_MERGE(
        ALIGN_AND_CALL.out.vcf.map { _sample_id, vcf, _tbi -> vcf }.collect(),
        ALIGN_AND_CALL.out.vcf.map { _sample_id, _vcf, tbi -> tbi }.collect(),
        ALIGN_AND_CALL.out.variants_tsv.collect()
    )

    // 5. Collect software versions across all modules into results/pipeline_info/software_versions.yml
    Channel.empty()
        .mix(PREPROCESS_QC.out.versions)
        .mix(ALIGN_AND_CALL.out.versions)
        .mix(BCFTOOLS_MERGE.out.versions)
        .collectFile(
            name: 'software_versions.yml',
            storeDir: "${params.outdir}/pipeline_info",
            newLine: true
        )

    // 6. Aggregate QC reports into MultiQC
    ch_multiqc_files = Channel.empty()
        .mix(PREPROCESS_QC.out.fastqc_zip.map { _sample_id, zips -> zips })
        .mix(PREPROCESS_QC.out.fastp_json)
        .mix(ALIGN_AND_CALL.out.flagstat)
        .mix(ALIGN_AND_CALL.out.samtools_stats)
        .mix(ALIGN_AND_CALL.out.bcftools_stats)
        .collect()

    MULTIQC(ch_multiqc_files)
}
