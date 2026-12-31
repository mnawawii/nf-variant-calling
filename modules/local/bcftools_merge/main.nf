process BCFTOOLS_MERGE {
    label 'process_low'
    container 'quay.io/biocontainers/bcftools:1.25@sha256:029a49c916c4080cd1d71ce36906cbd97381dd19e4e769b017986a00598fe647'

    publishDir "${params.outdir}/variants", mode: 'copy', pattern: "cohort.*"

    input:
    path vcfs
    path tbis
    path tsvs

    output:
    path "cohort.merged.vcf.gz",        emit: merged_vcf
    path "cohort.merged.vcf.gz.tbi",    emit: merged_tbi
    path "cohort.variants_summary.tsv", emit: summary_tsv
    path "versions.yml",                emit: versions

    script:
    """
    set -euo pipefail

    VCF_LIST=(\$(ls *.filtered.vcf.gz | sort))
    if [ "\${#VCF_LIST[@]}" -gt 1 ]; then
        bcftools merge --threads ${task.cpus} -Oz -o cohort.merged.vcf.gz "\${VCF_LIST[@]}"
    else
        cp "\${VCF_LIST[0]}" cohort.merged.vcf.gz
    fi
    bcftools index -t cohort.merged.vcf.gz

    printf "sample_id\\tchrom\\tpos\\tref\\talt\\ttype\\tqual\\tdp\\tad\\tgt\\tconsequence\\n" > cohort.variants_summary.tsv
    for f in \$(ls *.variants.tsv | sort); do
        tail -n +2 "\$f" >> cohort.variants_summary.tsv
    done

    BCFTOOLS_VER=\$(bcftools --version | awk 'NR==1 {print \$2}')
    cat <<-END_VERSIONS > versions.yml
    "${task.process}":
        bcftools: \${BCFTOOLS_VER}
    END_VERSIONS
    """
}
