// The simulation and the drawing share the same one-pixel silhouette, including tunnels and overhangs.
import { venues, buildVenue, venueSky, venueTexture, venueMotion, venueHazard } from './venues.js';

export const MAPS = [
    { id: 'meadow', name: 'Mühlenbucht', description: 'Drei grüne Inseln und eine hohe Felsbrücke über dem Meer.' },
    { id: 'dusk', name: 'Abendschlucht', description: 'Rote Felsnadeln und enge Schluchten im letzten Sonnenlicht.' },
    { id: 'frost', name: 'Polarpass', description: 'Zwei Eisgipfel schützen eine kleine Insel unter dem Nordlicht.' },
    ...Object.values(venues),
];

const W = 1440, H = 810, WATER = 682, TAU = Math.PI * 2;
const { sin, cos, sqrt, abs, floor, max, min } = Math;

// Each shoreline runs from the outer bank to the centre. Arches and holes are cut out below it.
// The two teams get the same footing. Visual detail varies across the entire landscape.
const profiles = {
    meadow: {
        coast: [[25, 602], [43, 480], [80, 438], [154, 431], [220, 471], [272, 502], [341, 510], [373, 515], [386, 666],
            [439, 628], [454, 478], [490, 449], [551, 444], [619, 389], [659, 375], [720, 374]],
        gaps: [[0, 25], [386, 439]],
        arches: [[720, 693, 131, 224], [174, 620, 73, 51], [369, 664, 52, 69]],
    },
    dusk: {
        coast: [[44, 576], [60, 386], [85, 357], [159, 358], [187, 389], [197, 657],
            [242, 594], [256, 452], [277, 440], [335, 439], [400, 408], [452, 466], [487, 517],
            [558, 519], [613, 477], [649, 461], [705, 460], [713, 535]],
        gaps: [[0, 44], [197, 242], [713, 721]],
        arches: [[391, 660, 69, 173], [313, 716, 124, 92], [554, 621, 46, 34], [86, 603, 31, 78]],
    },
    frost: {
        coast: [[26, 586], [41, 537], [101, 501], [159, 499], [211, 463], [269, 413], [333, 406], [395, 454],
            [436, 429], [489, 365], [553, 364], [561, 380], [579, 442], [590, 445], [600, 625], [624, 543], [644, 511], [720, 507]],
        gaps: [[0, 26], [600, 624]],
        arches: [[207, 690, 96, 123], [391, 579, 92, 63], [497, 487, 36, 44], [708, 700, 54, 80]],
    },
};

function coastY(profile, x) {
    const d = min(x, W - x);
    if (profile.gaps.some(([left, right]) => d >= left && d < right)) return WATER;
    const points = profile.coast;
    const i = points.findIndex(([end]) => end >= d);
    const [x0, y0] = points[max(0, i - 1)], [x1, y1] = points[i];
    const t = (d - x0) / (x1 - x0 || 1);
    return Math.round(y0 + (y1 - y0) * t * t * (3 - 2 * t) + 1.65 * sin(d * .082) + .62 * sin(d * .22));
}

function buildCoast(profile, mask, top) {
    for (let x = 0; x < W; x++) {
        const d = min(x, W - x);
        top[x] = coastY(profile, x);
        for (let y = top[x]; y < WATER; y++) mask[y * W + x] = 1;
        for (const [cx, cy, rx, ry] of profile.arches) {
            const u = (d - cx + 3.2 * sin(d * .086)) / rx;
            if (abs(u) > 1) continue;
            const size = sqrt(1 - u * u) * ry + 2 * cos(d * .15);
            for (let y = Math.ceil(cy - size); y <= min(WATER - 1, cy + size); y++) mask[y * W + x] = 0;
        }
        while (top[x] < WATER && !mask[top[x] * W + x]) top[x]++;
    }
}

