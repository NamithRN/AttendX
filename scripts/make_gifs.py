"""Generate animated GIFs for ATTENDX README: install terminal + face scan."""
from PIL import Image, ImageDraw, ImageFont
import math, os

OUT = os.path.join(os.path.dirname(__file__), "..", "docs", "assets")
os.makedirs(OUT, exist_ok=True)

MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
MONO_B = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
SANS_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

def font(path, size):
    return ImageFont.truetype(path, size)

# ---------------------------------------------------------------- install GIF
W, H = 920, 520
BG = (11, 15, 26)
PANEL = (17, 24, 42)
EDGE = (45, 55, 85)
CYAN = (34, 211, 238)
GREEN = (52, 211, 153)
WHITE = (226, 232, 240)
DIM = (148, 163, 184)
VIOLET = (167, 139, 250)
PINK = (244, 114, 182)
AMBER = (251, 191, 36)

# (text, color, kind) kind: cmd = typed, out = appears instantly, bar = progress
LINES = [
    ("PS C:\\attendx> ", CYAN, "prompt"),
    (".\\setup_windows.ps1", WHITE, "cmd"),
    ("[1/5] Creating Python virtual environment ......... OK", GREEN, "out"),
    ("[2/5] Installing Python packages (FastAPI, OpenCV)", DIM, "out"),
    ("      [##########----------] 50%", CYAN, "bar"),
    ("      [####################] 100%  OK", GREEN, "out"),
    ("[3/5] Downloading AI models  YuNet + SFace (39 MB)  OK", GREEN, "out"),
    ("[4/5] Initializing SQLite database ................. OK", GREEN, "out"),
    ("[5/5] Building React frontend ...................... OK", GREEN, "out"),
    ("", WHITE, "out"),
    ("ATTENDX setup complete!  You are ready.", AMBER, "out"),
    ("", WHITE, "out"),
    ("PS C:\\attendx> ", CYAN, "prompt"),
    (".\\start_attendx.ps1", WHITE, "cmd"),
    ("Opening http://127.0.0.1:8000  ...  Welcome to ATTENDX", VIOLET, "out"),
]

f_mono = font(MONO, 17)
f_mono_b = font(MONO_B, 17)
f_title = font(SANS_B, 15)
f_small = font(SANS, 13)

