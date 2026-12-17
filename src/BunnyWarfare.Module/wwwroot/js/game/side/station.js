// The planet, stars and nebula are painted once. Only the satellite and a few
// navigation lights move. All of the bright station hardware belongs to the mask.
import { box, ramp, disc, glow, line, shape, sparkle } from './ink.js';

const { PI, sin, cos } = Math;
const ink = '#141635';
const ice = '#dcfcff';
const cyan = '#4deafd';
const gold = '#ffae36';

function rings(c, front) {
    c.save();
    c.scale(1, .216);
    const gradient = c.createLinearGradient(-216, 0, 216, 0);
    gradient.addColorStop(0, '#ffefbe');
    gradient.addColorStop(.66, '#ffc58f');
    gradient.addColorStop(.8, '#da8aaa');
    gradient.addColorStop(1, '#fff0d4');
    for (const [radius, width, opacity] of [
        [132, 9, .18], [141, 5, .47], [156, 20, .79], [156, 5, .98],
        [170, 3, 1], [184, 12, .74], [197, 8, .87], [209, 4, .69], [218, 2, .4],
    ]) {
        c.beginPath();
        c.arc(0, 0, radius, front ? 0 : PI, front ? PI : PI * 2);
        c.strokeStyle = gradient;
        c.globalAlpha = opacity;
        c.lineWidth = width;
        c.stroke();
    }
    c.restore();
}

function planet(c, rand) {
    c.save();
    c.translate(1104, 176);
    c.rotate(-.34);
    glow(c, '#f787719c', 0, 0, 184);
    rings(c, false);
    disc(c, '#ffdbad', 0, 0, 108);
    c.save();
    c.beginPath();
    c.arc(0, 0, 105, 0, PI * 2);
    c.clip();
    box(c, ramp(c, -106, 216, '#ffdfa8', '#ffa060', '#e85450', '#a65383'), -108, -108, 216, 216);
    // Flow along the latitudes. The lower part of the near ring casts a shadow.
    const belts = ['#ffc98ebf', '#ffdf9a9f', '#fc8e547d', '#bd36344d', '#ffe7b684'];
    for (let y = -118, i = 0; y < 110; i++) {
        const h = 2 + rand() ** 2 * 18;
        c.beginPath();
        c.moveTo(-111, y);
        c.bezierCurveTo(-40, y + 22, -24, y + 3 + rand() * 18, 9, y + 14);
        c.quadraticCurveTo(49, y + 17, 111, y);
        c.lineTo(111, y + h);
        c.quadraticCurveTo(0, y + h + 30, -111, y + h);
        c.fillStyle = belts[i % belts.length];
        c.fill();
        y += h;
    }
    disc(c, '#fff8bd9f', -28, -11, 19, 5);
    disc(c, '#ed6450', -25, -11, 12, 3);
    const light = c.createRadialGradient(-45, -62, 16, -30, -21, 143);
    light.addColorStop(0, '#ffebb480');
    light.addColorStop(.45, '#ffc79605');
    light.addColorStop(.79, '#4925579e');
    light.addColorStop(1, '#271254f7');
    box(c, light, -109, -109, 218, 218);
    c.translate(0, 9);
    c.scale(1, .216);
    c.beginPath();
    c.arc(0, 0, 172, 0, PI);
    c.lineWidth = 64;
    c.strokeStyle = '#35184266';
    c.stroke();
    c.restore();
    rings(c, true);
    c.restore();
}

export function sky(c, rand) {
    // Layer low-contrast swirls under the stars, leaving the aiming area clear.
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 165; i++) {
        const x = rand() * 1580 - 70;
        const y = 309 - 119 * sin(x * .004 + .45) + (rand() - .5) * 114;
        const color = x < 495 ? '#1169bf1e' : x < 815 ? '#9a34b41a' : '#7632b716';
        glow(c, color, x, y, 22 + rand() * 136);
    }
    c.restore();
    for (let i = 0; i < 640; i++) {
        const x = rand() * 1440;
        const y = 321 - sin(x * .004 + .45) * 112 + sin(x * .013) * 26 + (rand() - .5) * 55;
        disc(c, '#e1cfff5c', x, y, .26 + .67 * rand());
    }
    for (let i = 0; i < 1090; i++) {
        const x = rand() * 1440, y = rand() * 686;
        const color = i % 3 ? '#cddeffba' : '#ffccfaa6';
        if (i % 40) disc(c, color, x, y, .36 + rand() ** 3 * 1.15);
        else {
            glow(c, '#88baff6b', x, y, 12);
            sparkle(c, '#dbebffda', x, y, 2 + 3 * rand());
        }
    }
    glow(c, '#81aaff94', 124, 234, 84);
    disc(c, ramp(c, 190, 84, '#89dfff', '#5f7df1', '#6332b5'), 124, 234, 39);
    disc(c, '#242264bc', 130, 239, 31);
    disc(c, '#2b2969', 134, 243, 26);
    planet(c, rand);
    // Dust and rocks framed beneath the playfield.
    for (let i = 0; i < 64; i++) {
        const x = rand() * 1440, y = 485 + rand() * 213 - 56 * cos(.006 * x);
        const size = .8 + rand() ** 4 * 19;
        c.save();
        c.translate(x, y);
        c.rotate(rand() - .6);
        c.scale(size, size);
        shape(c, '#423571', -1, -.28, -.5, -.88, .53, -.68, 1, .09, .4, .84, -.32, .73);
        shape(c, '#715286', -1, -.28, -.5, -.88, .53, -.68, -.42, -.22);
        shape(c, '#2b245b', -.42, -.22, .53, -.68, 1, .09, .4, .84);
        c.restore();
    }
}