/** Pure data, usable for matches, map previews and tests without a browser. */
export function makeLand(id = 'meadow') {
    if (!Object.hasOwn(profiles, id) && !Object.hasOwn(venues, id)) id = 'meadow';
    const profile = profiles[id];
    const mask = new Uint8Array(W * H);
    const top = new Uint16Array(W);
    if (venues[id]) buildVenue(id, mask, top);
    else buildCoast(profile, mask, top);

    return {
        id, width: W, height: H, water: WATER, mask, revision: 0,
        solid(x, y) {
            return x >= 0 && x < W && y >= 0 && y < WATER && mask[floor(y) * W + floor(x)] === 1;
        },
        surface(x) {
            return x >= 0 && x < W ? top[floor(x)] : WATER;
        },
        carve(x, y, r) {
            if (!(r > 0) || !Number.isFinite(x + y + r)) return;
            for (let row = max(0, Math.ceil(y - r)); row <= min(WATER - 1, y + r); row++) {
                const span = sqrt(max(0, r * r - (row - y) ** 2));
                const from = max(0, Math.ceil(x - span)), to = min(W - 1, floor(x + span));
                if (to >= from) mask.fill(0, row * W + from, row * W + to + 1);
            }
            for (let i = max(0, Math.ceil(x - r)); i <= min(W - 1, x + r); i++) {
                while (top[i] < WATER && !mask[top[i] * W + i]) top[i]++;
            }
            this.revision++;
        },
    };
}

// Only the moving details are drawn per frame. The caches are lazy, so a thumbnail needs no game loop.
const inks = {
    meadow: {
        sky: ['#2287e4', '#61cdf8', '#cff5ff', '#fff4be'], haze: '#dcffff',
        far: '#92d3e2', mid: '#62b8c5', near: '#459ea8', hills: '#78bd82', foliage: '#499c87',
        soil: ['#bd7350', '#88464b', '#4b3149'], rock: ['#e59768', '#ef9654', '#9e5452', '#583648'],
        edge: ['#253446', '#573337', '#f79855', '#c56c42'], grass: ['#f4fc85', '#a7e324', '#63bd20', '#338535', '#22513f'],
        ocean: ['#a4faff', '#26ccdf', '#0d91d1', '#0763ab'], foam: '#e4ffff',
    },
    dusk: {
        sky: ['#6844af', '#ef6895', '#ffad6e', '#fff7ab'], haze: '#ffcfa4',
        far: '#eb977d', mid: '#d66c70', near: '#a6526d', hills: '#8a4869', foliage: '#7b4165',
        soil: ['#dc7744', '#a63d42', '#512648'], rock: ['#ffb559', '#c35337', '#913039', '#5a2043'],
        edge: ['#432540', '#6e3040', '#ffb770', '#e87c41'], grass: ['#fff8a5', '#ffce43', '#f2901b', '#d55225', '#803034'],
        ocean: ['#ffa884', '#e15a80', '#853883', '#372263'], foam: '#ffefbc',
    },
    frost: {
        sky: ['#21176c', '#2167ad', '#60cbd7', '#fff8d6'], haze: '#e5faff',
        far: '#a4d5fb', mid: '#699ddc', near: '#4063a9', hills: '#526cb5', foliage: '#2f518c',
        soil: ['#5091d9', '#46539a', '#262653'], rock: ['#82e8fa', '#589bdf', '#4b5cbe', '#2b255f'],
        edge: ['#192257', '#284675', '#a7edff', '#579dee'], grass: ['#ffffff', '#fafeff', '#c3ecff', '#83ceff', '#5073bc'],
        ocean: ['#a0fffc', '#36dee4', '#147cbf', '#293d98'], foam: '#ffffff',
    },
};

function dice(seed) {
    return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}

function layer(height, paint, read = false) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = height;
    paint(canvas.getContext('2d', { willReadFrequently: read }));
    return canvas;
}

function fade(c, y, h, ...colors) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
}

function oval(c, fill, x, y, rx, ry = rx, angle = 0) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, TAU);
    c.fill();
}

function poly(c, fill, ...points) {
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
}

function halo(c, x, y, radius, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    oval(c, g, x, y, radius);
}

