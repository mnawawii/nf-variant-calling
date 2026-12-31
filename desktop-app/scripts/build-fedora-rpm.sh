#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UNPACKED="${ROOT_DIR}/dist-desktop/linux-unpacked"
OUT_DIR="${ROOT_DIR}/dist-desktop"
VERSION="1.0.0"

if [ ! -d "${UNPACKED}" ]; then
  echo "ERROR: ${UNPACKED} not found. Run electron-builder --linux dir first." >&2
  exit 1
fi

TMP_TOP="$(mktemp -d /tmp/variantflow-rpm.XXXXXX)"
trap 'rm -rf "${TMP_TOP}"' EXIT
mkdir -p "${TMP_TOP}"/{BUILD,RPMS,SOURCES,SPECS,SRPMS}

cat > "${TMP_TOP}/SPECS/variantflow.spec" <<EOF
%global debug_package %{nil}
%global _build_id_links none
AutoReqProv: no

Name:           variantflow
Version:        ${VERSION}
Release:        1%{?dist}
Summary:        Desktop workbench for mnawawii/nf-variant-calling (BWA-MEM + BCFtools)
License:        MIT
URL:            https://github.com/mnawawii/nf-variant-calling

%description
Zero-CLI Electron + React desktop workbench for running the Nextflow DSL2
paired-end variant calling pipeline (FastQC, fastp, BWA-MEM, Samtools markdup,
BCFtools normalized calling & merging, MultiQC) with A4 PDF and CSV reports.

%install
mkdir -p %{buildroot}/opt/variantflow
cp -a "${UNPACKED}/." %{buildroot}/opt/variantflow/
mkdir -p %{buildroot}/usr/bin
ln -sf /opt/variantflow/variantflow %{buildroot}/usr/bin/variantflow
mkdir -p %{buildroot}/usr/share/icons/hicolor/512x512/apps
install -m 0644 "${ROOT_DIR}/build/icon.png" %{buildroot}/usr/share/icons/hicolor/512x512/apps/variantflow.png
mkdir -p %{buildroot}/usr/share/applications
cat > %{buildroot}/usr/share/applications/variantflow.desktop <<'DESKTOP'
[Desktop Entry]
Name=VariantFlow
Comment=Paired-End Variant Calling Workbench (Nextflow DSL2 · BWA + BCFtools)
Exec=/usr/bin/variantflow %U
Icon=variantflow
Terminal=false
Type=Application
Categories=Science;Biology;Education;
DESKTOP

%files
/opt/variantflow
/usr/bin/variantflow
/usr/share/icons/hicolor/512x512/apps/variantflow.png
/usr/share/applications/variantflow.desktop
EOF

rpmbuild --define "_topdir ${TMP_TOP}" -bb "${TMP_TOP}/SPECS/variantflow.spec"
RPM_FILE="$(find "${TMP_TOP}/RPMS" -name '*.rpm' | head -n 1)"
cp "${RPM_FILE}" "${OUT_DIR}/"
ls -lh "${OUT_DIR}/$(basename "${RPM_FILE}")"
