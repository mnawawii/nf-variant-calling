include { BWA_INDEX; BWA_ALIGN } from '../../../modules/local/bwa_align/main'
include { BCFTOOLS_CALL        } from '../../../modules/local/bcftools_call/main'

workflow ALIGN_AND_CALL {
    take:
    ch_reads     // channel: tuple val(sample_id), path(reads)
    ch_reference // channel: path(reference.fa)

    main:
    ch_versions = Channel.empty()

    BWA_INDEX(ch_reference)
    ch_versions = ch_versions.mix(BWA_INDEX.out.versions)

    BWA_ALIGN(
        ch_reads,
        BWA_INDEX.out.fasta,
        BWA_INDEX.out.index
    )
    ch_versions = ch_versions.mix(BWA_ALIGN.out.versions.first())

    ch_regions_bed = (params.containsKey('regions_bed') && params.regions_bed)
        ? Channel.value(file(params.regions_bed, checkIfExists: true))
        : Channel.value([])
    ch_gff = (params.containsKey('gff') && params.gff)
        ? Channel.value(file(params.gff, checkIfExists: true))
        : Channel.value([])

    BCFTOOLS_CALL(
        BWA_ALIGN.out.bam,
        BWA_INDEX.out.fasta,
        BWA_INDEX.out.fai,
        ch_regions_bed,
        ch_gff
    )
    ch_versions = ch_versions.mix(BCFTOOLS_CALL.out.versions.first())

    emit:
    bam            = BWA_ALIGN.out.bam
    flagstat       = BWA_ALIGN.out.flagstat
    samtools_stats = BWA_ALIGN.out.stats
    vcf            = BCFTOOLS_CALL.out.vcf
    variants_tsv   = BCFTOOLS_CALL.out.tsv
    bcftools_stats = BCFTOOLS_CALL.out.stats
    versions       = ch_versions
}
