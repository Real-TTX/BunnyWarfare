// Korsarenduell. Solid parts of both ships are painted only once, then cut
// along with the mask. Rigging and sails are outside the collision layer.
import { box, ramp, disc, glow, line, shape, sparkle } from './ink.js';

const red = ['#ff8360', '#db353b', '#a4203d'];
const blue = ['#55cfff', '#1974cf', '#254799'];
const ink = '#382436';
const gold = '#ffc148';
const paths = new Map();

// Keep curves out of the per-frame parser. Only fixed silhouettes use this.
function art(c, d, fill, width = 0, stroke = ink) {
    if (!paths.has(d)) paths.set(d, new Path2D(d));
    const path = paths.get(d);
    if (fill) {
        c.fillStyle = fill;
        c.fill(path);
    }
    if (width) {
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.stroke(path);
    }
}

function palm(c, x, y, size) {
    c.save();
    c.translate(x, y);
    c.scale(size, Math.abs(size));
    art(c, 'M-6 2Q-8 -45 15 -85Q1 -42 6 2Z', '#79687b');
    c.translate(15, -81);
    for (let i = 0; i < 7; i++) {
        c.save();
        if (i % 2) c.scale(-1, 1);
        c.rotate(.31 - i * .24);
        art(c, 'M-3 3Q36 -34 54 15L41 6L41 12L27 5L28 10Q11 2 -3 3Z', i < 3 ? '#328582' : '#58af89');
        c.restore();
    }
    c.restore();
}

function beacon(c) {
    c.save();
    c.translate(692, 424);
    // Warm white masonry, with the right edge sunlit.
    shape(c, '#fdf2d1', -32, 0, -18, -137, 18, -137, 32, 0);
    for (const y of [-112, -62]) {
        const d = 32 + y / 10;
        shape(c, '#e96659', -d, y, d, y, d + 2.4, y + 24, -d - 2.4, y + 24);
        box(c, '#765266', -4, y + 29, 8, 14, 4);
    }
    shape(c, '#75659745', -32, 0, -18, -137, -3, -137, -8, 0);
    box(c, '#86627a', -27, -142, 54, 7, 3);
    box(c, '#986377', -17, -169, 34, 28);
    box(c, '#ffe69a', -13, -168, 26, 26);
    for (let i = -24; i <= 24; i += 8) box(c, '#926981', i, -151, 2, 9);
    box(c, '#926981', -26, -152, 52, 2);
    line(c, '#926981', 3, 0, -173, 0, -198);
    shape(c, '#d14c50', -24, -168, -18, -179, 0, -190, 18, -179, 24, -168);
    shape(c, '#ff9970', 0, -190, 18, -179, 24, -168, 7, -168);
    disc(c, '#c4514f', 0, -197, 4);
    c.restore();
}

