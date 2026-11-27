#!/usr/bin/env python3
"""SignupSleuth logo: an S formed by a dotted trail of footprints,
ending in a magnifying glass. Lime #A3FF12 on dark #101010.
Outputs a dark-background PNG, a transparent PNG, and an SVG."""
import math
from PIL import Image, ImageDraw

LIME = (163, 255, 18)
DARK = (16, 16, 16)
W = H = 1024

# S shape: three cubic segments, top-right -> bottom-left
SEGMENTS = [
    ((660, 160), (440, 150), (330, 300), (360, 470)),
    ((360, 470), (390, 640), (660, 600), (640, 780)),
    ((640, 780), (620, 880), (520, 910), (400, 880)),
]


def cubic(p0, p1, p2, p3, t):
    x = (1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t ** 2 * p2[0] + t ** 3 * p3[0]
    y = (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t ** 2 * p2[1] + t ** 3 * p3[1]
    return (x, y)


def cubic_deriv(p0, p1, p2, p3, t):
    x = 3 * (1 - t) ** 2 * (p1[0] - p0[0]) + 6 * (1 - t) * t * (p2[0] - p1[0]) + 3 * t ** 2 * (p3[0] - p2[0])
    y = 3 * (1 - t) ** 2 * (p1[1] - p0[1]) + 6 * (1 - t) * t * (p2[1] - p1[1]) + 3 * t ** 2 * (p3[1] - p2[1])
    return (x, y)


def norm(v):
    n = math.hypot(*v)
    return (v[0] / n, v[1] / n)


# Sample footprints along the S: 4 per segment = 12 footprints
footprints = []  # (cx, cy, angle_deg)
side = 1
for seg in SEGMENTS:
    for i in range(4):
        t = (i + 0.5) / 4
        pt = cubic(*seg, t)
        tan = norm(cubic_deriv(*seg, t))
        perp = (-tan[1], tan[0])
        off = 20 * side
        cx = pt[0] + perp[0] * off
        cy = pt[1] + perp[1] * off
        angle = math.degrees(math.atan2(tan[1], tan[0])) + 90
        footprints.append((cx, cy, angle, tan, perp))
        side *= -1

# Magnifier at the end of the trail
end_pt = cubic(*SEGMENTS[-1], 1.0)
end_tan = norm(cubic_deriv(*SEGMENTS[-1], 1.0))
mag_c = (end_pt[0] + end_tan[0] * 100, end_pt[1] + end_tan[1] * 100)
MAG_R = 52
handle_a = (mag_c[0] + end_tan[0] * MAG_R, mag_c[1] + end_tan[1] * MAG_R)
handle_b = (mag_c[0] + end_tan[0] * 128, mag_c[1] + end_tan[1] * 128)


def rotated_ellipse_points(cx, cy, rx, ry, angle_deg, steps=36):
    a = math.radians(angle_deg)
    pts = []
    for i in range(steps):
        th = 2 * math.pi * i / steps
        ex, ey = rx * math.cos(th), ry * math.sin(th)
        x = cx + ex * math.cos(a) - ey * math.sin(a)
        y = cy + ex * math.sin(a) + ey * math.cos(a)
        pts.append((x, y))
    return pts


def draw_logo(draw):
    # Footprints: sole ellipse + 3 toe dots at the front
    for (cx, cy, angle, tan, perp) in footprints:
        draw.polygon(rotated_ellipse_points(cx, cy, 14, 25, angle), fill=LIME)
        front = (cx + tan[0] * 30, cy + tan[1] * 30)
        for off in (-11, 0, 11):
            tx = front[0] + perp[0] * off
            ty = front[1] + perp[1] * off
            draw.ellipse([tx - 4.5, ty - 4.5, tx + 4.5, ty + 4.5], fill=LIME)
    # Magnifier: ring + handle
    draw.ellipse(
        [mag_c[0] - MAG_R, mag_c[1] - MAG_R, mag_c[0] + MAG_R, mag_c[1] + MAG_R],
        outline=LIME,
        width=10,
    )
    draw.line([handle_a, handle_b], fill=LIME, width=16)
    draw.ellipse(
        [handle_b[0] - 8, handle_b[1] - 8, handle_b[0] + 8, handle_b[1] + 8],
        fill=LIME,
    )


# PNG on dark background
img = Image.new("RGB", (W, H), DARK)
draw_logo(ImageDraw.Draw(img))
img.save("/home/hatch/workspace/signupsleuth/signupsleuth-logo-s-trail.png")

# Transparent PNG
img_t = Image.new("RGBA", (W, H), (0, 0, 0, 0))
draw_logo(ImageDraw.Draw(img_t))
img_t.save("/home/hatch/workspace/signupsleuth/signupsleuth-logo-s-trail-transparent.png")

# SVG (same geometry, transparent background)
parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">']
parts.append('<g fill="#A3FF12">')
for (cx, cy, angle, tan, perp) in footprints:
    parts.append(
        f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="14" ry="25" '
        f'transform="rotate({angle:.1f} {cx:.1f} {cy:.1f})"/>'
    )
    front = (cx + tan[0] * 30, cy + tan[1] * 30)
    for off in (-11, 0, 11):
        tx = front[0] + perp[0] * off
        ty = front[1] + perp[1] * off
        parts.append(f'<circle cx="{tx:.1f}" cy="{ty:.1f}" r="4.5"/>')
parts.append("</g>")
parts.append(
    f'<g fill="none" stroke="#A3FF12" stroke-width="10">'
    f'<circle cx="{mag_c[0]:.1f}" cy="{mag_c[1]:.1f}" r="{MAG_R}"/>'
    f'<line x1="{handle_a[0]:.1f}" y1="{handle_a[1]:.1f}" '
    f'x2="{handle_b[0]:.1f}" y2="{handle_b[1]:.1f}" stroke-width="16" stroke-linecap="round"/>'
    f"</g>"
)
parts.append("</svg>")
with open("/home/hatch/workspace/signupsleuth/public/logo-s-trail.svg", "w") as f:
    f.write("\n".join(parts))

print("logo done")
print("magnifier center:", tuple(round(v, 1) for v in mag_c))
print("footprints:", len(footprints))
