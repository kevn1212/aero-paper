"""把 src/ 與 vendor/ 合併成單一檔案 index.html。用法：python3 tools/build.py"""
import pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
esc = lambda s: re.sub(r'</(script)', r'<\\/\1', re.sub(r'\n//# sourceMappingURL.*', '', s), flags=re.I).replace('<!--', '<\\!--')
js = ''.join('<script>\n' + esc((R / p).read_text(encoding='utf-8')) + '\n</script>\n' for p in
    ['vendor/three.min.js', 'vendor/peerjs.min.js', 'src/net.js', 'src/aero.js', 'src/nations.js', 'src/app.js'])
out = (R / 'src/page.html').read_text(encoding='utf-8').replace('<!--SCRIPTS-->\n', js)
(R / 'index.html').write_text(out, encoding='utf-8'); print(len(out))