function sky(c, id, p, rand) {
    c.fillStyle = fade(c, 0, 545, ...p.sky);
    c.fillRect(0, 0, W, 570);
    const frost = id === 'frost', dusk = id === 'dusk';
    const x = dusk ? 1058 : 314, y = dusk ? 262 : 156;
    if (frost) {
        for (let i = 0; i < 520; i++) oval(c, '#defdffbd', rand() * W, rand() * 305, rand() * 1.4);
        for (let j = 0; j < 2; j++) {
            for (let u = -50; u <= W; u += 3) {
                const v = 128 + 42 * cos(u / 150) + 21 * sin(u / 67) + j * 32;
                const rise = 95 + sin(u * .06) * 24 + rand() * 40;
                const glimmer = j ? '#3dffcd' : '#db9aff';
                poly(c, fade(c, v - rise, rise + 12, glimmer + '00', glimmer + '26', glimmer + '67', glimmer + '00'),
                    u, v + 12, u + 3.5, v + 12, u + 50, v - rise, u + 46, v - rise);
            }
        }
        halo(c, x, y, 143, '#c2ffff80');
        oval(c, '#f3ffff', x, y, 52);
        for (const [a, b, r] of [[-26, 7, 12], [8, 24, 8], [-15, -16, 5], [30, -10, 12]]) oval(c, '#d4f4ff', x + a, y + b, r);
    } else {
        for (let i = 0; i < 15; i++) {
            const a = i * TAU / 15;
            poly(c, '#fff3bb13', x, y, x + 1200 * cos(a), y + 1200 * sin(a),
                x + 1200 * cos(a + .14), y + 1200 * sin(a + .14));
        }
        halo(c, x, y, 260, '#ffef9bd2');
        halo(c, x, y, 128, '#ffffecdb');
        oval(c, dusk ? '#fff6bc' : '#ffffee', x, y, dusk ? 82 : 50);
    }
    for (let i = 0; i < 18; i++) {
        const a = rand() * (W + 80) - 40, b = 95 + rand() * 227;
        c.globalAlpha = (frost ? .09 : .3) + .17 * rand();
        oval(c, p.haze, a, b, 40 + rand() * 132, 1 + rand() * 4);
        oval(c, p.haze, a + 81, b - 11, 39, 2);
    }
    c.globalAlpha = 1;
}

// Tufts and deciduous trees in the bay, pines in the pass, branching cacti on the mesas.
function tree(c, x, y, h, color, id) {
    c.fillStyle = color;
    c.fillRect(x - h * .045, y - h * .85, h * .09, h * .88);
    if (id === 'frost') {
        for (let i = 0; i < 3; i++) {
            const b = y - h * (.12 + i * .2), r = h * (.26 - i * .047);
            poly(c, color, x - r, b, x, b - h * .53, x + r, b, x, b - r * .19);
        }
    } else if (id === 'dusk') {
        for (const side of [-1, 1]) {
            const a = x + side * h * .18, b = y - h * (.55 + .1 * side);
            c.fillRect(min(x, a), b + .2 * h, abs(a - x), .08 * h);
            c.fillRect(a - .04 * h, b, .08 * h, .28 * h);
            oval(c, color, a, b, h * .04);
        }
        oval(c, color, x, y - .85 * h, h * .045);
    } else {
        oval(c, color, x, y - h * .61, h * .24, h * .46);
        oval(c, '#fff6a627', x - h * .06, y - h * .75, h * .13, h * .28);
    }
}

function mountain(c, x, y, w, fill, id) {
    if (id === 'dusk') {
        poly(c, fill, x - w, 560, x - .57 * w, y + 99, x - .35 * w, y + 89, x - .28 * w, y + 7,
            x + .32 * w, y, x + .34 * w, y + 38, x + .46 * w, y + 40, x + .55 * w, y + 124, x + w, 560);
        poly(c, '#77255631', x, 560, x + .03 * w, y + 4, x + .32 * w, y, x + .34 * w, y + 38,
            x + .46 * w, y + 40, x + .55 * w, y + 124, x + w, 560);
        poly(c, '#ffdf9a64', x - .28 * w, y + 7, x + .32 * w, y, x - .2 * w, y + 15, x - .35 * w, y + 89);
    } else if (id === 'frost') {
        poly(c, fill, x - w, 560, x - w * .49, y + 75, x - w * .35, y + 87, x, y,
            x + w * .21, y + 48, x + w * .34, y + 34, x + w, 560);
        poly(c, '#3358ae39', x, y, x + w * .21, y + 48, x + w * .34, y + 34, x + w, 560,
            x + .3 * w, 560, x - w * .04, y + 90, x + w * .08, y + 76);
        poly(c, '#f2fcffcf', x - .26 * w, y + 65, x, y, x + w * .21, y + 48,
            x + .069 * w, y + 33, x + .11 * w, y + 55, x - .035 * w, y + 35, x - .12 * w, y + 59);
    } else {
        oval(c, fill, x, 561, w, 561 - y);
        oval(c, '#e5fff724', x - w * .16, y + 52, w * .56, 49);
        oval(c, fill, x + w * .68, 563, w * .61, 511 - y);
    }
}

