"""Builds dist/nitido.xpi and dist/demo.html. Usage: python3 tools/build.py"""
import pathlib, re, zipfile, json
root = pathlib.Path(__file__).resolve().parent.parent
src, dist = root / "src", root / "dist"
dist.mkdir(exist_ok=True)
with zipfile.ZipFile(dist / "nitido.xpi", "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(p for p in src.rglob("*") if p.is_file()):
        z.write(f, f.relative_to(src).as_posix())
# The same scripts as the real page, with the invented mail in place of backend.js.
names = re.findall(r'<script src="(.+?)">', (src / "app.html").read_text("utf-8"))
js = [p for n in names for p in ([root / "demo/mail.js", root / "demo/mail.en.js", root / "demo/demo.js"] if n == "backend.js" else [src / n])]
code = "\n".join(p.read_text("utf-8") for p in js).replace("</script", "<\\/script")
html = f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nítido: demo de interfaz para Thunderbird</title><meta name="claude:search" content="Demo de una interfaz de correo para Thunderbird llamada Nítido, con estilo Windows 11 y una mezcla de Outlook y Gmail. Se navega una bandeja de entrada con correos inventados, se leen conversaciones y se prueban las vistas Por responder y Esperando respuesta."><style>{(src / 'app.css').read_text('utf-8')}</style></head>
<body><div id="app"></div><script>window.FORCE_LANG = new URLSearchParams(location.search).get("lang") || "es";
{code}
document.querySelector(".brand").textContent = LANG === "es" ? "Nítido, con correos inventados" : "Nítido, with invented mail";</script></body></html>"""
(dist / "demo.html").write_text(html, "utf-8")
