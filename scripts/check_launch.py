"""Run against a locally seeded production build. No real user data required."""
import argparse
from urllib.request import urlopen
from xml.etree import ElementTree


def check(base, origin, scan):
    def get(path):
        with urlopen(base + path, timeout=20) as response:
            return response.read(), response.headers

    data, _ = get("/sitemap.xml")
    urls = {node.text for node in ElementTree.fromstring(data).findall(".//{*}loc")}
    expected = {origin + path for path in ("/", "/why-geo", "/pricing", "/privacy", "/terms")}
    assert urls == expected, urls
    assert f"Sitemap: {origin}/sitemap.xml".encode() in get("/robots.txt")[0]
    assert f'property="og:image" content="{origin}/api/social"'.encode() in get("/")[0]
    for path in ["/workspace/settings", "/login", "/forgot-password", "/signup"]:
        assert "noindex" in get(path)[1].get("X-Robots-Tag", ""), path
    for path in ["/api/social", f"/api/scorecard/{scan}"]:
        body, headers = get(path)
        assert headers.get_content_type() == "image/png" and body.startswith(b"\x89PNG"), path
    print("Sitemap, crawler directives, marketing and scorecard previews passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3000")
    parser.add_argument("--origin", default="http://localhost:3000")
    parser.add_argument("--scan", default="a11y-scorecard")
    args = parser.parse_args()
    check(args.base.rstrip("/"), args.origin.rstrip("/"), args.scan)