function windmill(c, x, y, t) {
    c.save();
    c.translate(x, y);
    c.rotate(t * .44 + .34);
    for (let i = 0; i < 4; i++) {
        poly(c, '#795d61', -2, 0, -2, -60, 2, -60, 2, 0);
        poly(c, '#fff4d6', 2, -21, 2, -58, 14, -58, 11, -23);
        for (let a = 0; a < 4; a++) poly(c, '#e8b17c', 1, -56 + a * 10, 14 - a, -56 + a * 10,
            14 - a, -54 + a * 10, 1, -54 + a * 10);
        c.rotate(Math.PI / 2);
    }
    oval(c, '#704b50', 0, 0, 7);
    oval(c, '#ffc86b', -1, -1, 4);
    c.restore();
}

function coast(c, id, p, rand) {
    for (const [base, color, scale] of [[306, p.far, 1], [355, p.mid, .85], [402, p.near, .68]]) {
        for (let x = -30; x < W + 140; x += 68 + rand() * 124) {
            const y = base + rand() * 108 - (id === 'frost' ? 42 : 0);
            mountain(c, x, y, (98 + rand() * 125) * scale, color, id);
        }
        c.fillStyle = fade(c, base, 545 - base, p.haze + '00', p.haze + 'bc');
        c.fillRect(0, base, W, 545 - base);
    }
    const crest = x => 472 - 35 * sin(x / 133) - 32 * cos(x / 67) - 16 * sin(x / 37);
    for (let x = 0; x < W + 2; x += 2) {
        const y = crest(x);
        c.fillStyle = p.hills;
        c.fillRect(x, y, 2, 566 - y);
        if (rand() < (id === 'dusk' ? .027 : .12)) tree(c, x, y + 3, 10 + 37 * rand(), p.foliage, id);
    }
    if (id === 'meadow') {
        oval(c, '#71be80', 415, 550, 170, 140);
        for (let i = 0; i < 13; i++) {
            const x = 300 + 227 * rand();
            tree(c, x, 416 + (x - 414) ** 2 * .003, 26 + rand() * 38, '#468f7c', id);
        }
        poly(c, '#fff2ce', 390, 416, 401, 347, 427, 347, 439, 416);
        poly(c, '#ddb58c', 421, 416, 418, 347, 427, 347, 439, 416);
        poly(c, '#c94c3e', 393, 350, 413, 325, 435, 350);
        poly(c, '#f5834c', 393, 350, 413, 325, 420, 350);
        c.fillStyle = '#795e58';
        c.fillRect(407, 392, 12, 21);
        oval(c, '#795e58', 413, 392, 6);
        for (let x = 343; x < 495; x += 15) {
            const y = 418 + (x - 416) ** 2 * .002;
            c.fillStyle = '#fff3c7';
            c.fillRect(x, y - 10, 4, 17);
            c.fillRect(x, y - 5, 16, 3);
        }
    }
    c.fillStyle = fade(c, 425, 132, p.haze + '00', p.haze + '98');
    c.fillRect(0, 425, W, 132);
    c.fillStyle = fade(c, 535, 155, p.haze, p.ocean[1], p.ocean[2]);
    c.fillRect(0, 535, W, 169);
    for (let i = 0; i < 350; i++) oval(c, '#ffffff47', W * rand(), 537 + 145 * rand(), rand() * 25, .6 + rand() * 1.1);
}

const CUT_TOP = 304;
const CUT_H = WATER - CUT_TOP;

