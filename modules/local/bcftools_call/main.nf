process BCFTOOLS_CALL {
    tag "${sample_id}"
    label 'process_medium'
    container 'quay.io/biocontainers/bcftools:1.25@sha256:029a49c916c4080cd1d71ce36906cbd97381dd19e4e769b017986a00598fe647'

    publishDir "${params.outdir}/variants", mode: 'copy', pattern: "*.{vcf.gz,tbi,txt,tsv}"

    input:
    tuple val(sample_id), path(bam), path(bai)
    path reference
    path fai
    path regions_bed
    path gff

    output:
    tuple val(sample_id), path("${sample_id}.filtered.vcf.gz"), path("${sample_id}.filtered.vcf.gz.tbi"), emit: vcf
    path "${sample_id}.variants.tsv",                                                                     emit: tsv
    path "${sample_id}.bcftools_stats.txt",                                                               emit: stats
    path "versions.yml",                                                                                  emit: versions

    script:
    def ploidy = params.containsKey('ploidy') && params.ploidy ? params.ploidy : 2
    def regionsArg = regions_bed ? "-R ${regions_bed}" : ""
    def gffArg = gff ? "${gff}" : ""
    """
    set -euo pipefail

    bcftools mpileup \\
        --threads ${task.cpus} \\
        -Ou \\
        -f ${reference} \\
        ${regionsArg} \\
        --annotate FORMAT/AD,FORMAT/DP,INFO/AD \\
        ${bam} \\
        | bcftools call \\
            --threads ${task.cpus} \\
            --ploidy ${ploidy} \\
            -mv \\
            -Ou \\
        | bcftools norm \\
            --threads ${task.cpus} \\
            -m -any \\
            -f ${reference} \\
            -Ou \\
        | bcftools sort -Ob -o ${sample_id}.raw.bcf

    bcftools filter \\
        --threads ${task.cpus} \\
        -i "QUAL>=${params.min_qual} && INFO/DP>=${params.min_depth}" \\
        -Oz \\
        -o ${sample_id}.pre.vcf.gz \\
        ${sample_id}.raw.bcf

    if [ -n "${gffArg}" ] && [ -f "${gffArg}" ]; then
        bcftools csq -f ${reference} -g "${gffArg}" -p a -Oz -o ${sample_id}.filtered.vcf.gz ${sample_id}.pre.vcf.gz
        QUERY_FMT="${sample_id}\\t%CHROM\\t%POS\\t%REF\\t%ALT\\t%TYPE\\t%QUAL\\t%INFO/DP\\t[%AD]\\t[%GT]\\t%INFO/BCSQ\\n"
    else
        mv ${sample_id}.pre.vcf.gz ${sample_id}.filtered.vcf.gz
        QUERY_FMT="${sample_id}\\t%CHROM\\t%POS\\t%REF\\t%ALT\\t%TYPE\\t%QUAL\\t%INFO/DP\\t[%AD]\\t[%GT]\\t.\\n"
    fi

    bcftools index -t ${sample_id}.filtered.vcf.gz
    bcftools stats ${sample_id}.filtered.vcf.gz > ${sample_id}.bcftools_stats.txt

    printf "sample_id\\tchrom\\tpos\\tref\\talt\\ttype\\tqual\\tdp\\tad\\tgt\\tconsequence\\n" > ${sample_id}.variants.tsv
    bcftools query -f "\${QUERY_FMT}" ${sample_id}.filtered.vcf.gz >> ${sample_id}.variants.tsv

    BCFTOOLS_VER=\$(bcftools --version | awk 'NR==1 {print \$2}')
    cat <<-END_VERSIONS > versions.yml
    "${task.process}":
        bcftools: \${BCFTOOLS_VER}
    END_VERSIONS
    """
}
