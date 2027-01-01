import React from "react";

export const BrandLogo: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <span
    className="mono"
    aria-hidden="true"
    style={{
      width: size,
      height: size,
      borderRadius: Math.max(5, Math.round(size * 0.22)),
      background: "var(--accent, #0F766E)",
      color: "#FFFFFF",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: Math.max(10, Math.round(size * 0.46)),
      fontWeight: 700,
      letterSpacing: "-0.02em",
      lineHeight: 1,
      flexShrink: 0,
      userSelect: "none",
    }}
  >
    VF
  </span>
);