// An irregular cross section through the island. Bigger veins stay in place as the ground is cut away.
function stone(c, x, y, w, h, color, rand) {
    const points = [];
    const count = 5 + floor(rand() * 3);
    const start = rand();
    for (let i = 0; i < count; i++) {
        const a = start + i * TAU / count;
        points.push(x + w * cos(a) * (.8 + .4 * rand()), y + h * sin(a) * (.8 + .4 * rand()));
    }
    poly(c, '#21172e63', ...points.map((v, i) => i % 2 ? v + (3 + h * .11) : v));
    poly(c, color, ...points);
    poly(c, '#ffeab93b', x, y + .14 * h, ...points.slice(-6));
    poly(c, '#21172e36', x, y, ...points.slice(0, 6));
}

function strata(c, id, p, rand) {
    c.fillStyle = fade(c, 44, CUT_H, ...p.soil);
    c.fillRect(0, 0, W, CUT_H);
    for (let i = 0; i < 13; i++) {
        const a = [];
        for (let x = 0; x <= W; x += 16) {
            a.push(x, i * 33 + 20 * sin(x / 113) + 10 * sin(x / 49 + i * .45));
        }
        poly(c, i % 2 ? '#ffdb8d14' : '#240e2f12', ...a, W, CUT_H, 0, CUT_H);
    }
    for (let i = 0; i < 195; i++) {
        const x = rand() * W, y = rand() * CUT_H, r = 6 + rand() ** 3 * 45;
        c.globalAlpha = .25 + rand() * .28;
        stone(c, x, y, r, r * (id === 'dusk' ? .42 : .78), p.rock[floor(rand() * 4)], rand);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 49; i++) {
        const x = rand() * W, y = rand() * CUT_H;
        for (let j = 0; j < 5; j++) {
            const size = 2 + rand() ** 2 * 11;
            stone(c, x + rand() * 40, y + rand() * 36, size, size * .72,
                rand() > .83 ? p.rock[0] : p.rock[3], rand);
        }
    }
    for (let i = 0; i < 2500; i++) {
        const x = rand() * W, y = rand() * CUT_H, r = .5 + rand() * 2;
        oval(c, i % 3 ? '#21162d57' : '#ffe4b247', x, y, r * 1.55, r, -.33);
    }
    c.fillStyle = fade(c, 218, 172, '#20153900', '#20153963');
    c.fillRect(0, 218, W, 172);
}

function sprouts(c, land, original, p) {
    const rand = dice(43384);
    const cold = land.id === 'frost', dry = land.id === 'dusk';
    for (let x = 31; x < W - 26; x += 4 + floor(rand() * 6)) {
        const y = original[x];
        const h = 2 + rand() * 6;
        const roll = rand(), tint = rand(), scale = rand();
        if (y >= WATER || y !== land.surface(x) || abs(original[x - 4] - original[x + 4]) > 7) continue;
        if (cold) {
            oval(c, '#f2feff', x, y + 3, 8, h * .84);
            if (roll < .08) {
                poly(c, '#75e9fe', x - 5, y + 3, x - 10, y - 10, x, y - 5, x + 3, y - 19, x + 8, y + 3);
                poly(c, '#eafdff', x - 2, y + 2, x + 3, y - 19, x + 2, y + 2);
            }
            continue;
        }
        const leaf = tint > .5 ? p.grass[1] : p.grass[2];
        poly(c, leaf, x - 4, y + 2, x - 7, y - h, x - 1, y - 2, x, y - h * 1.35,
            x + 2, y - 1, x + 7, y - h, x + 4, y + 4);
        oval(c, p.grass[0], x, y + 3, 5, 1.3);
        if (roll < .16) {
            const a = y - 6 - 8 * scale;
            const color = dry ? '#ff6551' : tint > .45 ? '#fffde8' : '#ff79a1';
            poly(c, p.grass[3], x - 1, y + 3, x - 1, a, x + 1, a, x + 1, y + 4);
            for (let j = 0; j < 5; j++) oval(c, color, x + 3 * sin(j * TAU / 5), a + 3 * cos(j * TAU / 5), 2.4);
            oval(c, '#ffc51e', x, a, 2.6);
        } else if (roll > .88) {
            oval(c, '#ffffff86', x - 1, y + 8, 2.6, 1.5);
            oval(c, '#ffffff86', x + 3, y + 10, 1.5, 1.1);
        }
    }
}

// Convert the palette once into native ImageData byte order. This loop only runs when terrain changes.
function ink(hex) {
    return new Uint32Array(new Uint8Array([...hex.slice(1).match(/../g).map(v => parseInt(v, 16)), 255]).buffer)[0];
}