// The lower exhaust only shines through an intact nozzle. A crater can take
// part or all of it away, independently of the unbreakable backdrop.
function exhaust(c, land, x, y, color, t) {
    for (let i = -2; i <= 2; i++) {
        const u = x + i * 11;
        if (!land.solid(u, y - 6)) continue;
        const plume = 21 + 5 * sin(u + t * 5) + 2 * cos(i + t * 7);
        const light = ramp(c, y - 4, plume + 4, color + 'd0', color + '00');
        shape(c, light, u - 5, y - 6, u + 5, y - 6, u + 2, y + plume, u - 2, y + plume);
    }
}

export function motion(c, t, land) {
    for (const x of [316, 1124]) exhaust(c, land, x, 518, '#e257ff', t);
    for (const x of [516, 924]) exhaust(c, land, x, 559, cyan, t);
    exhaust(c, land, 720, 477, gold, t);
    c.save();
    c.translate((t * 13 + 411) % 1610 - 85, 144 + sin(t * .22) * 22);
    c.rotate(-.32 + .22 * sin(t * .32));
    box(c, '#b8c5ed', -53, -2, 106, 4);
    for (const x of [-66, 20]) {
        box(c, '#aab4f0', x, -12, 46, 24, 2);
        for (let i = 0; i < 4; i++) {
            for (const y of [-10, 1]) box(c, '#3646ab', x + 2 + i * 11, y, 9, 9);
        }
    }
    box(c, '#c6d9fc', -12, -14, 24, 28, 5);
    box(c, '#fd9e38', -9, -14, 18, 28, 3);
    box(c, '#9db1df', -2, 12, 4, 14);
    disc(c, '#fefcff', 0, 23, 12, 4);
    glow(c, '#58eeff', 0, 25, 11 + 3 * sin(3 * t));
    disc(c, '#e1ffff', 0, 26, 3);
    c.restore();
    for (let i = 0; i < 20; i++) {
        const x = (97 + i * 271) % 1440, y = (145 + i * 193) % 619;
        sparkle(c, '#b6e9ff', x, y, 2.3 + 1.7 * sin(t * 1.6 + i));
    }
}

function turbine(c, x, y, radius, color, hub) {
    c.save();
    c.translate(x, y);
    const r = radius;
    disc(c, ink, 0, 0, r);
    disc(c, color, 0, 0, r - 3);
    disc(c, ink, 0, 0, r - 7);
    for (let i = 0; i < 8; i++) {
        box(c, '#404d7b', -1.5, -r, 3, 10);
        c.rotate(PI / 4);
    }
    const b = r - 9;
    disc(c, ramp(c, -b, 2 * b, '#352755', '#256495'), 0, 0, b);
    if (hub) {
        // Orbital crew insignia.
        for (const sign of [-1, 1]) {
            c.rotate(sign * .27);
            disc(c, ice, 0, -9, 3.8, 9.5);
            c.rotate(-sign * .27);
        }
        disc(c, ice, 0, 5, 13, 10);
        for (const x of [-5, 5]) disc(c, ink, x, 4, 1.8, 2.7);
        disc(c, '#ec719a', 0, 8, 2.2, 1.6);
    } else {
        for (let i = 0; i < 4; i++) {
            shape(c, '#839de6', 0, 0, -3, -b * .38, -1, -b, 3, -b * .38);
            c.rotate(PI / 2);
        }
        sparkle(c, '#fffdf6', 0, 0, b * .72);
    }
    c.restore();
}

function core(c, w, h, color) {
    box(c, '#33385b', 0, 0, w, h);
    for (const x of [6, w - 18]) {
        box(c, '#878bb7', x, 0, 12, h - 12);
        box(c, '#bccbe7', x + 2, 0, 3, h - 18);
    }
    for (let y = 0; y < h - 16; y += 14) {
        box(c, ink, 6, y, w - 12, 8, 2);
        box(c, '#6266a4', 9, y + 1, w - 18, 3, 2);
        box(c, color, 23, y + 1, w - 46, 4, 2);
    }
    box(c, ink, 0, h - 20, w, 20);
    box(c, color, 6, h - 16, w - 12, 10, 4);
    box(c, ice, 10, h - 13, w - 20, 4, 2);
}

