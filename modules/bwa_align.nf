process BWA_INDEX {
    tag "${reference.name}"
    label 'process_low'
    container 'quay.io/biocontainers/mulled-v2-fe8faa35dbf6dc65a0f7f5d4ea12e31a79f73e40:f45ad9036aa41bb10f875a330fa877d8869018a1-0'

    input:
    path reference

    output:
    path "${reference}",                        emit: fasta
    path "${reference}.fai",                    emit: fai
    path "${reference}.{amb,ann,bwt,pac,sa}",   emit: index

    script:
    """
    bwa index ${reference}
    samtools faidx ${reference}
    """
}

process BWA_ALIGN {
    tag "${sample_id}"
    label 'process_medium'
    container 'quay.io/biocontainers/mulled-v2-fe8faa35dbf6dc65a0f7f5d4ea12e31a79f73e40:f45ad9036aa41bb10f875a330fa877d8869018a1-0'

    publishDir "${params.outdir}/aligned", mode: 'copy'

    input:
    tuple val(sample_id), path(reads)
    path reference
    path bwa_index

    output:
    tuple val(sample_id), path("${sample_id}.sorted.bam"), path("${sample_id}.sorted.bam.bai"), emit: bam
    path "${sample_id}.flagstat.txt",                                                           emit: flagstat
    path "${sample_id}.stats.txt",                                                              emit: stats

    script:
    """
    bwa mem \\
        -t ${task.cpus} \\
        -R "@RG\\tID:${sample_id}\\tSM:${sample_id}\\tPL:ILLUMINA\\tLB:${sample_id}" \\
        ${reference} \\
        ${reads[0]} ${reads[1]} \\
        | samtools sort -@ ${task.cpus} -o ${sample_id}.sorted.bam -

    samtools index -@ ${task.cpus} ${sample_id}.sorted.bam
    samtools flagstat -@ ${task.cpus} ${sample_id}.sorted.bam > ${sample_id}.flagstat.txt
    samtools stats -@ ${task.cpus} ${sample_id}.sorted.bam > ${sample_id}.stats.txt
    """
}