export function sky(c, rand) {
    glow(c, '#ffdc89b5', 836, 268, 410);
    glow(c, '#fff5a9e3', 836, 268, 166);
    disc(c, '#ffffdb', 836, 268, 68);

    for (let i = 0; i < 16; i++) {
        const x = rand() * 1440, y = 93 + rand() * 259;
        const s = .35 + rand() * .82;
        c.save();
        c.translate(x, y);
        c.scale(s, s * .75);
        c.globalAlpha = .44 + rand() * .53;
        art(c, 'M-163 0Q-142 -5 -111 -9Q-100 -25 -74 -20Q-63 -49 -29 -41C-9 -89 61 -78 62 -29Q94 -38 105 -9Q144 -6 166 0Q75 6 -163 0Z',
            ramp(c, -73, 82, '#fffffb', '#fff3da', '#ffd6bd'));
        disc(c, '#fff0d0', -44, 13, 69, 2.7);
        c.restore();
    }

    // Hazy cliffs and a sheltered cove.
    for (let j = 0; j < 2; j++) {
        const color = j ? '#a999b5' : '#d1b3c0';
        for (let x = -46; x < 1520; x += 35 + rand() * 93) {
            const y = 322 + rand() * 65 + 40 * j;
            shape(c, color, x - 169, 445, x - 87, y + 42, x - 50, y + 24, x - 17, y,
                x + 17, y - 6, x + 47, y + 32, x + 94, y + 48, x + 142, 445);
        }
    }
    box(c, ramp(c, 318, 135, '#ffd0b000', '#ffe1a991'), 0, 318, 1440, 133);
    box(c, ramp(c, 434, 266, '#ffdcaa', '#7edbcf', '#4eb8d2', '#227eb2'), 0, 434, 1440, 266);
    for (let i = 0; i < 204; i++) {
        const x = rand() * 1440, y = 435 + rand() * 242;
        disc(c, i % 3 ? '#fffae96d' : '#4961992d', x, y, rand() * 55 + 3, 1 + .6 * rand());
    }
    for (let i = 0; i < 54; i++) {
        const y = 435 + rand() * 221;
        disc(c, '#fff8cbb1', 836 + (rand() - .5) * (y - 322), y, rand() * 36 + 4, 1.6);
    }

    beacon(c);
    for (const [x, y, s] of [[692, 454, .72], [103, 449, .97], [1355, 463, 1.17]]) {
        c.save();
        c.translate(x, y);
        c.scale(s,s);
        disc(c, '#fff1cb', 0, 2, 139, 5);
        shape(c, '#807394', -129, 2, -88, -24, -60, -26, -45, -49, 42, -46, 88, -23, 120, 0);
        shape(c, '#b48f91', -49, -42, -26, -39, -36, 0, -65, 0);
        shape(c, '#b48f91', 14, -43, 61, -33, 75, 0, 20, 0);
        for (let j = -4; j <= 4; j++) {
            const py = -49 + j * j * 2.8;
            disc(c, '#55898c', j * 23, py, 23, 13 + rand() * 5);
            disc(c, '#89bb76', j * 23 + 4, py - 7, 19, 9);
        }
        palm(c, -53, -32, -.66);
        palm(c, 69, -24, .45);
        c.restore();
    }
}

function emblem(c) {
    // The pair of long ears is recognisable even on the small map card.
    c.lineCap = 'round';
    for (const dir of [-1, 1]) {
        line(c, ink, 10, -48, 36 * dir, 48, -36 * dir);
        for (const s of [-1, 1]) {
            disc(c, ink, s * 45, -dir * s * 40, 6);
            disc(c, ink, s * 51, -dir * s * 33, 6);
        }
    }
    art(c, 'M-25 -9C-52 -68 -22 -74 -7 -17L7 -17C22 -74 52 -68 25 -9Q47 15 22 26L21 36L12 36L12 28L7 28L7 36L-7 36L-7 28L-12 28L-12 36L-21 36L-22 26Q-47 15 -25 -9Z',
        ink, 4, '#fff0bd');
    for (const s of [-1,1]) disc(c, '#ffebbe', s * 14, 6, 8, 9);
    shape(c, '#ffebbe', -4, 18, 4, 18, 0, 23);
}

function sail(c, palette, time) {
    c.save();
    // The cloth pulls against its fixed yard, slackening in the centre.
    c.transform(1, 0, .022 * Math.sin(time * 1.7), 1 + .014 * Math.sin(time * 2.6), 0, 0);
    const sheet = 'M-94 0Q-130 69 -121 161Q-10 132 123 161Q91 81 94 0Z';
    art(c, sheet, ramp(c, 0, 161, '#eed0a6', '#fff8d8', '#fff0ca', '#e4b59b'), 4, '#754144');
    art(c, 'M-85 0Q-116 72 -111 158L-99 156Q-103 91 -75 0Z M85 0Q79 84 112 158L99 155Q73 83 75 0Z', palette[1]);
    art(c, 'M-120 147Q-14 120 117 148L120 155Q-20 127 -120 155Z', palette[1]);
    art(c, 'M-48 0Q-76 98 -66 150 M47 0Q39 68 64 150 M-16 0Q-35 88 -26 146 M14 0Q0 77 17 146', null, 2, '#c180614a');
    c.translate(-15,83);
    c.scale(.97,.97);
    emblem(c);
    c.restore();
    line(c, '#693842', 12, -112, 0, 112, 0);
    line(c, '#ce8051', 4, -112, -3, 112, -3);
    for (const i of [-104,-70,-36,0,36,70,104]) box(c, '#facc7a', i - 2, -7, 5, 14, 2);
}