function cutaway(land, p, texture, original) {
    const { mask } = land;
    const edge = p.edge.map(ink), grass = p.grass?.map(ink);
    return layer(CUT_H + 24, c => {
        const pixels = c.createImageData(W, CUT_H);
        const dst = new Uint32Array(pixels.data.buffer);
        for (let x = 24; x < W - 22; x++) {
            const grassDepth = 23 + 3 * sin(x * .26) + 4 * sin(x * .11) + 2 * sin(x * .35);
            for (let y = land.surface(x); y < WATER; y++) {
                const k = y * W + x;
                if (!mask[k]) continue;
                const z = k - CUT_TOP * W;
                const depth = original ? y - original[x] : 0;
                if (!mask[k - 3] || !mask[k + 3] || !mask[k - 3 * W] || !mask[k + 3 * W]) dst[z] = edge[0];
                else if (!original) {
                    // Metal, bricks and beams are already painted. Highlight only freshly exposed cuts.
                    dst[z] = (!mask[k - 6 * W] || !mask[k - 5] || !mask[k + 5]) ? edge[2] : texture[z];
                } else if (depth < grassDepth + 12) {
                    dst[z] = depth < 7 ? grass[0] : depth < 10 + grassDepth * .21 ? grass[1] :
                        depth < grassDepth ? grass[2] : depth < grassDepth + 6 ? grass[3] : grass[4];
                } else if (!mask[k - 8 * W] || !mask[k + 7] || !mask[k - 7]) dst[z] = edge[2];
                else if (!mask[k - 14 * W]) dst[z] = edge[3];
                else if (!mask[k + 11 * W] || !mask[k - 12] || !mask[k + 12]) dst[z] = edge[1];
                else dst[z] = texture[z];
            }
        }
        c.putImageData(pixels, 0, 24);
        c.translate(0, 24 - CUT_TOP);
        if (original) sprouts(c, land, original, p);
    });
}

function clouds(c, p, id, rand) {
    for (let i = 0; i < 13; i++) {
        const x = rand() * W, y = 112 + rand() * 248;
        const s = .4 + rand() * .94;
        c.globalAlpha = id === 'frost' ? .12 : id === 'dusk' ? .35 : .65;
        c.save();
        c.translate(x, y);
        c.scale(s, s * (.68 + .36 * sin(i)));
        c.fillStyle = fade(c, -46, 62, '#ffffff', p.haze);
        c.beginPath();
        c.moveTo(-124, 1);
        c.quadraticCurveTo(-111, -4, -85, -8);
        c.quadraticCurveTo(-75, -27, -51, -19);
        c.bezierCurveTo(-44, -40, -30, -32, -20, -35);
        c.bezierCurveTo(5, -63, 38, -57, 48, -19);
        c.quadraticCurveTo(77, -32, 87, -7);
        c.quadraticCurveTo(118, -4, 124, 1);
        c.bezierCurveTo(90, 8, -93, 10, -124, 1);
        c.fill();
        oval(c, p.haze, -89, 11, 45, 2);
        c.restore();
    }
    c.globalAlpha = 1;
}

function atmosphere(c, id, t, p) {
    if (id === 'frost') {
        for (let i = 0; i < 130; i++) {
            const x = (130 * i + t * 9 + 25 * cos(i * 5 + t * .61)) % W;
            const y = (751 * i + t * (8 + i % 21)) % WATER;
            oval(c, '#f3ffffbb', x, y, .7 + i % 4 * .54);
        }
        return;
    }
    const dusk = id === 'dusk';
    if (!dusk) windmill(c, 414, 351, t);
    for (let i = 0; i < 7; i++) {
        const x = (i * 34 + t * 13 + 744) % (W + 240) - 120;
        const y = 200 + 23 * sin(i * 17) + 10 * cos(t * .5 + i * .34);
        const flutter = sin(t * 3.2 + i * 2.4) * 4;
        const w = 5 + i % 3 * 2;
        poly(c, dusk ? '#824965ac' : '#3c7da797', x - w, y + flutter, x, y + 1,
            x + w, y + flutter, x, y + 4);
    }
    for (let i = 0; i < 52; i++) {
        const x = (i * 191 + t * 13) % W, y = 393 + 81 * sin(i * 4.43 + t * .43);
        oval(c, p.grass[0] + 'b0', x, y, 1 + sin(i + t) * .8);
    }
}

