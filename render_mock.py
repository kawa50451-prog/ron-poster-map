"""見出しの見本を再生成: python render_mock.py。Playwright・Pillowを使用。
試し刷り（案B+ の各色の代表5枚、A3・300dpi の連結PDF）: python render_mock.py --print <出力.pdf>
印刷用（案B+ の15か所すべて、番号順）: python render_mock.py --print-all <出力.pdf>
"""
import sys
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
from io import BytesIO
from html import escape
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT.parent.parent / 'lt-20261119/flyer_codex'
TEMP = Path(os.environ['TEMP']) / 'agent-jobs/poster-mock'
OUT = ROOT / 'images/mock'

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

PRINT_SCALE = 3508 / 1240  # A3 300dpi の幅（3508px）に合わせる

def main(print_pdf=None, print_all=False):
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
            page = browser.new_page(viewport={'width':1240, 'height':1754}, device_scale_factor=PRINT_SCALE if print_pdf else 1)
            page.goto((ROOT / 'index.html').as_uri())
            specs = page.evaluate('window.FLYER_MOCKS')
            themes = page.evaluate('window.POSTER_THEMES')
            data = page.evaluate('window.SHARED_DATA')
            plus = next(p for p in data['plans'] if p['id'] == 'bplus-2027')
            jobs = [(key,spec,None) for key,spec in specs.items()]
            for p in data['places']:
                a = plus['assignments'][str(p['id'])]
                lines = a['headline'].split('／')
                jobs.append((f'bplus-{p["id"]:02d}',dict(lines=lines,gold=list(range(1,len(lines))),fontSize=72),a['theme']))
            pages = []
            if print_pdf:
                reps = {f'bplus-{t["representative"]:02d}' for t in themes.values()}
                jobs = [j for j in jobs if (j[0].startswith('bplus-') if print_all else j[0] in reps)]
            for key, spec, color in jobs:
                modified = html
                if key != 'current':
                    spans = ''.join('<span' + (' class="gold"' if i in spec['gold'] else '') + '>' + escape(line) + '</span>' for i, line in enumerate(spec['lines']))
                    hook = f'<div class="hook" style="left:64px;top:780px;font-size:{spec["fontSize"]}px;line-height:1.25">{spans}</div>'
                    modified, count = re.subn(r'<div class="hook"[^>]*>.*?</div>', lambda m: hook, html, count=1)
                    assert count == 1
                if color:
                    t=themes[color]
                    modified=modified.replace('#e6bd67',t['accent'])
                    css=f'''<style>.backdrop::after{{content:"";position:absolute;inset:0;background:{t['base']};mix-blend-mode:color;opacity:.85}}
                    .veil{{background:{t['dark']}c9}}</style>'''
                    modified=modified.replace('</head>',css+'</head>')
                (TEMP / 'l/index.html').write_text(modified, encoding='utf-8')
                page.goto((TEMP / 'l/index.html').as_uri())
                page.evaluate('document.fonts.ready')
                failures = page.evaluate('Promise.all([...document.images].map(async i=>{try{await i.decode();return null}catch(e){return i.src}}))')
                assert not any(failures), failures
                if color:
                    # 枠の位置・大きさ・重なり順は固定し、中身と識別子だけを交換する。
                    page.evaluate('''cardId => {
                        const slots=[...document.querySelectorAll('.card')];
                        const before=slots.map(e=>e.getAttribute('style'));
                        const center=slots.find(e=>e.dataset.card==='niigata');
                        const theme=slots.find(e=>e.dataset.card===cardId);
                        if(center!==theme){
                            [center.innerHTML,theme.innerHTML]=[theme.innerHTML,center.innerHTML];
                            [center.dataset.card,theme.dataset.card]=[theme.dataset.card,center.dataset.card];
                        }
                        if(slots.some((e,i)=>e.getAttribute('style')!==before[i]) || center.dataset.card!==cardId)
                            throw Error('カード枠の保持・中央カードの検査に失敗');
                    }''',t['cardId'])
                measure = '(h)=>[...h.children].map(s=>{const r=document.createRange();r.selectNodeContents(s);const b=r.getBoundingClientRect();return {right:b.right,bottom:b.bottom}})'
                size = spec['fontSize']
                bounds = page.locator('.hook').evaluate(measure)
                card_top = page.locator('.card').evaluate_all('(es)=>Math.min(...es.map(e=>e.getBoundingClientRect().top))')
                if color:
                    # 改行と位置は固定。全行を同じサイズで1pxずつ下げ、54pxを下限にする。
                    while any(b['right'] >= 720 or b['bottom'] >= card_top for b in bounds) and size > 54:
                        size -= 1
                        page.locator('.hook').evaluate('(h,n)=>h.style.fontSize=n+"px"',size)
                        bounds = page.locator('.hook').evaluate(measure)
                assert all(b['right'] < 720 and b['bottom'] < card_top for b in bounds), (key, bounds)
                if color:
                    assert not page.locator('.series,.series-footer').count()
                    assert '全5色、校内のどこかに。' not in page.locator('body').inner_text()
                    assert page.locator('.card').evaluate_all('(es)=>es.every(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=1240&&b.top>=1104&&b.bottom<1552})')
                if print_pdf:
                    pages.append(Image.open(BytesIO(page.screenshot(animations='disabled'))).convert('RGB'))
                    print(json.dumps({'key':key,'fontSize':size,'size':pages[-1].size}))
                    continue
                im = Image.open(BytesIO(page.screenshot(animations='disabled'))).convert('RGB').resize((620,877), Image.Resampling.LANCZOS)
                im.quantize(colors=256).save(OUT / f'{key}.png', optimize=True)
                print(json.dumps({'key':key,'fontSize':size,'bounds':bounds,'bytes':(OUT / f'{key}.png').stat().st_size}))
            if print_pdf:
                pages[0].save(print_pdf, save_all=True, append_images=pages[1:], resolution=300)
                browser.close()
                return
            for color,t in themes.items():
                shutil.copyfile(OUT / f'bplus-{t["representative"]:02d}.png',OUT / f'color-{color}.png')
                for heading in ['B1','B2','B3']:
                    (OUT / f'{color}-{heading}.png').unlink(missing_ok=True)
            browser.close()
        assert digest(source) == original_hash
    finally:
        assert TEMP.resolve() == (Path(os.environ['TEMP']) / 'agent-jobs/poster-mock').resolve()
        shutil.rmtree(TEMP)

if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] in ('--print', '--print-all'):
        main(sys.argv[2], sys.argv[1] == '--print-all')
    else:
        main()