function rig(c, land, flip, palette, t) {
    const fixed = (x,y) => land.solid(flip ? 1439 - x : x,y);
    if (!fixed(348,443)) return;
    c.save();
    if (flip) {
        c.translate(1440,0);
        c.scale(-1,1);
    }
    c.lineJoin = 'round';
    const rope = '#5c3942b9';
    if (fixed(189,362)) {
        line(c, rope, 3, 189,362, 189,226, 348,113);
        line(c, rope, 2, 189,361, 230,313, 348,139);
        art(c, 'M184 241L184 326Q139 299 71 313Z', ramp(c, 242, 82, '#ffefc1', '#fff7d9', '#ecb599'), 3, '#854d47');
        art(c, 'M173 248L163 254L163 318L173 322Z',palette[1]);
        box(c, '#824641', 184, 209, 10, 155, 3);
        disc(c, '#ffbf52',189,211,7);
    }
    if (fixed(627,410)) {
        line(c, rope, 3, 348,105, 630,413);
        art(c, 'M466 253Q520 291 590 376L476 340Q500 314 466 253Z',
            ramp(c, 260, 118, '#e1ab86', '#fff6db', '#f9dfb9'), 3, '#87514b');
        shape(c, palette[1], 486,329, 569,354, 579,366, 482,337);
    }
    for (const [x,y] of [[231,442],[440,401]]) {
        if (!fixed(x - 17,y) || !fixed(x + 17,y)) continue;
        for (const v of [-17,17]) line(c, rope, 2, 348,150, x + v,y);
        for (let i = 0; i < 7; i++) {
            const z = 1 - .043 * (i + 1);
            const px = 348 + (x - 348) * z, py = 150 + (y - 150) * z;
            line(c, rope, 2, px - 17 * z, py, px + 17 * z, py);
        }
    }
    box(c, '#693741', 339, 83, 18, 361);
    box(c, '#bc6d4a', 343, 83, 9, 361);
    for (const y of [81,131,367,421,431]) box(c, '#ffbf55', 337, y, 22, 6, 2);
    disc(c, gold, 348,79,8);
    shape(c, '#7a4141', 312,127, 384,127, 370,148, 324,148);
    box(c, gold, 309,124,78,6,3);
    box(c, '#e5984e', 321,144,54,4);
    for (const s of [-1,1]) line(c, rope, 3, 348,100, 348 + s * 106, 175);
    // Cloth pennant streaming from the masthead.
    const tip = 8 * Math.sin(3.1 * t);
    c.beginPath();
    c.moveTo(348,89);
    c.bezierCurveTo(319,74,291,102,246,79 + tip);
    c.lineTo(266,101 + tip * .8);
    c.lineTo(244,114 + tip);
    c.bezierCurveTo(283,136,316,110,348,122);
    c.fillStyle = palette[1];
    c.strokeStyle = '#86484d';
    c.lineWidth = 3;
    c.fill();
    c.stroke();
    shape(c, gold, 309,94, 321,105, 309,116, 296,105);
    c.translate(348, 171);
    sail(c, palette, t);
    c.restore();
}

export function motion(c, t, land) {
    glow(c, '#ffdc6be6', 692,268, 38 + 16 * Math.cos(t * 2.2));
    sparkle(c, '#ffffec', 692,268, 10 + 3 * Math.cos(t * 2.2));
    for (let i = 0; i < 6; i++) {
        const x = 1480 - (684 + i * 31 + t * 38) % 1520;
        const y = 172 + 12 * Math.sin(t + i) + 32 * Math.cos(i * 6.9);
        const flap = 6 * Math.sin(t * 4.1 + i * .72) - 2;
        line(c, '#6d5777', 3, x - 13, y + flap, x - 6, y - 4, x, y, x + 7, y - 4, x + 13, y + flap);
    }
    rig(c, land, false, red, t);
    rig(c, land, true, blue, t + 1.7);
}

function brass(c, x, y, w) {
    box(c, '#522339', x, y, w, 10);
    box(c, '#cb6727', x, y, w, 8);
    box(c, gold, x, y, w, 6);
    box(c, '#ffefab', x, y, w, 2);
}

function boards(c, w, h, rand) {
    box(c, '#461f32', 0, 0, w, h);
    const timber = ['#9a4930', '#b95a31', '#803638', '#9c4333'];
    for (let y = 0; y < h; y += 14) {
        for (let x = -rand() * 110; x < w; x += 116) {
            box(c, timber[Math.floor(rand() * 4)], x, y, 114, 12);
            box(c, '#ffbe626e', x, y, 114, 2);
            for (let i = 0; i < 7; i++) disc(c, '#59243466', x + 17 + rand() * 78, y + rand() * 11, 16, .64);
            for (const p of [x + 6, x + 108]) disc(c, ink, p, y + 6, 1.7);
        }
    }
}

