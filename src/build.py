import base64, pathlib, hashlib, sys
H = pathlib.Path(__file__).parent; R = lambda n: (H / n).read_text()
font = base64.b64encode((H / 'overpass.woff2').read_bytes()).decode()
face = "@font-face{font-family:Overpass;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64," + font + ") format('woff2')}"
js = "\n".join(R(n) for n in ['engine.js', 'demo.js', 'tools.js', 'app.js'])
CSP = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src 'self' data:; connect-src https://api.torn.com; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'\">"
PWA = '<link rel="manifest" href="manifest.webmanifest" crossorigin="use-credentials"><link rel="icon" href="icon.png"><link rel="apple-touch-icon" href="icon.png">'
def page(head, pre):
    return R('shell.html').replace('<!--HEAD-->', head).replace('/*FONT*/', face).replace('/*CSS*/', R('style.css')).replace('/*PRE*/', pre).replace('/*JS*/', js)
out = H / 'dist'; site = H.parent / 'docs'; (out / 'preview').mkdir(parents=True, exist_ok=True); site.mkdir(exist_ok=True)
web = page(CSP + PWA, ''); (site / 'index.html').write_text(web)
(out / 'next-move.html').write_text(page(CSP, ''))
(out / 'preview/index.html').write_text(page('', 'window.PREVIEW_ONLY=true;'))
v = hashlib.sha256(web.encode()).hexdigest()[:10]
(site / 'sw.js').write_text("""const V = 'next-move-%s', FILES = ['./', 'manifest.webmanifest', 'icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Only this site's own files are cached. Torn API answers are never touched.
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('./')))); });
""" % v)
(site / 'manifest.webmanifest').write_text('{"name":"Next Move for Torn","short_name":"Next Move","start_url":"./","scope":"./","display":"standalone","background_color":"#a11d26","theme_color":"#a11d26","icons":[{"src":"icon.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]}')
from PIL import Image, ImageDraw
im = Image.new('RGB', (512, 512), '#a11d26'); d = ImageDraw.Draw(im); d.line([(130, 256), (360, 256)], fill='white', width=52); d.line([(262, 150), (372, 256), (262, 362)], fill='white', width=52, joint='curve'); im.save(site / 'icon.png')
print(len(web))