def draw_window(frame_idx, typed_chars, bar_progress, cursor_on):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img, "RGBA")
    # glow
    d.rounded_rectangle([8, 8, W-8, H-8], radius=18, fill=PANEL, outline=EDGE, width=2)
    # title bar
    d.rounded_rectangle([8, 8, W-8, 52], radius=18, fill=(13, 20, 38))
    d.rectangle([8, 34, W-8, 52], fill=(13, 20, 38))
    for i, c in enumerate([(248,113,113), (251,191,36), (52,211,153)]):
        d.ellipse([28+i*28, 22, 44+i*28, 38], fill=c)
    d.text((130, 24), "PowerShell  —  ATTENDX Setup", font=f_title, fill=DIM)
    d.text((W-190, 24), "attendx  •  offline-ready", font=f_small, fill=(100,116,139))

    # render lines up to typed_chars
    y = 74
    x0 = 28
    remaining = typed_chars
    bar = bar_progress
    for text, color, kind in LINES:
        if remaining <= 0:
            break
        if kind == "prompt":
            d.text((x0, y), text, font=f_mono_b, fill=color)
            # measure prompt width
            pw = d.textlength(text, font=f_mono_b)
            seg = text  # placeholder
            # next line is cmd on same line — handled by merging below
            # We draw cmd continuation on same y
            # Find cmd line
            # (simpler: prompt+cmd combined in loop order)
            remaining -= len(text)
            # draw following cmd text partially
            # peek next
            y_next = y
            # consume cmd chars
            # locate next line
            # We'll handle by looking ahead in outer loop: instead draw here
            # Find index
            # (do it via closure variable trick: use LINES index)
            # -- handled in alternate rendering below
            y += 28
            continue
        y += 28
    # --- Simpler robust rendering: build display lines list ---
    img2 = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img2, "RGBA")
    d.rounded_rectangle([8, 8, W-8, H-8], radius=18, fill=PANEL, outline=EDGE, width=2)
    d.rounded_rectangle([8, 8, W-8, 52], radius=18, fill=(13, 20, 38))
    d.rectangle([8, 34, W-8, 52], fill=(13, 20, 38))
    for i, c in enumerate([(248,113,113), (251,191,36), (52,211,153)]):
        d.ellipse([28+i*28, 22, 44+i*28, 38], fill=c)
    d.text((130, 24), "PowerShell  —  ATTENDX Setup", font=f_title, fill=DIM)
    d.text((W-190, 24), "attendx  •  offline-ready", font=f_small, fill=(100,116,139))

    # Build visual rows: merge prompt+cmd
    rows = []
    i = 0
    while i < len(LINES):
        t, c, k = LINES[i]
        if k == "prompt" and i+1 < len(LINES) and LINES[i+1][2] == "cmd":
            rows.append((t, c, LINES[i+1][0], LINES[i+1][1], "cmdline"))
            i += 2
        else:
            rows.append((t, c, None, None, k))
            i += 1

    y = 72
    budget = typed_chars
    for (t, c, t2, c2, k) in rows:
        if budget <= 0:
            break
        if k == "cmdline":
            d.text((x0, y), t, font=f_mono_b, fill=c)
            pw = d.textlength(t, font=f_mono_b)
            take = min(len(t2), max(0, budget - len(t)))
            d.text((x0+pw, y), t2[:take], font=f_mono, fill=c2)
            budget -= len(t) + take
            if budget > 0 and cursor_on:
                cw = d.textlength(t2[:take], font=f_mono)
                d.rectangle([x0+pw+cw+2, y+2, x0+pw+cw+11, y+20], fill=CYAN)
            y += 28
        elif k == "bar":
            # draw progress bar based on bar_progress (0..1) or full if budget passed
            prog = bar if bar is not None else 1.0
            label = f"      [{ '#' * int(prog*20)}{'-' * (20-int(prog*20))}] {int(prog*100)}%"
            d.text((x0, y), label, font=f_mono, fill=c)
            budget -= len(t)
            y += 28
        else:
            if t:
                d.text((x0, y), t, font=f_mono, fill=c)
            budget -= max(len(t), 1)
            y += 28
    # cursor at end if typing cmd
    if cursor_on and y < H-30:
        pass
    return img2

# Build frames: type cmd1, then reveal outs one by one, bar animates, type cmd2, hold
frames = []
# Phase A: type first command (prompt 15 + cmd 18)
for n in range(0, 34, 2):
    frames.append(draw_window(0, n, None, True))
# Phase B: reveal lines 3.. etc. Each "out" costs ~ len chars of budget; step budget
# total budget to reveal all: sum lens
total = sum(len(t) for t, _, _ in LINES)
# animate bar separately: when budget in bar region, interpolate
# Find bar start budget
bar_start = 0
acc = 0
for t, c, k in LINES:
    if k == "bar":
        bar_start = acc
        break
    acc += max(len(t), 1)
bar_len = len(LINES[4][0])

budget = 33
while budget < total:
    budget += 3
    prog = None
    if bar_start <= budget <= bar_start + bar_len:
        prog = (budget - bar_start) / bar_len
    frames.append(draw_window(0, budget, prog, False))
# Phase C: hold final frame (cursor blink x2)
for i in range(6):
    frames.append(draw_window(0, total, 1.0, i % 2 == 0))

# Add a fade-out/in loop tail: hold then quick clear handled by loop restart (GIF loops)
print(f"install frames: {len(frames)}")
# Convert to palette for size
pal_frames = [f.convert("P", palette=Image.ADAPTIVE, colors=128) for f in frames]
pal_frames[0].save(os.path.join(OUT, "install-animation.gif"), save_all=True,
                   append_images=pal_frames[1:], duration=110, loop=0, optimize=True)
