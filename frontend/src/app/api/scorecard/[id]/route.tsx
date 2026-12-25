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
    created_at: string;
    visibility_measured: boolean;
    headline_label: string;
    headline_score: number;
    readiness_score: number;
    visibility_score: number | null;
    engines: Record<string, boolean>;
  };

  const engineNames: Record<string, string> = {
    gemini: "Gemini",
    perplexity: "Perplexity",
    openai: "ChatGPT",
  };
  // Only engines that returned real answers come back from the API; simulated runs list none.
  const engineEntries = data.visibility_measured
    ? Object.entries(data.engines ?? {}).map(([name, mentioned]) => ({
        name: engineNames[name] ?? name,
        mentioned,
      }))
    : [];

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
          <div style={{ display: "flex", fontSize: "20px", color: "#71717A" }}>{data.created_at.slice(0, 10)}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxWidth: "700px" }}>
            <div style={{ display: "flex", fontSize: "52px", fontWeight: 700, lineHeight: 1.05 }}>{data.brand_name}</div>
            <div style={{ display: "flex", fontSize: "24px", color: "#52525B" }}>{data.url}</div>
            {data.visibility_measured && data.visibility_score !== null ? (
              <div style={{ display: "flex", gap: "20px", marginTop: "18px", fontSize: "22px" }}>
                <span>{`Readiness ${data.readiness_score}`}</span>
                <span>·</span>
                <span>{`Visibility ${data.visibility_score}`}</span>
              </div>
            ) : (
              <div style={{ display: "flex", marginTop: "18px", fontSize: "22px", color: "#52525B" }}>
                Site check only
              </div>
            )}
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
            <div style={{ display: "flex", fontSize: "84px", fontWeight: 800, color: "#059669", lineHeight: 1 }}>
              {data.headline_score}
            </div>
            <div style={{ display: "flex", fontSize: "20px", color: "#71717A", marginTop: "8px" }}>{data.headline_label}</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "18px", minHeight: "50px" }}>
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
              }}
            >
              <div
                style={{
                  display: "flex",
                  width: "12px",
                  height: "12px",
                  borderRadius: "6px",
                  backgroundColor: eng.mentioned ? "#059669" : "#A1A1AA",
                }}
              />
              <span>{eng.name}</span>
              <span style={{ color: "#71717A" }}>{eng.mentioned ? "mentioned" : "not mentioned"}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "private, no-store" } },
  );
}
