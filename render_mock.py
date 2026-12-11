"""見出しの見本を再生成: python render_mock.py。Playwright・Pillowを使用。"""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
from io import BytesIO
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT.parent.parent / 'lt-20261119/flyer_codex'
TEMP = Path(os.environ['TEMP']) / 'agent-jobs/poster-mock'
OUT = ROOT / 'images/mock'

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    source = SOURCE / 'l/index.html'
    original_hash = digest(source)
    if TEMP.exists():
        raise RuntimeError(f'作業コピーが残っています。内容を確認してください: {TEMP}')
    TEMP.mkdir(parents=True)
    try:
        shutil.copytree(SOURCE / 'l', TEMP / 'l')
        shutil.copytree(SOURCE / 'assets', TEMP / 'assets')
        # 元HTMLの参照先が欠けている場合だけ、完成PNGの同じ領域を復元する。
        if not (TEMP / 'assets/qr.png').exists():
            with Image.open(SOURCE / 'l/flyer.png') as finished:
                assert finished.size == (1240, 1754)
                finished.crop((1044,1544,1176,1676)).save(TEMP / 'assets/qr.png')
        html = source.read_text(encoding='utf-8')
        OUT.mkdir(parents=True, exist_ok=True)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path='C:/Program Files/Google/Chrome/Application/chrome.exe', headless=True)
            page = browser.new_page(viewport={'width':1240, 'height':1754})
            page.goto((ROOT / 'index.html').as_uri())
            specs = page.evaluate('window.FLYER_MOCKS')
            for key, spec in specs.items():
                modified = html
                if key != 'current':
                    spans = ''.join('<span' + (' class="gold"' if i in spec['gold'] else '') + '>' + line + '</span>' for i, line in enumerate(spec['lines']))
                    hook = f'<div class="hook" style="left:64px;top:780px;font-size:{spec["fontSize"]}px;line-height:1.25">{spans}</div>'
                    modified, count = re.subn(r'<div class="hook"[^>]*>.*?</div>', lambda m: hook, html, count=1)
                    assert count == 1
                (TEMP / 'l/index.html').write_text(modified, encoding='utf-8')
                page.goto((TEMP / 'l/index.html').as_uri())
                page.evaluate('document.fonts.ready')
                failures = page.evaluate('Promise.all([...document.images].map(async i=>{try{await i.decode();return null}catch(e){return i.src}}))')
                assert not any(failures), failures
                bounds = page.locator('.hook').evaluate('(h)=>[...h.children].map(s=>{const r=document.createRange();r.selectNodeContents(s);const b=r.getBoundingClientRect();return {right:b.right,bottom:b.bottom}})')
                assert all(b['right'] < 720 and b['bottom'] < 1120 for b in bounds), (key, bounds)
                im = Image.open(BytesIO(page.screenshot(animations='disabled'))).convert('RGB').resize((620,877), Image.Resampling.LANCZOS)
                im.quantize(colors=256).save(OUT / f'{key}.png', optimize=True)
                print(json.dumps({'key':key,'fontSize':spec['fontSize'],'bounds':bounds,'bytes':(OUT / f'{key}.png').stat().st_size}))
            browser.close()
        assert digest(source) == original_hash
    finally:
        assert TEMP.resolve() == (Path(os.environ['TEMP']) / 'agent-jobs/poster-mock').resolve()
        shutil.rmtree(TEMP)

if __name__ == '__main__':
    main()