function windowPane(c, x, palette) {
    box(c, ink, x - 26, 19, 52, 58, 12);
    box(c, gold, x - 23, 21, 46, 54, 11);
    box(c, '#793238', x - 20, 24, 40, 48, 9);
    box(c, ramp(c, 27, 44, '#e7522b', '#ffbe49', '#fff3a4'), x - 18, 27, 36, 44, 8);
    shape(c, '#fff3b7aa', x - 16, 44, x - 5, 28, x + 4, 28, x - 16, 62);
    box(c, '#7b3338', x - 2, 24, 4, 48);
    box(c, '#7b3338', x - 20, 44, 40, 4);
    box(c, palette[1], x - 20, 12, 40, 7, 3);
    disc(c, gold, x, 16, 5);
}

function gun(c, x) {
    box(c, '#efac55', x - 27, 7, 54, 54, 6);
    box(c, ink, x - 24, 10, 48, 48, 4);
    box(c, '#220f25', x - 20, 14, 40, 42, 3);
    disc(c, '#786786', x, 35, 18);
    disc(c, '#282037', x, 37, 18);
    disc(c, '#d7914b', x, 40, 16);
    disc(c, gold, x, 38, 16);
    disc(c, '#261c32', x, 38, 13);
    disc(c, '#0f1126', x, 36, 11);
    line(c, '#fff1b7', 3, x - 9, 26, x - 4, 24, x + 3, 24);
}

export function texture(c, w, h, kind, rand, left) {
    const palette = left > 720 ? blue : red;
    boards(c,w,h,rand);
    if (kind === 'plank') {
        box(c, '#ec9b4f', 0, 6, w, 7);
        for (let i = 0; i < w; i += 17) {
            box(c, '#602f37', i, 5, 2, 14);
            disc(c, ink, i + 8, 10, 2);
        }
    } else if (kind === 'cabin') {
        c.scale(1, h / 92);
        for (const x of [36,88,140]) windowPane(c,x,palette);
        brass(c, 0, 4, w);
        brass(c, 0, 78, w);
    } else if (kind === 'broadside') {
        box(c, ramp(c, 9, 61, ...palette), 0, 8, w, 62);
        brass(c, 0, 6, w);
        brass(c, 0, 63, w);
        for (let x = 33; x < w; x += 65) {
            disc(c, ink, x, 41, 18);
            disc(c, '#cf682f', x, 41, 16);
            disc(c, gold, x, 39, 15);
            disc(c, '#43253a', x, 40, 12);
            disc(c, ramp(c, 27, 20, '#174674', '#37bed8'), x, 40, 10);
            disc(c, '#d7fffc', x - 4, 36, 3);
            box(c, ink, x + 26, 16, 12, 47);
            box(c, '#783339', x + 28, 16, 7, 47);
            for (const y of [24,55]) disc(c, gold, x + 32, y, 2);
        }
    } else if (kind === 'guns') {
        for (let x = 38; x < w; x += 76) gun(c,x);
        brass(c, 0, h - 9, w);
    } else if (kind === 'cargo') {
        box(c, '#d58638', 0, 0, w, h);
        box(c, '#96412d', 7, 6, w - 14, h - 12);
        line(c, '#ef9d4e', 7, 6, 7, w - 6, h - 6);
        line(c, '#ee9a40', 7, w - 6, 7, 6, h - 6);
        for (const x of [7,w - 7]) for (const y of [8,h - 6]) disc(c,ink,x,y,2.4);
    } else if (kind === 'bow') {
        box(c, palette[1], 0, 0, w, h);
        brass(c, 0, 6, w);
        disc(c, ink, w / 2, 30, 15);
        disc(c, gold, w / 2, 29, 12);
        disc(c, '#fff8b6', w / 2 - 3, 26, 5);
    } else {
        for (let x = 11; x < w; x += 59) {
            box(c, ink, x - 7, 0, 17, h);
            box(c, '#803333', x - 4, 0, 10, h);
            for (const y of [7,h - 7]) disc(c, gold, x + 1, y, 2);
        }
        box(c, ramp(c, 0, h, '#32113200', '#301032ab'), 0, 0, w, h);
        if (kind === 'hold') brass(c, 0, h - 10, w);
    }
}
