// Loaded on an authorized page only. Send numeric observations, never page content.
const send = ({ name, value, id }) => {
  if (!Number.isFinite(value)) return;
  const sample = JSON.stringify({
    name,
    value,
    id,
    device: innerWidth < 768 ? "mobile" : "desktop",
  });
  fetch(endpoint, {
    method: "POST",
    mode: "no-cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
    body: sample,
  }).catch(() => {});
};
for (const metric of ["LCP", "CLS", "INP", "TTFB", "FCP"]) {
  webVitals["on" + metric](send, { reportAllChanges: true });
}
