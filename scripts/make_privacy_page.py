"""PRIVACY.md -> docs/privacy.html (GitHub Pages /docs). Usage: python3 scripts/make_privacy_page.py"""
import html, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
lines = open(os.path.join(root, "PRIVACY.md"), encoding="utf-8").read().splitlines()

def inline(t):
    t = html.escape(t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    return re.sub(r'\[([^]]+)\]\((https://[^)]+)\)', r'<a href="\2">\1</a>', t)

body, in_list = [], False
for ln in lines:
    if ln.startswith("# "):
        body.append(f"<h1>{inline(ln[2:])}</h1>")
    elif ln.startswith("- "):
        if not in_list: body.append("<ul>"); in_list = True
        body.append(f"<li>{inline(ln[2:])}</li>")
    else:
        if in_list: body.append("</ul>"); in_list = False
        if ln.strip(): body.append(f"<p>{inline(ln)}</p>")
if in_list: body.append("</ul>")

page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sarmalix Privacy Policy</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px 16px;color:#111}}
h1{{font-size:26px}}li{{margin:10px 0}}@media(prefers-color-scheme:dark){{body{{background:#0b1020;color:#e8ecf8}}a{{color:#b2bdff}}}}</style></head>
<body>{chr(10).join(body)}</body></html>
"""
open(os.path.join(root, "docs", "privacy.html"), "w", encoding="utf-8").write(page)
print("docs/privacy.html generated")
