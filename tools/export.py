#!/usr/bin/env python3
"""Export the 'Designed For' canvas artboard (Main.dc.html) to the static site's index.html."""
import json, re, sys, pathlib

src = pathlib.Path(sys.argv[1]).read_text()
out = pathlib.Path(sys.argv[2])
runtime = pathlib.Path(__file__).with_name('dc-lite.js').read_text()

ASSETS = {
    'a534fd499d87e0b13cdd6a0eb3db9437': 'assets/ai-products-film.mp4',
    'fe42bba2a3bc8062c0e32b08fc4c1052': 'assets/ai-products-poster.jpg',
    '1117fa1696b500cbe1fb803444d706b6': 'assets/the-pit.mp4',
    '1e797f0f57544be1f3ee934a8dcc9c49': 'assets/the-pit.jpg',
    '3c4485ac13403fbfdec12dd50d67467f': 'assets/the-river.mp4',
    '9e6dbecb41f023600272cdd6e41758b8': 'assets/the-river.jpg',
    'c0d8fd75babb889b0005560a4ad405a4': 'assets/the-studio.mp4',
    '7cf49711bb566401f5129f64f35331bd': 'assets/the-studio.jpg',
    '419604d170ca77a7201a9f8001e044fa': 'assets/prima-cutout.webp',
    'a76f5f6bcf768549033b4cd72c3a6e91': 'assets/claude-certified-architect.png',
}
def remap(s):
    def r(m):
        k = m.group(1)
        if k not in ASSETS: raise SystemExit('unmapped blob ' + k)
        return ASSETS[k]
    return re.sub(r'/_blob/([0-9a-f]+)', r, s)

xdc = src.split('<x-dc>', 1)[1].split('</x-dc>', 1)[0]
helmet = re.search(r'<helmet>\s*<style>(.*?)</style>\s*</helmet>', xdc, re.S).group(1)
markup = re.sub(r'<helmet>.*?</helmet>', '', xdc, flags=re.S).strip()
m = re.search(r"<script type=\"text/x-dc\" data-dc-script data-props='(.*?)'>(.*?)</script>", src, re.S)
props_schema = json.loads(m.group(1))
props = {k: v.get('default') for k, v in props_schema.items() if not k.startswith('$')}
component = m.group(2).strip()

markup, helmet, component = remap(markup), remap(helmet), remap(component)
assert '/_blob/' not in markup + helmet + component

DESC = 'Prima Wijaya Siswanto, Head of UI/UX at S-Quantum Engine. Product design for mines, banks and insurers: four case studies as short films, plus shipped products.'
head = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Prima Wijaya Siswanto · Product design lead</title>
<meta name="description" content="{DESC}">
<meta property="og:title" content="Prima Wijaya Siswanto · Product design lead">
<meta property="og:description" content="{DESC}">
<meta property="og:image" content="/assets/og.jpg">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#fafaf9">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23111110'/%3E%3Ccircle cx='16' cy='16' r='5' fill='%233fb6b0'/%3E%3C/svg%3E">
<link rel="preload" as="image" href="assets/prima-cutout.webp">
<style>
{helmet.strip()}
</style>
</head>
<body>
<div id="app"></div>
<noscript><div style="max-width:640px;margin:64px auto;padding:0 24px;font-family:system-ui,sans-serif;line-height:1.5"><h1>Prima Wijaya Siswanto</h1><p>Head of UI/UX, S-Quantum Engine. This portfolio needs JavaScript for its films.</p><p><a href="mailto:primawijayas@gmail.com">primawijayas@gmail.com</a> · <a href="https://linkedin.com/in/primaws">LinkedIn</a></p></div></noscript>
<template id="dc">
{markup}
</template>
<script>
{runtime}
</script>
<script>
{component}
(function () {{
  var host = document.getElementById('app');
  var comp = window.dcMount(Component, document.getElementById('dc'), host, {json.dumps(props)});
  var meta = document.querySelector('meta[name="theme-color"]');
  function syncMeta() {{ if (meta) meta.content = comp.state.theme === 'dark' ? '#111110' : '#fafaf9'; }}
  syncMeta();
  var cdu = comp.componentDidUpdate;
  comp.componentDidUpdate = function (p, s) {{ if (cdu) cdu.call(comp, p, s); syncMeta(); }};
}})();
</script>
</body>
</html>
'''
out.write_text(head)
print('wrote', out, len(head))
