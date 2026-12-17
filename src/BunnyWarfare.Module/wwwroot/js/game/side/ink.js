// Small canvas primitives used by the static scenery and by the moving details.
export function box(c, color, x, y, w, h, radius = 0) {
    c.fillStyle = color;
    if (!radius) c.fillRect(x, y, w, h);
    else {
        c.beginPath();
        c.roundRect(x, y, w, h, radius);
        c.fill();
    }
}

export function ramp(c, y, h, ...colors) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
}

export function disc(c, color, x, y, r, h = r) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, r, h, 0, 0, Math.PI * 2);
    c.fill();
}

export function glow(c, color, x, y, r) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    disc(c, g, x, y, r);
}

export function line(c, color, width, ...points) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.stroke();
}

export function shape(c, color, ...points) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.fill();
}

export function sparkle(c, color, x, y, s) {
    shape(c, color, x - s, y, x - 1, y - 1, x, y - s * 1.4, x + 1, y - 1,
        x + s, y, x + 1, y + 1, x, y + s * 1.4, x - 1, y + 1);
}
