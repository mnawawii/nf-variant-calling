nextflow.enable.dsl = 2

include { FASTQC               } from './modules/fastqc'
include { FASTP                } from './modules/fastp'
include { BWA_INDEX; BWA_ALIGN } from './modules/bwa_align'
include { BCFTOOLS_CALL        } from './modules/bcftools_call'
include { MULTIQC              } from './modules/multiqc'

def resolveInputPath(String rawPath) {
    def candidate = file(rawPath)
    if (candidate.exists()) {
        return candidate
    }
    def projectCandidate = file("${projectDir}/${rawPath}")
    if (projectCandidate.exists()) {
        return projectCandidate
    }
    error "Input file not found: '${rawPath}' (checked working directory and '${projectDir}')"
}

workflow {
    if (!params.input) {
        error "Missing required parameter: --input <samplesheet.csv>. Run with '-profile test,docker' for the built-in test dataset."
    }
    if (!params.reference) {
        error "Missing required parameter: --reference <ref.fa>. Run with '-profile test,docker' for the built-in test dataset."
    }

    log.info """
    =========================================================
     nf-variant-calling : Paired-End Variant Calling Pipeline
    =========================================================
     Samplesheet : ${params.input}
     Reference   : ${params.reference}
     Output dir  : ${params.outdir}
     Min QUAL    : ${params.min_qual}
     Min Depth   : ${params.min_depth}
    =========================================================
    """.stripIndent()

    // Parse CSV samplesheet: sample,fastq_1,fastq_2
    ch_reads = Channel
        .fromPath(params.input, checkIfExists: true)
        .splitCsv(header: true, strip: true)
        .map { row ->
            if (!row.sample || !row.fastq_1 || !row.fastq_2) {
                error "Invalid samplesheet row (expected columns 'sample,fastq_1,fastq_2'): ${row}"
            }
            def r1 = resolveInputPath(row.fastq_1 as String)
            def r2 = resolveInputPath(row.fastq_2 as String)
            tuple(row.sample as String, [r1, r2])
        }

    ch_reference = Channel.value(file(params.reference, checkIfExists: true))

    // 1. Raw read QC
    FASTQC(ch_reads)

    // 2. Adapter trimming and quality filtering
    FASTP(ch_reads)

    // 3. Reference indexing (once per run) and BWA-MEM alignment + Samtools sort/index
    BWA_INDEX(ch_reference)
    BWA_ALIGN(
        FASTP.out.reads,
        BWA_INDEX.out.fasta,
        BWA_INDEX.out.index
    )

    // 4. Variant calling (bcftools mpileup + call) and filtering
    BCFTOOLS_CALL(
        BWA_ALIGN.out.bam,
        BWA_INDEX.out.fasta,
        BWA_INDEX.out.fai
    )

    // 5. Aggregate QC reports into MultiQC
    ch_multiqc_files = Channel.empty()
        .mix(FASTQC.out.zip.map { _sample_id, zips -> zips })
        .mix(FASTP.out.json)
        .mix(BWA_ALIGN.out.flagstat)
        .mix(BWA_ALIGN.out.stats)
        .mix(BCFTOOLS_CALL.out.stats)
        .collect()

    MULTIQC(ch_multiqc_files)
}
