import React from "react";

export const BrandLogo: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    style={{ flexShrink: 0, display: "block" }}
  >
    <defs>
      <linearGradient id="vf-mini-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0F766E" />
        <stop offset="100%" stopColor="#0D3B38" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#vf-mini-bg)" />
    <rect x="13" y="19" width="38" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.32" />
    <rect x="13" y="27" width="16" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.94" />
    <rect x="33" y="27" width="18" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.94" />
    <rect x="19" y="35" width="32" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.9" />
    <rect x="13" y="43" width="28" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.86" />
    <line x1="37" y1="15" x2="37" y2="50" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 3" />
    <circle cx="37" cy="37" r="4.5" fill="#F59E0B" stroke="#0D3B38" strokeWidth="1.5" />
  </svg>
);
