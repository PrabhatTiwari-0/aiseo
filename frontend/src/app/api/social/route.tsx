import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", padding: 76, color: "#fafaff",
      background: "linear-gradient(125deg, #0b0918 32%, #312161)", flexDirection: "column", justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 42, fontWeight: 700 }}>
        <div style={{ width: 40, height: 40, marginRight: 16, borderRadius: 30, border: "9px solid #b9a0ff" }} />
        OpticGEO
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 88, fontWeight: 700, lineHeight: 1.07, letterSpacing: -4 }}>
        <span>Does AI recommend</span>
        <span style={{ color: "#c8b5ff" }}>your business?</span>
      </div>
      <div style={{ fontSize: 33 }}>Check your visibility in AI search and see what to fix first.</div>
    </div>,
    { width: 1200, height: 630 },
  );
}
