#!/usr/bin/env python3
"""Builds the launch film's compositions from real Island UI.

ui/*.html are the Island's own DOM, captured from island/island.js running on
the sample library (see README in this folder). This script places those
pieces into scenes and writes compositions/*.html and index.html.
Run: python3 -I build.py
"""
import json, re
from pathlib import Path

HERE = Path(__file__).parent
UI = HERE / 'ui'
OUT = HERE / 'compositions'
OUT.mkdir(exist_ok=True)

VOID = {'img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'col', 'wbr', 'area', 'base', 'embed', 'track'}


def children(html):
    """Top-level elements of an HTML fragment, as strings."""
    out, depth, start, i = [], 0, None, 0
    tag_re = re.compile(r'<(/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(/?)>')
    for m in tag_re.finditer(html):
        closing, name, selfclose = m.group(1), m.group(2).lower(), m.group(4)
        if closing:
            depth -= 1
            if depth == 0 and start is not None:
                out.append(html[start:m.end()]); start = None
        elif name in VOID or selfclose:
            if depth == 0:
                out.append(html[m.start():m.end()])
        else:
            if depth == 0:
                start = m.start()
            depth += 1
    return out


def inner(el):
    a = el.index('>') + 1
    b = el.rindex('</')
    return el[a:b]


def snap(name):
    s = (UI / f'{name}.html').read_text()
    stage_open = s[:s.index('>') + 1]
    style = re.search(r'style="([^"]*)"', stage_open)
    kids = children(inner(s))
    by = {}
    for k in kids:
        cls = re.search(r'class="([^"]*)"', k[:k.index('>')])
        by[cls.group(1).split()[0] if cls else '?'] = k
    island = by['island']
    layers = {}
    for k in children(inner(island)):
        c = re.search(r'class="layer ([^"]*)"', k).group(1).split()[0]
        layers[c] = k
    frames = by['frames']
    frames = re.sub(r'^<div class="frames"[^>]*>', '<div class="frames">', frames)
    return {'stage_style': style.group(1) if style else '', 'stage_class': re.search(r'class="([^"]*)"', stage_open).group(1),
            'frames': frames, 'layers': layers, 'toast': by.get('toast', ''), 'chrome': by['chrome']}


def retag_layer(html, new_id, extra_style='opacity:0'):
    """Give a captured layer an id and start it hidden; GSAP takes it from there."""
    html = re.sub(r'^<(button|div|form)', lambda m: f'<div id="{new_id}"', html, count=1)
    html = re.sub(r'</(button|form)>$', '</div>', html)
    return html.replace(f'<div id="{new_id}"', f'<div id="{new_id}" style="{extra_style}"', 1)


META = {m['name']: m['cam'] for m in json.loads((UI / 'meta.json').read_text())}
REST, F0, F1, FP, FA = (snap(n) for n in ['rest', 'focus0', 'focus1', 'preview', 'applied'])

CURSOR = '<svg width="44" height="62" viewBox="0 0 22 31"><path d="M1.5 1.5v24.6l6-6 4.2 9.6 4.4-1.9-4.1-9.4h8.6z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>'
SKIN = '''
  .lum *, .lum *::after { transition: none !important; animation: none !important; }
  .lum { --sans: "Inter", -apple-system, sans-serif; --round: "Inter", -apple-system, sans-serif; }
  .lum .num { font-feature-settings: "tnum" 1; }
'''


def scene(cid, dur, css, body, js):
    return f'''<template>
  <style>
    #root {{ position: absolute; inset: 0; overflow: hidden; font-family: "Inter", sans-serif; color: #1d1d1f; background: #f5f5f7; }}
{SKIN}
{css}
  </style>
  <div id="root" data-composition-id="{cid}" data-width="1920" data-height="1080">
{body}
  </div>
  <script>
    (function () {{
      const root = document.querySelector('[data-composition-id="{cid}"]');
      const $ = (s) => root.querySelector(s);
      const $$ = (s) => [...root.querySelectorAll(s)];
      const tl = gsap.timeline({{ paused: true }});
      // Words: blur in, one after another, no slide.
      const words = (sel, at, gap = 0.07) => $$(sel + ' .w').forEach((w, i) => tl.fromTo(w, {{ opacity: 0, filter: 'blur(8px)' }}, {{ opacity: 1, filter: 'blur(0px)', duration: 0.15, ease: 'power2.out' }}, at + i * gap));
{js}
      window.__timelines["{cid}"] = tl;
    }})();
  </script>
</template>
'''


def split_words(text, cls=''):
    return ' '.join(f'<span class="w {cls}">{w}</span>' for w in text.split(' '))


# ---------------------------------------------------------------- S1 hook
all28 = (UI / 'all28.html').read_text()
all28 = re.sub(r'^<div class="frames"[^>]*>', '<div class="frames" id="hk-frames">', all28)
A = [18, 19, 21, 23, 24, 26, 27]
for n, i in enumerate(A):
    all28 = all28.replace(f'<div class="em old" data-i="{i}">', f'<div class="em" data-i="{i}">')
    all28 = all28.replace(f'<div class="em" data-i="{i}">', f'<div class="em rep" id="rep{n}" data-i="{i}"><span class="tagx" id="tagx{n}">×{n + 1}</span>', 1)
s1 = scene('hook', 7.0, '''
    #hk-canvas { position: absolute; inset: 0; background: #e6e6ea; }
    #hk-cam { position: absolute; left: 0; top: 0; width: 6000px; height: 1080px; transform-origin: 0 0; }
    #hk-cam .frames { top: 430px; }
    #hk-cam .em { opacity: 1 !important; }
    #hk-cam .em .cap { display: none; }
    .tagx { position: absolute; left: 50%; top: -52px; margin-left: -24px; width: 48px; height: 26px; border-radius: 13px; background: #ff9f0a; color: #fff;
      font: 700 15px/26px "Inter", sans-serif; text-align: center; opacity: 0; }
    #hk-ring { position: absolute; inset: 0; pointer-events: none; }
    #hk-t1, #hk-t2 { position: absolute; left: 120px; top: 92px; font-weight: 700; letter-spacing: -0.03em; }
    #hk-t1 { font-size: 64px; color: #1d1d1f; }
    #hk-t1 small { display: block; font-size: 30px; font-weight: 500; color: #6e6e73; letter-spacing: -0.01em; margin-top: 8px; }
    #hk-t2 { font-size: 150px; line-height: 1; }
    #hk-t2 .amber { color: #ff9f0a; }
    #hk-t2 small { font-size: 54px; color: #1d1d1f; letter-spacing: -0.02em; margin-left: 18px; }
''', f'''
    <div id="hk-canvas"></div>
    <div class="lum" id="hk-lum" style="position:absolute;inset:0" data-layout-ignore><div id="hk-cam">{all28}</div></div>
    <div id="hk-t1" class="clip" data-start="0.9" data-duration="3.3"><span class="w">8 layouts</span> <span class="w">in</span> <span class="w">your</span> <span class="w">library</span><small>Northfield Coffee · 28 sends</small></div>
    <div id="hk-t2" class="clip" data-start="4.3" data-duration="2.7"><span class="w amber">7</span><small><span class="w">of</span> <span class="w">the</span> <span class="w">last</span> <span class="w">10</span> <span class="w">look</span> <span class="w">the</span> <span class="w">same</span></small></div>
''', f'''
      const cam = $('#hk-cam');
      const S = 1.12, x0 = -(24 + 18 * 154) * S + (1920 - (9 * 154 + 132) * S) / 2;
      tl.fromTo(cam, {{ x: x0 + 1500, y: 0, scale: S, filter: 'blur(14px)' }}, {{ x: x0, filter: 'blur(0px)', duration: 1.6, ease: 'expo.out' }}, 0);
      words('#hk-t1', 0.9, 0.06);
      tl.fromTo('#hk-t1 small', {{ opacity: 0 }}, {{ opacity: 1, duration: 0.3 }}, 1.3);
      tl.to('#hk-t1', {{ opacity: 0, filter: 'blur(6px)', duration: 0.2, ease: 'power3.in' }}, 3.9);
      // The seven repeats ring up on "seven of your last ten".
      tl.to($$('#hk-cam .em:not(.rep)'), {{ opacity: 0.32, duration: 0.4 }}, 2.9);
      {';'.join(f"tl.fromTo('#rep{n}', {{ boxShadow: '0 0 0 0px rgba(255,159,10,0)' }}, {{ boxShadow: '0 0 0 4px #ff9f0a, 0 0 0 14px rgba(255,159,10,.18)', duration: 0.25, ease: 'power3.out' }}, {3.05 + n * 0.22:.2f}); tl.fromTo('#tagx{n}', {{ opacity: 0, scale: 0.6 }}, {{ opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)' }}, {3.05 + n * 0.22:.2f})" for n in range(7))};
      tl.fromTo('#hk-t2 .w', {{ opacity: 0, filter: 'blur(10px)' }}, {{ opacity: 1, filter: 'blur(0px)', duration: 0.15, stagger: 0.07 }}, 4.35);
      tl.to(cam, {{ x: x0 - 60, duration: 2.6, ease: 'none' }}, 4.4);
      tl.to(['#hk-lum', '#hk-t2'], {{ opacity: 0, filter: 'blur(14px)', duration: 0.3, ease: 'power3.in' }}, 6.65);
''')
(OUT / 'hook.html').write_text(s1)

# ---------------------------------------------------------------- S2 tension
em18 = children(inner(re.sub(r'^<div class="frames"[^>]*>', '<div>', (UI / 'all28.html').read_text())))[18]
em18 = re.sub(r'<span class="cap".*?</span>(</span>)?', '', em18, count=1)
em18 = em18.replace('class="em old"', 'class="em"')
DATES = ['Oct 6', 'Oct 13', 'Oct 27', 'Nov 10', 'Nov 17', 'Nov 24', 'Nov 27']
SUBJ = ['New: Orchard Espresso', 'Back in stock', 'Staff picks for November', 'Gift guide', 'Early access', 'Black Friday is open', 'Last day']
ROT = [-4, 3, -2, 5, -3, 2, -1]
cards = ''.join(f'<div class="card" id="card{i}" style="--r:{ROT[i]}deg"><span class="date">{DATES[i]}</span>{em18}</div>' for i in range(7))
rows = ''.join(f'<div class="row" id="row{i}"><span class="thumb">{em18}</span><span class="from">Northfield Coffee</span><span class="subj">{SUBJ[6 - i]}</span><span class="when">{DATES[6 - i]}</span></div>' for i in range(7))
s2 = scene('tension', 7.8, '''
    .t { position: absolute; left: 0; right: 0; text-align: center; font-weight: 700; letter-spacing: -0.035em; }
    #tn-a { top: 430px; font-size: 118px; }
    #tn-b { top: 96px; font-size: 76px; }
    #tn-c { top: 96px; font-size: 76px; }
    #tn-pile { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 960px 640px; }
    .card { position: absolute; left: 960px; top: 300px; margin-left: -150px; width: 300px; opacity: 0; }
    .card .em { width: 300px; flex: none; padding: 18px; gap: 16px; box-shadow: 0 30px 60px -20px rgba(0,0,0,.35), 0 0 0 1px rgba(0,0,0,.05); border-radius: 8px; }
    .card .em .hd { width: 70px; height: 12px; }
    .card .date { position: absolute; top: -46px; left: 50%; transform: translateX(-50%); font: 600 22px/34px "Inter"; padding: 0 14px; border-radius: 17px; background: #1d1d1f; color: #fff; white-space: nowrap; }
    #tn-inbox { position: absolute; left: 820px; top: 230px; width: 980px; background: #fff; border-radius: 20px; box-shadow: 0 30px 70px -20px rgba(0,0,0,.25); padding: 10px 0; opacity: 0; }
    .row { display: flex; align-items: center; gap: 22px; height: 96px; padding: 0 28px; border-bottom: 1px solid rgba(0,0,0,.06); font-size: 27px; }
    .row:last-child { border: 0; }
    .row .thumb { width: 52px; height: 78px; overflow: hidden; border-radius: 6px; flex: none; background: #e6e6ea; display: grid; place-items: start center; }
    .row .thumb .em { transform: scale(.36); transform-origin: top center; flex: none; width: 132px; }
    .row .from { font-weight: 700; width: 260px; flex: none; }
    .row .subj { flex: 1; color: #1d1d1f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .row .when { color: #86868b; font-size: 23px; }
    .row.same .thumb { box-shadow: 0 0 0 3px #ff9f0a; }
''', f'''
    <div class="t clip" id="tn-a" data-start="0.15" data-duration="2.05">{split_words('Nobody picks it on purpose.')}</div>
    <div class="t clip" id="tn-b" data-start="2.25" data-duration="2.55">{split_words('Deadline.')} {split_words('Deadline.')} {split_words('Deadline.')}</div>
    <div class="t clip" id="tn-c" data-start="4.85" data-duration="2.95">{split_words('Same email. New subject line.')}</div>
    <div class="lum" id="tn-lum" style="position:absolute;inset:0" data-layout-ignore><div id="tn-pile">{cards}</div>
    <div id="tn-inbox">{rows}</div></div>
''', '''
      words('#tn-a', 0.15, 0.07);
      tl.to('#tn-a', { opacity: 0, filter: 'blur(8px)', duration: 0.2, ease: 'power3.in' }, 1.95);
      words('#tn-b', 2.25, 0.62);
      $$('.card').forEach((c, i) => {
        const at = 2.3 + i * 0.32;
        tl.fromTo(c, { opacity: 1, x: 1300, y: -80, rotation: 18 }, { x: (i - 3) * 6, y: i * -4, rotation: parseFloat(getComputedStyle(c).getPropertyValue('--r')), duration: 0.45, ease: 'expo.out' }, at);
      });
      tl.to('#tn-b', { opacity: 0, filter: 'blur(8px)', duration: 0.2, ease: 'power3.in' }, 4.6);
      tl.to('#tn-pile', { x: -560, scale: 0.78, duration: 0.7, ease: 'power2.inOut' }, 4.7);
      words('#tn-c', 4.85, 0.08);
      tl.fromTo('#tn-inbox', { opacity: 0, x: 120 }, { opacity: 1, x: 0, duration: 0.6, ease: 'expo.out' }, 4.95);
      tl.fromTo('.row', { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.25, stagger: 0.07 }, 5.05);
      $$('.row').forEach((r, i) => tl.call(() => r.classList.add('same'), null, 5.9 + i * 0.09));
      $$('.row').forEach((r, i) => tl.call(() => r.classList.remove('same'), null, 5.85));
      tl.fromTo('.row .thumb', { boxShadow: '0 0 0 0px #ff9f0a' }, { boxShadow: '0 0 0 3px #ff9f0a', duration: 0.2, stagger: 0.09 }, 5.9);
      tl.to(['#tn-pile', '#tn-inbox', '#tn-c'], { opacity: 0, filter: 'blur(14px)', duration: 0.3, ease: 'power3.in' }, 7.45);
''')
s2 = s2.replace("      $$('.row').forEach((r, i) => tl.call(() => r.classList.add('same'), null, 5.9 + i * 0.09));\n      $$('.row').forEach((r, i) => tl.call(() => r.classList.remove('same'), null, 5.85));\n", '')
(OUT / 'tension.html').write_text(s2)

# ---------------------------------------------------------------- S3 name card
s3 = scene('name', 4.0, '''
    #nm-lock { position: absolute; inset: 0; }
    #nm-icon { position: absolute; left: 830px; top: 410px; width: 260px; height: 260px; }
    #nm-word, #nm-sub { left: 0; }
    #nm-word { position: absolute; left: 0; top: 470px; font-size: 118px; font-weight: 700; letter-spacing: -0.04em; white-space: nowrap; line-height: 1.1; }
    #nm-sub { position: absolute; left: 0; top: 612px; font-size: 40px; color: #6e6e73; font-weight: 500; letter-spacing: -0.01em; }
''', '''
    <div id="nm-lock">
      <img id="nm-icon" src="assets/icon.png" alt="">
      <div id="nm-word">Layout Usage Meter</div>
      <div id="nm-sub" class="clip" data-start="2.35" data-duration="1.65"><span class="w">Open</span> <span class="w">source.</span> <span class="w">For</span> <span class="w">email</span> <span class="w">layouts.</span></div>
    </div>
''', '''
      tl.fromTo('#nm-icon', { scale: 0.4, opacity: 0, rotation: -40 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.7, ease: 'back.out(1.6)' }, 0.35);
      // Centre the lockup: icon (shrunk to 224) + 44 gap + wordmark.
      const ww = $('#nm-word').offsetWidth, left = Math.round((1920 - (224 + 44 + ww)) / 2);
      tl.set('#nm-word', { x: left + 268 }, 0); tl.set('#nm-sub', { x: left + 272 }, 0);
      tl.to('#nm-icon', { x: left - 830 - 18, scale: 0.86, duration: 0.6, ease: 'power3.inOut' }, 1.05);
      tl.fromTo('#nm-word', { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.7, ease: 'power3.out' }, 1.3);
      words('#nm-sub', 2.35, 0.08);
      tl.to('#nm-lock', { scale: 1.25, opacity: 0, filter: 'blur(16px)', duration: 0.35, ease: 'power3.in', transformOrigin: '960px 540px' }, 3.62);
''')
(OUT / 'name.html').write_text(s3)

# ---------------------------------------------------------------- demo: desktop + Island, one continuous take
WX, WY, WS = 307, 64, 1.45            # the Figma window on the desktop
def world(sx, sy): return (WX + sx * WS, WY + sy * WS)

frames_layers = ''
for key, sn in [('RF', REST), ('F0', F0), ('F1', F1), ('FP', FP), ('FA', FA)]:
    frames_layers += f'<div class="stage {sn["stage_class"].replace("stage", "").strip()} fl" id="fl-{key}" data-mode="sections" style="{sn["stage_style"]};opacity:0"><div id="fr-{key}" class="frw">{sn["frames"]}</div></div>'
island_layers = (retag_layer(REST['layers']['L-rest'], 'L-rest', 'opacity:1') + retag_layer(REST['layers']['L-peek'], 'L-peek') + retag_layer(REST['layers']['L-open'], 'L-open')
                 + retag_layer(F0['layers']['L-focus'], 'L-F0') + retag_layer(F1['layers']['L-focus'], 'L-F1') + retag_layer(FP['layers']['L-focus'], 'L-FP') + retag_layer(FA['layers']['L-focus'], 'L-FA'))
# Give each captured layer the layer class back (it lost it when retagged), for the product's own styles.
for k, c in [('L-rest', 'L-rest'), ('L-peek', 'L-peek'), ('L-open', 'L-open'), ('L-F0', 'L-focus'), ('L-F1', 'L-focus'), ('L-FP', 'L-focus'), ('L-FA', 'L-focus')]:
    island_layers = island_layers.replace(f'<div id="{k}" style="', f'<div id="{k}" class="layer {c}" style="', 1)
toast = re.sub(r'class="toast[^"]*"', 'class="toast on" id="dm-toast-in"', FA['toast'])

desk_css = '''
    #dm-wall { position: absolute; inset: 0; background: linear-gradient(160deg,#c9d6e8 0%,#e8e2d6 55%,#d9c8bd 100%); }
    #dm-bar { position: absolute; left: 0; top: 0; width: 1920px; height: 40px; display: flex; align-items: center; gap: 26px; padding: 0 26px;
      font: 500 18px/40px "Inter", sans-serif; color: #1d1d1f; background: rgba(255,255,255,.55); }
    #dm-bar b { font-weight: 700; } #dm-bar .sp { flex: 1; }
    #dm-bar .ring { width: 20px; height: 20px; border-radius: 50%; border: 4px solid #1d1d1f; border-right-color: rgba(29,29,31,.3); border-bottom-color: rgba(29,29,31,.3); transform: rotate(30deg); }
'''
APPLE = '<svg width="17" height="20" viewBox="0 0 17 20"><path fill="#1d1d1f" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9C3.6 4.8 2 5.8 1.1 7.4c-1.8 3.1-.5 7.8 1.3 10.3.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.3ZM11.6 3c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4Z"/></svg>'
MENUBAR = f'<div id="dm-bar">{APPLE}<b>Figma</b><span>File</span><span>Edit</span><span>View</span><span>Object</span><span>Text</span><span class="sp"></span><i class="ring"></i><span>Mon 30 Nov 10:42</span></div>'

# Camera states: (x, y, scale) of #dm-cam. Screen = world * s + (x, y).
def frame_on(wx, wy, s, sx=960, sy=540): return (round(sx - wx * s, 1), round(sy - wy * s, 1), s)
pill = world(450, 52 + 19)
CAM = {
    'full': (0, 0, 1),
    'pill': frame_on(*pill, 2.3, 960, 330),
    'peek': frame_on(*world(450, 52 + 309 / 2), 1.85),
    'openTop': (round(960 - world(450, 0)[0] * 1.6, 1), round(70 - world(0, 52)[1] * 1.6, 1), 1.6),
    'openLow': (round(960 - world(450, 0)[0] * 1.6, 1), round(1040 - world(0, 632)[1] * 1.6, 1), 1.6),
    'focus': (round(960 - 960 * 1.32, 1), round(-world(0, 44)[1] * 1.32 + 40, 1), 1.32),
    'opts': frame_on(*world(450, 220), 1.9, 960, 470),
}
def screen(cam, sx, sy):
    x, y, s = CAM[cam]
    wx, wy = world(sx, sy)
    return (round(wx * s + x), round(wy * s + y))

C = {
    'pill': screen('pill', 450 + 60, 52 + 26),
    'peekSide': screen('peek', 450 + 150, 52 + 300),
    'seeAll': screen('peek', 450, 312 + 16),
    'hero': screen('openTop', 450, 252 + 29),
    'heroAfter': screen('openTop', 450 + 120, 252 + 40),
    'next': screen('focus', 622, 84),
    'opt': screen('opts', 264 + 60, 174 + 44),
    'apply': screen('opts', 454 + 91, 275 + 16),
    'rest': screen('focus', 700, 520),
}
cams = json.dumps(CAM)
cur = json.dumps(C)
cams_cam = META  # captured camera offsets of the canvas in each state

demo = scene('demo', 25.8, desk_css + f'''
    #dm-world {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }}
    #dm-cam {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; }}
    #dm-win {{ position: absolute; left: {WX}px; top: {WY}px; width: 900px; height: 700px; transform: scale({WS}); transform-origin: 0 0; }}
    #dm-win .stage.main {{ box-shadow: 0 40px 90px -30px rgba(0,0,0,.45), 0 0 0 .5px rgba(0,0,0,.12); border-radius: 12px; }}
    #dm-win .fl {{ position: absolute; inset: 0; background: transparent; box-shadow: none; border-radius: 0; height: auto; }}
    #dm-win .frw {{ position: absolute; inset: 0; }}
    #dm-win .frw .frames {{ transform: none; }}
    #dm-isl .layer {{ opacity: 0; pointer-events: none; }}
    #dm-isl .L-rest, #dm-isl .L-open {{ inset: 0; }}
    #dm-toastw {{ position: absolute; left: 24px; top: 520px; width: 560px; z-index: 7; opacity: 0; }}
    #dm-toastw .toast {{ position: static; }}
    #dm-cursor {{ position: absolute; left: 0; top: 0; width: 44px; height: 62px; z-index: 50; opacity: 0; transform-origin: 6px 6px; filter: drop-shadow(0 4px 8px rgba(0,0,0,.35)); }}
    .hlrow {{ position: absolute; border-radius: 12px; background: rgba(0,113,227,.14); opacity: 0; pointer-events: none; z-index: 1; }}
''', f'''
    <div id="dm-world">
      <div id="dm-cam">
        <div id="dm-wall"></div>
        <div class="lum" id="dm-win" data-layout-allow-overflow data-layout-allow-overlap>
          <div class="stage main" style="--fc: var(--hero)">
            {REST["chrome"]}
            {frames_layers}
            <div class="island" id="dm-isl" style="--w:178px;--h:38px;--r:19px;opacity:0">{island_layers}</div>
            <div id="dm-toastw">{toast}</div>
          </div>
        </div>
        {MENUBAR}
      </div>
    </div>
    <div id="dm-cursor">{CURSOR}</div>
''', f'''
      const CAM = {cams}, C = {cur};
      const cam = $('#dm-cam'), isl = $('#dm-isl'), cursor = $('#dm-cursor');
      const camTo = (k, at, d = 0.7, ease = 'power2.inOut') => tl.to(cam, {{ x: CAM[k][0], y: CAM[k][1], scale: CAM[k][2], duration: d, ease }}, at);
      const morph = (w, h, r, at) => tl.to(isl, {{ '--w': w + 'px', '--h': h + 'px', '--r': r + 'px', duration: 0.5, ease: 'cubic-bezier(.32,.72,0,1)' === '' ? 'none' : 'expo.out' }}, at);
      const swap = (out, inn, at) => {{ tl.to(out, {{ opacity: 0, duration: 0.15 }}, at); tl.to(inn, {{ opacity: 1, duration: 0.3 }}, at + 0.14); }};
      const go = (k, at, d = 0.75) => tl.to(cursor, {{ x: C[k][0], y: C[k][1], duration: d, ease: 'power3.inOut' }}, at);
      const click = (at) => {{ tl.to(cursor, {{ scale: 0.82, duration: 0.08 }}, at); tl.to(cursor, {{ scale: 1, duration: 0.14 }}, at + 0.08); }};
      const frames = (key, cx) => tl.set('#fr-' + key, {{ x: cx }}, 0);
      // Each captured canvas starts at its own camera offset; we move them together.
      const camX = {json.dumps(cams_cam)};
      ['RF','F0','F1','FP','FA'].forEach((k) => frames(k, camX[{{RF:'rest',F0:'focus0',F1:'focus1',FP:'preview',FA:'applied'}}[k]]));
      tl.set('#fl-RF', {{ opacity: 1 }}, 0);
      const panCanvas = (to, at, d = 0.8) => tl.to('.frw', {{ x: to, duration: d, ease: 'power2.inOut' }}, at);

      // 0.0 The desktop rises in; the menu bar settles; the pill drops in under it.
      tl.set(cam, {{ x: 0, y: 0, scale: 1 }}, 0);
      tl.fromTo('#dm-world', {{ y: 1080, filter: 'blur(18px)' }}, {{ y: 0, filter: 'blur(0px)', duration: 0.6, ease: 'expo.out' }}, 0.0);
      tl.fromTo('#dm-bar', {{ y: -40 }}, {{ y: 0, duration: 0.4, ease: 'expo.out' }}, 0.35);
      tl.set('.frw', {{ x: camX.rest }}, 0);
      tl.fromTo(isl, {{ opacity: 0, '--w': '120px' }}, {{ opacity: 1, '--w': '178px', duration: 0.5, ease: 'back.out(1.8)' }}, 0.65);

      // 2.4 (21.2) Punch in on the pill: "it lives under your menu bar".
      camTo('pill', 2.4, 0.8);
      tl.set(cursor, {{ x: 1500, y: 1180, opacity: 1 }}, 3.1);
      go('pill', 3.2, 0.9);
      // 4.6 (23.4) Hover: Rest morphs to Peek.
      morph(384, 309, 28, 4.6);
      swap('#L-rest', '#L-peek', 4.6);
      camTo('peek', 4.55, 0.6);
      go('peekSide', 4.7, 0.6);
      // 6.9 (25.7) "a few credits for every ten sends": the over-used rows light up.
      tl.fromTo('#L-peek .prow:nth-of-type(1)', {{ backgroundColor: 'rgba(255,159,10,0)' }}, {{ backgroundColor: 'rgba(255,159,10,.16)', duration: 0.3 }}, 6.9);
      tl.fromTo('#L-peek .chip.w', {{ scale: 0.7 }}, {{ scale: 1, duration: 0.35, ease: 'back.out(2.5)', stagger: 0.12 }}, 7.0);
      tl.to('#L-peek .prow:nth-of-type(1)', {{ backgroundColor: 'rgba(255,159,10,0)', duration: 0.4 }}, 9.6);
      // 10.2 (29.0) Click "See all": Peek becomes Open.
      go('seeAll', 9.8, 0.6);
      click(10.45);
      morph(404, 580, 30, 10.55);
      swap('#L-peek', '#L-open', 10.55);
      camTo('openTop', 10.5, 0.6);
      go('heroAfter', 10.7, 0.5);
      // 11.6 (30.4) Overused: Hero 6/3 in amber.
      tl.fromTo('#L-open .mrow:first-of-type', {{ backgroundColor: 'rgba(255,159,10,0)' }}, {{ backgroundColor: 'rgba(255,159,10,.16)', duration: 0.3 }}, 11.6);
      tl.to('#L-open .mrow:first-of-type', {{ backgroundColor: 'rgba(255,159,10,0)', duration: 0.3 }}, 12.9);
      // 13.1 (31.9) Still fresh: scroll the meters; the camera follows down the card.
      tl.to(cursor, {{ opacity: 0, duration: 0.2 }}, 12.9);
      tl.to('#L-open .list', {{ scrollTop: 300, duration: 1.4, ease: 'power2.inOut' }}, 13.1);
      camTo('openLow', 13.1, 1.4);
      // 14.5 (33.3) When each credit comes back.
      tl.fromTo('#L-open .mrow small', {{ color: '#6e6e73' }}, {{ color: '#0071e3', duration: 0.3, stagger: 0.04 }}, 14.5);
      tl.to('#L-open .mrow small', {{ color: '#6e6e73', duration: 0.3 }}, 16.0);
      // 16.2 (35.0) Back to the top; tap Hero.
      tl.to('#L-open .list', {{ scrollTop: 0, duration: 0.6, ease: 'power2.inOut' }}, 16.1);
      camTo('openTop', 16.1, 0.6);
      tl.set(cursor, {{ x: C.heroAfter[0], y: C.heroAfter[1] + 120 }}, 16.3);
      tl.to(cursor, {{ opacity: 1, duration: 0.15 }}, 16.3);
      go('hero', 16.35, 0.55);
      click(17.05);
      // 17.1 (35.9) Focus: the Island folds to the focus bar, the canvas dims, six uses ring up.
      morph(404, 270, 30, 17.15);
      swap('#L-open', '#L-F0', 17.15);
      tl.to('#fl-RF', {{ opacity: 0, duration: 0.4 }}, 17.2);
      tl.to('#fl-F0', {{ opacity: 1, duration: 0.4 }}, 17.2);
      panCanvas(camX.focus0, 17.2, 0.9);
      camTo('focus', 17.2, 0.9);
      tl.to(cursor, {{ opacity: 0, duration: 0.15 }}, 17.3);
      // 20.4 (39.2) Step: the › button moves to the next use.
      tl.set(cursor, {{ x: C.next[0] + 160, y: C.next[1] + 260 }}, 19.9);
      tl.to(cursor, {{ opacity: 1, duration: 0.15 }}, 19.9);
      go('next', 19.95, 0.55);
      click(20.55);
      swap('#L-F0', '#L-F1', 20.6);
      tl.to('#fl-F0', {{ opacity: 0, duration: 0.35 }}, 20.6);
      tl.to('#fl-F1', {{ opacity: 1, duration: 0.35 }}, 20.6);
      panCanvas(camX.focus1, 20.6, 0.8);
      // 21.6 (40.4) Preview a fresher pick: punch in on the picks, tap Image.
      camTo('opts', 21.5, 0.6);
      tl.set(cursor, {{ x: C.opt[0] + 80, y: C.opt[1] + 220 }}, 21.5);
      go('opt', 21.6, 0.55);
      click(22.2);
      swap('#L-F1', '#L-FP', 22.25);
      tl.to('#fl-F1', {{ opacity: 0, duration: 0.3 }}, 22.25);
      tl.to('#fl-FP', {{ opacity: 1, duration: 0.3 }}, 22.25);
      // 23.1 (41.9) Apply swap.
      go('apply', 22.8, 0.5);
      click(23.4);
      swap('#L-FP', '#L-FA', 23.45);
      camTo('focus', 23.4, 0.7);
      tl.to(cursor, {{ opacity: 0, duration: 0.2 }}, 23.6);
      tl.to('#fl-FP', {{ opacity: 0, duration: 0.35 }}, 23.45);
      tl.to('#fl-FA', {{ opacity: 1, duration: 0.35 }}, 23.45);
      panCanvas(camX.applied, 23.45, 0.8);
      tl.fromTo('#dm-toastw', {{ opacity: 0, y: 24 }}, {{ opacity: 1, y: 0, duration: 0.5, ease: 'expo.out' }}, 23.7);
      // 25.4 Out.
      tl.to('#dm-world', {{ opacity: 0, filter: 'blur(16px)', scale: 1.04, duration: 0.3, ease: 'power3.in', transformOrigin: '960px 540px' }}, 25.45);
''')
demo = demo.replace("ease: 'cubic-bezier(.32,.72,0,1)' === '' ? 'none' : 'expo.out'", "ease: 'expo.out'")
(OUT / 'demo.html').write_text(demo)

# ---------------------------------------------------------------- S7 Mac + browser + open source
code = (HERE.parent / 'island' / 'island.js').read_text().split('\n')
start = next(i for i, l in enumerate(code) if l.startswith('export function mountIsland'))
lines = code[start - 2:start + 46]
def esc(s): return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
def hl(l):
    l = esc(l)
    l = re.sub(r'(//.*)$', r'<i class="c">\1</i>', l)
    l = re.sub(r"('[^']*')", r'<i class="s">\1</i>', l)
    l = re.sub(r'\b(const|let|function|export|import|from|return|if|else|new|async|await)\b', r'<i class="k">\1</i>', l)
    return l
code_html = ''.join(f'<span class="ln"><u>{start - 1 + i}</u>{hl(l) or " "}</span>' for i, l in enumerate(lines))
mini = retag_layer(REST['layers']['L-rest'], 'sv-pill-in', 'opacity:1').replace('<div id="sv-pill-in" style="', '<div id="sv-pill-in" class="layer L-rest" style="position:absolute;inset:0;', 1)
s7 = scene('anywhere', 7.4, desk_css + '''
    #sv-desk { position: absolute; inset: 0; }
    #sv-isl { position: absolute; left: 50%; top: 56px; margin-left: -129px; width: 258px; height: 55px; border-radius: 28px; overflow: hidden; z-index: 3;
      background: rgba(255,255,255,.62); box-shadow: 0 28px 70px -14px rgba(0,0,0,.3), inset 0 0 0 .5px rgba(255,255,255,.8); }
    #sv-isl .L-rest { font-size: 18.8px; gap: 13px; }
    #sv-isl .L-rest svg { width: 32px; height: 32px; }
    #sv-mac { position: absolute; left: 50%; top: 128px; transform: translateX(-50%); font: 600 30px "Inter"; color: #1d1d1f; white-space: nowrap; }
    #sv-browser { position: absolute; left: 260px; top: 250px; width: 1400px; height: 875px; border-radius: 14px; overflow: hidden; background: #fff;
      box-shadow: 0 40px 100px -30px rgba(0,0,0,.45), 0 0 0 .5px rgba(0,0,0,.12); }
    #sv-browser .bb { height: 44px; background: #f2f2f4; display: flex; align-items: center; gap: 8px; padding: 0 16px; border-bottom: 1px solid #e2e2e6; }
    #sv-browser .bb i { width: 13px; height: 13px; border-radius: 50%; }
    #sv-browser .bb i:nth-child(1){background:#ff5f57}#sv-browser .bb i:nth-child(2){background:#febc2e}#sv-browser .bb i:nth-child(3){background:#28c840}
    #sv-browser .bb span { margin: 0 auto; width: 560px; height: 28px; border-radius: 8px; background: #fff; font: 500 15px/28px "Inter"; color: #6e6e73; text-align: center; }
    #sv-browser img { display: block; width: 1400px; }
    #sv-flood { position: absolute; inset: 0; background: #f5f5f7; }
    #sv-t { position: absolute; left: 0; right: 0; top: 440px; text-align: center; font-size: 130px; font-weight: 700; letter-spacing: -0.04em; }
    #sv-code { position: absolute; left: 160px; top: 170px; width: 1600px; height: 760px; border-radius: 18px; background: #fff; overflow: hidden;
      box-shadow: 0 30px 80px -30px rgba(0,0,0,.3), 0 0 0 .5px rgba(0,0,0,.1); }
    #sv-code .hd { height: 70px; display: flex; align-items: center; gap: 16px; padding: 0 30px; border-bottom: 1px solid #ececee; font: 600 24px "Inter"; }
    #sv-code .hd .mit { margin-left: auto; font: 700 18px/34px "Inter"; padding: 0 14px; border-radius: 17px; background: #30b158; color: #fff; }
    #sv-code .hd .repo { font: 500 21px "JetBrains Mono", monospace; color: #6e6e73; }
    #sv-code pre { margin: 0; padding: 24px 30px; font: 400 24px/38px "JetBrains Mono", monospace; color: #1d1d1f; }
    #sv-code .ln { display: block; white-space: pre; }
    #sv-code u { text-decoration: none; display: inline-block; width: 64px; color: #b0b0b6; }
    #sv-code .k { font-style: normal; color: #ad1a72; } #sv-code .s { font-style: normal; color: #0f7b6c; } #sv-code .c { font-style: normal; color: #8e8e93; }
    #sv-body { position: absolute; left: 0; right: 0; top: 70px; bottom: 0; overflow: hidden; }
''', f'''
    <div id="sv-desk">
      <div id="dm-wall"></div>
      {MENUBAR}
      <div class="lum" id="sv-isl">{mini}</div>
      <div id="sv-mac" class="clip" data-start="0.6" data-duration="1.4"><span class="w">On</span> <span class="w">your</span> <span class="w">Mac</span></div>
      <div id="sv-browser"><div class="bb"><i></i><i></i><i></i><span>dieginmachin.github.io/layout-usage-meter</span></div><img src="assets/shots/landing.png" alt=""></div>
    </div>
    <div id="sv-flood"></div>
    <div id="sv-t" class="clip" data-start="3.1" data-duration="1.6"><span class="w">Nothing</span> <span class="w">is</span> <span class="w">uploaded</span></div>
    <div id="sv-code"><div class="hd">island.js <span class="repo">dieginmachin/layout-usage-meter</span><span class="mit">MIT</span></div><div id="sv-body"><div id="sv-scroll"><pre>{code_html}</pre></div></div></div>
''', '''
      tl.fromTo('#sv-desk', { opacity: 0, filter: 'blur(14px)', scale: 1.04 }, { opacity: 1, filter: 'blur(0px)', scale: 1, duration: 0.5, ease: 'expo.out', transformOrigin: '960px 540px' }, 0);
      tl.fromTo('#sv-isl', { opacity: 0, y: -30 }, { opacity: 1, y: 0, duration: 0.5, ease: 'back.out(1.8)' }, 0.25);
      words('#sv-mac', 0.6, 0.08);
      tl.fromTo('#sv-browser', { y: 900 }, { y: 0, duration: 0.7, ease: 'expo.out' }, 1.35);
      tl.set('#sv-flood', { clipPath: 'circle(0px at 960px 540px)' }, 0);
      tl.to('#sv-flood', { clipPath: 'circle(1200px at 960px 540px)', duration: 0.5, ease: 'power2.inOut' }, 2.65);
      words('#sv-t', 3.1, 0.12);
      tl.to('#sv-t', { opacity: 0, filter: 'blur(8px)', duration: 0.2, ease: 'power3.in' }, 4.45);
      tl.fromTo('#sv-code', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out' }, 4.4);
      tl.fromTo('#sv-scroll', { y: 0 }, { y: -900, duration: 2.6, ease: 'power1.inOut' }, 4.7);
      tl.to('#sv-code', { opacity: 0, scale: 0.96, filter: 'blur(10px)', duration: 0.3, ease: 'power3.in', transformOrigin: '960px 540px' }, 7.05);
''')
(OUT / 'anywhere.html').write_text(s7)

# ---------------------------------------------------------------- S8 end card
R_, CIRC = 92, 2 * 3.14159265 * 92
r2 = R_ * 0.62
_arc = []
for a0, b0, col in [(0, 0.33, '#0a84ff'), (0.38, 0.55, '#5e5ce6'), (0.6, 0.69, '#ff9f0a')]:
    L = 2 * 3.14159265 * r2 * (b0 - a0)
    _arc.append(f'<circle class="arc" data-len="{L:.1f}" cx="120" cy="120" r="{r2:.1f}" fill="none" stroke="{col}" stroke-width="22" stroke-linecap="round" stroke-dasharray="{L:.1f} 2000" stroke-dashoffset="{L:.1f}" transform="rotate({a0 * 360:.1f} 120 120)"/>')
ARCS = ''.join(_arc)
s8 = scene('endcard', 8.0, f'''
    #ec-mark {{ position: absolute; left: 320px; top: 380px; width: 240px; height: 240px; }}
    #ec-sq {{ position: absolute; inset: 0; border-radius: 56px; background: linear-gradient(180deg,#fcfcfd,#e1e3ea); box-shadow: 0 20px 40px -14px rgba(0,0,0,.3), inset 0 0 0 1px rgba(0,0,0,.06); }}
    #ec-mark svg {{ position: absolute; inset: 0; transform: rotate(-90deg); }}
    #ec-word {{ position: absolute; left: 612px; top: 404px; font-size: 104px; font-weight: 700; letter-spacing: -0.04em; white-space: nowrap; line-height: 1.1; }}
    #ec-gh {{ position: absolute; left: 616px; top: 540px; display: flex; align-items: center; gap: 16px; font: 600 34px "Inter"; }}
    #ec-gh .pill {{ display: inline-flex; align-items: center; gap: 12px; height: 60px; padding: 0 24px; border-radius: 30px; background: #1d1d1f; color: #fff; }}
    #ec-gh .url {{ font: 500 30px "JetBrains Mono", monospace; color: #6e6e73; }}
    #ec-line {{ position: absolute; left: 0; right: 0; top: 820px; text-align: center; font-size: 56px; font-weight: 700; letter-spacing: -0.025em; }}
    #ec-line .amber {{ color: #ff9f0a; }}
''', f'''
    <div id="ec-mark"><div id="ec-sq"></div>
      <svg width="240" height="240" viewBox="0 0 240 240">
        <circle cx="120" cy="120" r="{r2:.1f}" fill="none" stroke="rgba(0,0,0,.08)" stroke-width="22"/>
{ARCS}
      </svg>
    </div>
    <div id="ec-word">Layout Usage Meter</div>
    <div id="ec-gh" class="clip" data-start="2.0" data-duration="6.0"><span class="pill"><svg width="30" height="30" viewBox="0 0 16 16"><path fill="#fff" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>Free on GitHub</span><span class="url">dieginmachin/layout-usage-meter</span></div>
    <div id="ec-line" class="clip" data-start="3.4" data-duration="4.6">{split_words('Stop sending the same email')} <span class="w amber">twice.</span></div>
''', f'''
      tl.fromTo('#ec-sq', {{ scale: 0.5, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(1.6)' }}, 0.1);
      // Three arcs, drawn in turn: the credits ring.
      $$('.arc').forEach((c, i) => tl.fromTo(c, {{ attr: {{ 'stroke-dashoffset': c.dataset.len }} }}, {{ attr: {{ 'stroke-dashoffset': 0 }}, duration: 0.45, ease: 'power2.out' }}, 0.45 + i * 0.22));
      tl.fromTo('#ec-word', {{ clipPath: 'inset(0 100% 0 0)', x: -30 }}, {{ clipPath: 'inset(0 0% 0 0)', x: 0, duration: 0.7, ease: 'power3.out' }}, 0.75);
      tl.fromTo('#ec-gh', {{ opacity: 0, filter: 'blur(8px)' }}, {{ opacity: 1, filter: 'blur(0px)', duration: 0.25 }}, 2.0);
      words('#ec-line', 3.4, 0.09);
''')
(OUT / 'endcard.html').write_text(s8)

# ---------------------------------------------------------------- root
SC = [('hook', 0, 7.0), ('tension', 7.0, 7.8), ('name', 14.8, 4.0), ('demo', 18.8, 25.8), ('anywhere', 44.6, 7.4), ('endcard', 52.0, 8.0)]
VO = [('01', 0.6), ('02', 7.2), ('03', 15.2), ('04', 21.2), ('05', 29.4), ('06', 35.8), ('07', 45.0), ('08', 52.6)]
SFX = [
    *[(f'pop{n}', 'pop.mp3' if n % 2 == 0 else 'click-soft.mp3', 3.06 + n * 0.22, 0.32) for n in range(7)],
    ('wh1', 'whoosh-short.mp3', 6.55, 0.4),
    *[(f'deal{i}', 'click-soft.mp3' if i % 2 else 'click.mp3', 9.32 + i * 0.32, 0.22) for i in range(7)],
    ('wh2', 'whoosh.mp3', 14.5, 0.35),
    ('icon', 'pop.mp3', 15.2, 0.4),
    ('wh3', 'whoosh-cinematic.mp3', 18.55, 0.32),
    ('pill', 'pop.mp3', 19.45, 0.35),
    ('c1', 'click.mp3', 29.25, 0.5),
    ('c2', 'click.mp3', 35.85, 0.5),
    ('c3', 'click.mp3', 39.35, 0.5),
    ('c4', 'click-soft.mp3', 41.0, 0.5),
    ('c5', 'click.mp3', 42.2, 0.5),
    ('toast', 'pop.mp3', 42.5, 0.3),
    ('wh4', 'whoosh-short.mp3', 44.4, 0.4),
    ('flood', 'whoosh.mp3', 47.2, 0.25),
    ('wh5', 'whoosh-short.mp3', 51.8, 0.35),
    ('impact', 'impact-bass-1.mp3', 52.1, 0.45),
]
hosts = '\n'.join(f'      <div id="{c}" data-composition-id="{c}" data-composition-src="compositions/{c}.html" data-start="{s}" data-duration="{d}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>' for c, s, d in SC)
import subprocess
def dur(f): return float(subprocess.check_output(['ffprobe', '-v', '0', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(HERE / f)]).decode().strip())
voice = '\n'.join(f'      <audio id="vo{i}" class="clip" src="assets/voice/{i}.wav" data-start="{s}" data-duration="{dur(f"assets/voice/{i}.wav"):.2f}" data-track-index="2" data-volume="1"></audio>' for i, s in VO)
sfx = '\n'.join(f'      <audio id="sfx-{i}" class="clip" src="assets/sfx/{f}" data-start="{s:.2f}" data-duration="{min(dur("assets/sfx/" + f), 2.5):.2f}" data-track-index="{4 + (n % 3)}" data-volume="{v}"></audio>' for n, (i, f, s, v) in enumerate(SFX))
index = f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <link rel="stylesheet" href="assets/island.css" />
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #f5f5f7; }}
      #root {{ width: 100%; height: 100%; position: relative; font-family: "Inter", sans-serif; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="60" data-width="1920" data-height="1080">
{hosts}
{voice}
      <audio id="music" class="clip" src="assets/bgm/piano.mp3" data-start="0" data-duration="60" data-track-index="3" data-volume="0.13" data-fade-in="0.6" data-fade-out="2.5"></audio>
{sfx}
    </div>
    <script>
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
'''
(HERE / 'index.html').write_text(index)
print('wrote', ', '.join(c for c, _, _ in SC))