print("saved install-animation.gif", os.path.getsize(os.path.join(OUT, "install-animation.gif"))//1024, "KB")

# ---------------------------------------------------------------- face scan GIF
W2, H2 = 760, 500
f_bold = font(SANS_B, 26)
f_med = font(SANS, 16)
f_mono2 = font(MONO_B, 15)

def draw_scan(t):
    # t in 0..1 loop
    img = Image.new("RGB", (W2, H2), (8, 12, 24))
    d = ImageDraw.Draw(img, "RGBA")
    # grid
    for gx in range(0, W2, 40):
        d.line([(gx, 0), (gx, H2)], fill=(20, 30, 55), width=1)
    for gy in range(0, H2, 40):
        d.line([(0, gy), (W2, gy)], fill=(20, 30, 55), width=1)
    # glow orbs
    for (ox, oy, r, col) in [(120, 90, 90, (34,211,238,40)), (640, 400, 110, (167,139,250,40))]:
        d.ellipse([ox-r, oy-r, ox+r, oy+r], fill=col)
    cx, cy = W2//2, 240
    # face oval
    d.ellipse([cx-95, cy-120, cx+95, cy+120], outline=(226,232,240), width=3)
    # eyes
    d.ellipse([cx-52, cy-30, cx-28, cy-6], fill=(226,232,240))
    d.ellipse([cx+28, cy-30, cx+52, cy-6], fill=(226,232,240))
    # nose + mouth
    d.line([(cx, cy-5), (cx-8, cy+28), (cx+8, cy+28)], fill=(226,232,240), width=3)
    d.arc([cx-32, cy+38, cx+32, cy+72], start=15, end=165, fill=(226,232,240), width=3)
    # hair arc
    d.arc([cx-95, cy-120, cx+95, cy+10], start=180, end=360, fill=(167,139,250), width=5)
    # bounding box corners (cyan)
    bx0, by0, bx1, by1 = cx-125, cy-150, cx+125, cy+150
    L = 26
    for (x, y, dx, dy) in [(bx0,by0,1,1),(bx1,by0,-1,1),(bx0,by1,1,-1),(bx1,by1,-1,-1)]:
        d.line([(x, y), (x+dx*L, y)], fill=CYAN, width=4)
        d.line([(x, y), (x, y+dy*L)], fill=CYAN, width=4)
    # scan line: sweeps down then up
    phase = t
    sy = by0 + int((by1-by0) * (phase if phase < 0.5 else 1-(phase-0.5)*2))
    d.line([(bx0, sy), (bx1, sy)], fill=(34,211,238), width=3)
    d.rectangle([bx0, sy-8, bx1, sy+8], fill=(34,211,238,45))
    # landmark dots
    for (lx, ly) in [(cx-40,cy-18),(cx+40,cy-18),(cx,cy+22),(cx-22,cy+52),(cx+22,cy+52)]:
        d.ellipse([lx-4, ly-4, lx+4, ly+4], fill=PINK)
    # label appears in second half
    if phase > 0.45:
        # pill
        d.rounded_rectangle([cx-150, by1+18, cx+150, by1+62], radius=12, fill=(6,40,32), outline=GREEN, width=2)
        d.text((cx-138, by1+28), "Aarav Sharma", font=font(SANS_B, 20), fill=WHITE)
        d.text((cx+52, by1+31), "98.2% PRESENT", font=f_mono2, fill=GREEN)
    else:
        d.rounded_rectangle([cx-110, by1+18, cx+110, by1+62], radius=12, fill=(30,27,75), outline=VIOLET, width=2)
        d.text((cx-92, by1+30), "Scanning face ...", font=f_med, fill=VIOLET)
    # top label
    d.text((24, 20), "ATTENDX  •  Live AI Attendance", font=f_mono2, fill=DIM)
    d.ellipse([W2-36, 22, W2-20, 38], fill=(248,113,113))
    return img

scan_frames = [draw_scan(i/36) for i in range(36)]
pal2 = [f.convert("P", palette=Image.ADAPTIVE, colors=128) for f in scan_frames]
pal2[0].save(os.path.join(OUT, "face-scan.gif"), save_all=True, append_images=pal2[1:],
             duration=90, loop=0, optimize=True)
print("saved face-scan.gif", os.path.getsize(os.path.join(OUT, "face-scan.gif"))//1024, "KB")
print("done")
