import { ImageResponse } from "next/og";

import { getBackendUrl } from "@/lib/backendUrl";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const backend = getBackendUrl();

  const res = await fetch(`${backend}/api/scans/${encodeURIComponent(id)}/public`, {
    cache: "no-store",
  }).catch(() => null);

  if (!res || !res.ok) {
    return new Response("Scorecard not found or not shared", { status: 404 });
  }

  const data = (await res.json()) as {
    brand_name: string;
    url: string;
    overall_score: number;
    readiness_score: number;
    visibility_score: number;
    engines: Record<string, boolean>;
    created_at: string;
  };

  const engineEntries = ["gemini", "perplexity", "openai"].map((name) => ({
    name,
    ok: Boolean(data.engines?.[name]),
  }));

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FAFAFA",
          color: "#09090B",
          padding: "56px 64px",
          fontFamily: "system-ui, sans-serif",
          border: "1px solid #E4E4E7",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "24px", fontWeight: 700 }}>
            <span style={{ color: "#059669" }}>OpticGEO</span>
            <span style={{ color: "#71717A", fontWeight: 400 }}>· Scorecard</span>
          </div>
          <div style={{ fontSize: "20px", color: "#71717A" }}>{data.created_at.slice(0, 10)}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxWidth: "700px" }}>
            <div style={{ fontSize: "52px", fontWeight: 700, lineHeight: 1.05 }}>{data.brand_name}</div>
            <div style={{ fontSize: "24px", color: "#52525B" }}>{data.url}</div>
            <div style={{ display: "flex", gap: "20px", marginTop: "18px", fontSize: "22px" }}>
              <span>Readiness: {data.readiness_score}/100</span>
              <span>·</span>
              <span>Visibility: {data.visibility_score}/100</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              width: "240px",
              height: "240px",
              borderRadius: "24px",
              border: "3px solid #059669",
              backgroundColor: "#FFFFFF",
            }}
          >
            <div style={{ fontSize: "84px", fontWeight: 800, color: "#059669", lineHeight: 1 }}>
              {data.overall_score}
            </div>
            <div style={{ fontSize: "20px", color: "#71717A", marginTop: "8px" }}>OVERALL GEO</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "18px" }}>
          {engineEntries.map((eng) => (
            <div
              key={eng.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "12px 22px",
                borderRadius: "10px",
                border: "1px solid #E4E4E7",
                backgroundColor: "#FFFFFF",
                fontSize: "20px",
                textTransform: "capitalize",
              }}
            >
              <span style={{ color: eng.ok ? "#059669" : "#EF4444", fontWeight: 700 }}>
                {eng.ok ? "✓" : "✕"}
              </span>
              <span>{eng.name}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