function bridge(c, w, h, solar) {
    box(c, '#172247', 0, 0, w, h);
    const tint = solar ? gold : cyan;
    box(c, tint, 0, 5, w, 3);
    const dy = h - 14;
    if (solar) {
        const step = (w - 16) / 16;
        const panel = ramp(c, 9, dy, '#789afe', '#2f40bc');
        for (let i = 0; i < 16; i++) {
            const x = 8 + i * step;
            box(c, panel, x, 9, step - 2, dy);
            box(c, '#b7caff8c', x, 9, 2, dy);
            box(c, '#303c99', x, 9 + dy / 2, step - 1, 1);
            if (i % 4 === 0) box(c, '#f5bc57', x - 2, 8, 3, dy + 2);
        }
    } else {
        box(c, ramp(c, 10, dy, '#bed4fa', '#7283bb'), 5, 10, w - 10, dy);
        for (const edge of [20, w - 53]) box(c, '#f88920', edge, 10, 33, dy);
        for (const sign of [-1, 1]) {
            for (let i = 0; i < 3; i++) {
                const x = w / 2 + sign * (15 + i * 19);
                line(c, '#3c5180', 5, x, 12, x + sign * 6, 20, x, 28);
            }
        }
    }
}

// One cross section of a pressurised module. All interior seams and lights
// disappear when the simulation removes their respective pixels.
export function texture(c, w, h, kind, _rand, left) {
    if (kind === 'solar' || kind === 'link') return bridge(c, w, h, kind === 'solar');
    const hub = kind === 'hub', reactor = kind === 'reactor';
    const column = Math.abs(left + w / 2 - 720);
    const tint = column < 100 ? gold : column > 320 && column < 500 ? '#ed79ff' : cyan;
    if (kind === 'core') return core(c, w, h, tint);
    const y = h / 2 + 5;
    box(c, ramp(c, 0, h, '#feffff', '#b0bfe0', '#677db0'), 0, 0, w, h);
    box(c, ink, 0, 6, w, 10);
    box(c, tint, 6, 7, w - 12, 6, 1);
    box(c, '#ffffffb0', 6, 7, w - 12, 2);
    const step = (w - 12) / 5;
    for (let i = 1; i < 5; i++) box(c, ink, 6 + i * step, 6, 5, 9);
    for (const x of [6, w - 18]) {
        box(c, '#606a96', x, 16, 12, h - 19);
        box(c, '#bdcbea', x + 2, 17, 7, h - 23);
        for (const v of [22, h - 10]) disc(c, '#474869', x + 6, v, 2);
    }
    if (hub || reactor) {
        for (const x of [21, w - (hub ? 49 : 34)]) {
            const len = hub ? 28 : 13;
            box(c, '#526297', x, 22, len, h - 33, 3);
            for (let j = 25; j < h - 13; j += 8) box(c, ink, x + 2, j, len - 4, 4, 2);
            box(c, tint, x + 2, h - 19, len - 4, 4);
        }
        turbine(c, w / 2, y, hub ? 34 : 28, tint, hub);
    } else {
        const width = (w - 46) / 4;
        box(c, '#283052', 20, y - 14, w - 40, 28, 8);
        for (let i = 0; i < 4; i++) {
            const x = 25 + i * width;
            box(c, ramp(c, y - 10, 20, '#113873', '#29cada', '#9cfcff'), x, y - 10, width - 5, 20, 4);
            shape(c, '#fff8', x + 3, y + 7, x + 12, y - 9, x + 17, y - 9, x + 8, y + 7);
            box(c, '#ffab46', x + 1, y + 15, 7, 3, 1);
        }
    }
}

export function hazard(c, venue, t) {
    // The broken pink perimeter marks the point of no return. Particles trail
    // down through it instead of rising like steam or splashing water.
    box(c, ramp(c, 0, 123, ...venue.ocean), 0, 0, 1440, 130);
    box(c, ramp(c, -21, 28, '#ed63ff00', '#f654fa70'), 0, -21, 1440, 28);
    for (let x = 0; x < 1440; x += 24) box(c, '#ffafd7', x, 0, 18, 3, 1);
    for (let i = 0; i < 68; i++) {
        const x = (113 * i) % 1440;
        const y = (t * (13 + i % 8) + i * 71) % 133;
        disc(c, '#c3c4ff9d', x, y, 1, 1 + i % 3);
    }
    for (let x = 72; x < 1440; x += 144) {
        const y = 12 + sin(t * 2) * 2;
        line(c, '#ef7ccd', 4, x - 9, y, x, y + 5, x + 9, y);
        line(c, '#d95db2a1', 4, x - 9, y + 10, x, y + 15, x + 9, y + 10);
    }
}
