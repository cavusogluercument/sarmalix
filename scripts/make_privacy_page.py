"""Generate bilingual public privacy page + embedded Turkish policy from Markdown.
Usage: python3 scripts/make_privacy_page.py [--check]
"""
import argparse
import html
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


def inline(text):
    text = html.escape(text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    return re.sub(r'\[([^]]+)\]\((https://[^)]+)\)',
                  r'<a href="\2" target="_blank" rel="noopener noreferrer">\1</a>', text)


def render(source, heading=True):
    body, in_list = [], False
    for line in source.splitlines():
        if line.startswith("# "):
            if heading:
                body.append(f"<h1>{inline(line[2:])}</h1>")
        elif line.startswith("- "):
            if not in_list:
                body.append("<ul>")
                in_list = True
            body.append(f"<li>{inline(line[2:])}</li>")
        else:
            if in_list:
                body.append("</ul>")
                in_list = False
            if line.strip():
                body.append(f"<p>{inline(line)}</p>")
    if in_list:
        body.append("</ul>")
    return "\n".join(body)


def outputs():
    tr = (ROOT / "PRIVACY_TR.md").read_text(encoding="utf-8")
    en = (ROOT / "PRIVACY.md").read_text(encoding="utf-8")
    page = f"""<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sarmalix Gizlilik Politikası / Privacy Policy</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:780px;margin:0 auto;padding:24px 16px;color:#111}}
h1{{font-size:26px}}li{{margin:10px 0}}nav{{margin-bottom:18px}}section+section{{border-top:1px solid #888;padding-top:22px;margin-top:32px}}
@media(prefers-color-scheme:dark){{body{{background:#0b1020;color:#e8ecf8}}a{{color:#b2bdff}}}}</style></head>
<body><nav aria-label="Language / Dil"><a href="#tr">Türkçe</a> · <a href="#en" lang="en">English</a></nav>
<section id="tr" lang="tr">{render(tr)}</section>
<section id="en" lang="en">{render(en)}</section>
</body></html>
"""
    index_path = ROOT / "web/index.html"
    index = index_path.read_text(encoding="utf-8")
    begin, end = "      <!-- PRIVACY_TR_BEGIN -->", "      <!-- PRIVACY_TR_END -->"
    if index.count(begin) != 1 or index.count(end) != 1:
        raise ValueError("Expected one embedded policy marker pair")
    fragment = "\n".join("      " + line for line in render(tr, heading=False).splitlines())
    pattern = re.escape(begin) + r"[\s\S]*?" + re.escape(end)
    index = re.sub(pattern, lambda _: begin + "\n" + fragment + "\n" + end, index)
    return {ROOT / "docs/privacy.html": page, index_path: index}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for path, expected in outputs().items():
        if args.check:
            if path.read_text(encoding="utf-8") != expected:
                raise SystemExit(f"Stale privacy policy: {path.relative_to(ROOT)}")
        else:
            path.write_text(expected, encoding="utf-8")
        print(f"{path.relative_to(ROOT)} {'verified' if args.check else 'generated'}")


if __name__ == "__main__":
    main()
