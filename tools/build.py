"""Builds dist/nitido.xpi and the demos dist/demo.html and dist/demo-write.html. Usage: python3 tools/build.py"""
import pathlib, re, zipfile
root = pathlib.Path(__file__).resolve().parent.parent
src, dist = root / "src", root / "dist"
dist.mkdir(exist_ok=True)
with zipfile.ZipFile(dist / "nitido.xpi", "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(p for p in src.rglob("*") if p.is_file()):
        z.write(f, f.relative_to(src).as_posix())
def demo(page, out, stubs, title, extra=""):
    """One file with the same scripts and styles as a real page, and invented mail in place of what talks to Thunderbird."""
    text = (src / page).read_text("utf-8")
    js = [p for n in re.findall(r'<script src="(.+?)">', text) for p in ([root / "demo" / s for s in stubs[n]] if n in stubs else [src / n])]
    code = "\n".join(p.read_text("utf-8") for p in js).replace("</script", "<\\/script")
    body = '<div id="app"></div>' if 'id="app"' in text else ""
    css = "".join((src / n).read_text("utf-8") for n in re.findall(r'href="(.+?\.css)"', text))
    (dist / out).write_text(f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title><style>{css}</style></head>
<body>{body}<script>window.FORCE_LANG = new URLSearchParams(location.search).get("lang") || "es";
{code}
{extra}</script></body></html>""", "utf-8")
demo("app.html", "demo.html", {"signatures.js": ["signatures.js"], "backend.js": ["mail.js", "mail.en.js", "demo.js"]}, "Nítido: demo de interfaz para Thunderbird",
  'document.querySelector(".brand").textContent = LANG === "es" ? "Nítido, con correos inventados" : "Nítido, with invented mail";')
demo("write.html", "demo-write.html", {"signatures.js": ["signatures.js"], "drafts.js": ["write.js"]}, "Nítido: demo de la ventana para escribir")