export class Landscape {
    constructor(land) {
        this.land = land;
        this.venue = venues[land.id];
        this.palette = this.venue ?? inks[land.id];
        this.revision = -1;
    }

    draw(c, time = 0, steady = false) {
        const { land, palette: p } = this;
        if (!this.sky) {
            const rand = dice(land.id === 'meadow' ? 22134 : land.id === 'dusk' ? 29641 : 32274);
            this.sky = layer(WATER + 16, ctx => {
                if (this.venue) return venueSky(ctx, p, rand);
                sky(ctx, land.id, p, rand);
                clouds(ctx, p, land.id, rand);
                coast(ctx, land.id, p, rand);
            });
            if (!this.venue) this.original = Uint16Array.from({ length: W }, (_, x) => coastY(profiles[land.id], x));
            const ctx = layer(CUT_H, g => {
                if (!this.venue) return strata(g, land.id, p, rand);
                g.translate(0, -CUT_TOP);
                venueTexture(g, land.id, rand);
            }, true).getContext('2d');
            this.texture = new Uint32Array(ctx.getImageData(0, 0, W, CUT_H).data.buffer);
        }
        if (this.revision !== land.revision) {
            this.ground = cutaway(land, p, this.texture, this.original);
            this.rocks = [];
            for (let x = 1; x < W; x++) {
                if (land.solid(x - 1, WATER - 6) !== land.solid(x, WATER - 6)) this.rocks.push(x);
            }
            this.revision = land.revision;
        }
        c.save();
        c.drawImage(this.sky, 0, 0);
        if (this.venue) venueMotion(c, land.id, steady ? 0 : time, land);
        else atmosphere(c, land.id, steady ? 0 : time, p);
        c.drawImage(this.ground, 0, CUT_TOP - 24);
        c.restore();
    }

    water(c, time = 0, steady = false) {
        const p = this.palette, t = steady ? 0 : time;
        c.save();
        c.translate(0, WATER);
        if (this.venue && this.venue.hazard !== 'water') {
            venueHazard(c, this.venue, t);
            c.restore();
            return;
        }
        c.lineJoin = 'round';
        for (let j = 0; j < 2; j++) {
            c.beginPath();
            c.moveTo(-2, H - WATER);
            for (let x = -2; x <= W + 6; x += 6) {
                c.lineTo(x, -6 + 12 * j + 4 * sin(x * .042 + t * 1.65 + j) - 2 * cos(x * .08 - t * 1.26));
            }
            c.lineTo(W + 2, H - WATER);
            c.fillStyle = j ? fade(c, 0, 112, ...p.ocean.slice(1)) : p.ocean[0] + 'cf';
            c.fill();
            c.lineWidth = j ? 2 : 4;
            c.strokeStyle = p.foam;
            c.stroke();
        }
        // Little caps break at the foot of the remaining rock. Shimmer follows the swells.
        for (const x of this.rocks ?? []) {
            const crest = -6 + 4 * sin(x * .042 + t * 1.65) - 2 * cos(x * .08 - t * 1.26);
            const swell = .7 + .25 * cos(x + t * 3);
            oval(c, p.foam, x, crest, 12 * swell, 6 * swell);
            oval(c, p.foam, x - 9, crest + 1, 7 * swell, 4 * swell);
            oval(c, p.foam, x + 8, crest - 11 * swell, 2 * swell);
        }
        for (let i = 0; i < 92; i++) {
            const y = 17 + 106 * (.5 + .5 * sin(i * 31));
            const x = (i * 117 + 9 * t) % W;
            oval(c, p.foam + (i % 5 ? '40' : '9a'), x, y, 7 + 7 * sin(i + t), 1.2);
            if (i % 4 === 0) {
                const r = 5 * max(0, sin(i * 42 + t * 2.8));
                poly(c, p.foam, x - r * 2, y, x - 1, y - 1, x, y - r, x + 1, y - 1,
                    x + r * 2, y, x + 1, y + 1, x, y + r, x - 1, y + 1);
            }
        }
        c.restore();
    }
}
