import { box, ramp, disc, glow, line, shape, sparkle } from './ink.js';
import * as castle from './castle.js';
import * as station from './station.js';
import * as fleet from './fleet.js';

const art = { castle, station, fleet };

// Solid surfaces of the built environments. All rectangles are [left, right) × [top, bottom).
// The server mirrors the very same shapes in SideTerrain.Platforms. Both tests verify mask hashes.
const halves = {
    castle: [
        [32, 206, 346, 682, 'tower'],
        [206, 443, 426, 535, 'wall'],
        [263, 350, 535, 682, 'pier'],
        [443, 599, 367, 682, 'tower'],
        [599, 720, 443, 476, 'bridge'],
        [32, 64, 319, 346, 'merlon'],
        [174, 206, 334, 346, 'merlon'],
        [227, 254, 403, 426, 'merlon'],
        [367, 394, 403, 426, 'merlon'],
        [450, 477, 344, 367, 'merlon'],
        [563, 590, 344, 367, 'merlon'],
    ],
    station: [
        [42, 219, 461, 522, 'pod'],
        [256, 376, 365, 442, 'reactor'],
        [430, 591, 443, 499, 'pod'],
        [635, 720, 336, 426, 'hub'],
        [275, 357, 442, 518, 'core'],
        [172, 459, 581, 608, 'solar'],
        [478, 555, 499, 559, 'core'],
        [589, 720, 544, 578, 'link'],
        [676, 720, 426, 477, 'core'],
    ],
    fleet: [
        [32, 208, 361, 441, 'cabin'],
        [32, 617, 441, 523, 'broadside'],
        [66, 596, 523, 594, 'guns'],
        [110, 544, 594, 650, 'hold'],
        [165, 472, 650, 682, 'keel'],
        [415, 464, 400, 441, 'cargo'],
        [591, 642, 408, 455, 'bow'],
        [617, 642, 455, 489, 'prow'],
        [642, 720, 434, 455, 'plank'],
    ],
    city: [
        [33, 205, 402, 682, 'brick'],
        [254, 395, 465, 682, 'cyan'],
        [447, 579, 410, 682, 'brick'],
        [634, 720, 355, 682, 'clock'],
        [43, 82, 369, 402, 'vent'],
        [350, 386, 440, 465, 'vent'],
    ],
    mine: [
        [31, 201, 481, 682, 'rock'],
        [201, 253, 481, 505, 'wood'],
        [253, 371, 419, 682, 'rock'],
        [371, 404, 419, 443, 'wood'],
        [440, 473, 503, 527, 'wood'],
        [473, 566, 376, 507, 'rock'],
        [484, 555, 507, 536, 'rock'],
        [560, 720, 438, 464, 'wood'],
        [351, 431, 578, 682, 'rock'],
        [431, 496, 578, 603, 'wood'],
        [496, 535, 592, 682, 'rock'],
        [535, 619, 584, 611, 'wood'],
        [619, 704, 543, 682, 'rock'],
    ],
    factory: [
        [37, 201, 356, 397, 'steel'],
        [243, 376, 430, 473, 'steel'],
        [421, 583, 506, 552, 'steel'],
        [633, 720, 427, 466, 'steel'],
        [44, 119, 397, 682, 'pipe'],
        [138, 275, 516, 550, 'steel'],
        [296, 449, 597, 630, 'steel'],
        [324, 365, 630, 682, 'pipe'],
        [556, 682, 624, 654, 'steel'],
        [660, 720, 466, 682, 'furnace'],
    ],
};

export const venues = {
    castle: {
        id: 'castle', name: 'Burg Zottelstein', hazard: 'water',
        description: 'Spring von Zinne zu Zinne oder spreng die Zugbrücke über dem Burggraben.',
        sky: ['#368be5', '#8dd8ff', '#fff5cb', '#b2e0c3'], ocean: ['#b4fff7', '#2dccce', '#1081aa', '#133969'],
        edge: ['#222038', '#534350', '#fff0bd', '#caab86'], foam: '#e5fff7',
    },
    station: {
        id: 'station', name: 'Raumstation Nova', hazard: 'space',
        description: 'Halbe Schwerkraft und kein Wind. Spring weiter und schieß mit weniger Kraft.',
        sky: ['#080924', '#181047', '#2b1d5b', '#0a0d2f'], ocean: ['#552d83', '#201246', '#0b0925', '#06061d'],
        edge: ['#141432', '#493d82', '#cffaff', '#538bb5'],
    },
    fleet: {
        id: 'fleet', name: 'Korsarenduell', hazard: 'water',
        description: 'Zwei Piratenschiffe, eine schmale Planke. Schieß vom Heck oder entere das andere Deck.',
        sky: ['#3183d0', '#88ddf4', '#ffe6ad', '#f7ac83'], ocean: ['#b4fff4', '#23d6dc', '#0a82b0', '#112d61'],
        edge: ['#311c32', '#68272a', '#ffe9a3', '#d08039'], foam: '#e5fff9',
    },
    city: {
        id: 'city', name: 'Dachgeflüster', hazard: 'street',
        description: 'Über sieben Dächer bis zum Uhrturm. Wer den Sprung verpasst, landet auf der Straße.',
        sky: ['#292357', '#5b58bb', '#ef92b9', '#ffc49e'], ocean: ['#68628d', '#262444', '#211c37', '#17152c'],
        edge: ['#171331', '#422847', '#e3b585', '#b9746a'],
    },
    mine: {
        id: 'mine', name: 'Kristallstollen', hazard: 'water',
        description: 'Spreng die Holzbrücken und such Deckung im Stollen über dem Grubenwasser.',
        sky: ['#100d2e', '#233d63', '#33778b', '#a8feec'], ocean: ['#a7fff5', '#1dbece', '#095c86', '#0b284f'],
        edge: ['#161333', '#372255', '#58f5e1', '#5c84ca'], foam: '#bbfff6',
    },
    factory: {
        id: 'factory', name: 'Gluthütte', hazard: 'lava',
        description: 'Schmale Stahlstege auf mehreren Ebenen. Unter den Rohren brodelt die Schmelze.',
        sky: ['#241831', '#803943', '#fb814d', '#ffbc68'], ocean: ['#ffda57', '#ff6517', '#cf331b', '#802030'],
        edge: ['#21152a', '#633042', '#ffbe3f', '#dc5d27'],
    },
};

// Join slabs that run through the middle into one piece for the clock face, bridge and furnace.
function sections(id, visit) {
    for (const [left, right, top, bottom, material] of halves[id]) {
        if (right === 720) visit(left, top, 1440 - 2 * left, bottom - top, material);
        else {
            visit(left, top, right - left, bottom - top, material);
            visit(1440 - right, top, right - left, bottom - top, material);
        }
    }
}

export function buildVenue(id, mask, surface) {
    surface.fill(682);
    sections(id, (left, top, width, height) => {
        for (let x = left; x < left + width; x++) surface[x] = Math.min(surface[x], top);
        for (let y = top; y < top + height; y++) mask.fill(1, y * 1440 + left, y * 1440 + left + width);
    });
}

export function venueSky(c, venue, rand) {
    box(c, ramp(c, 0, 605, ...venue.sky), 0, 0, 1440, 700);
    art[venue.id]?.sky(c, rand);
    if (venue.id === 'city') skyline(c, rand);
    if (venue.id === 'mine') cavern(c, rand);
    if (venue.id === 'factory') foundry(c, rand);
}

export function venueTexture(c, id, rand) {
    sections(id, (left, top, w, h, kind) => {
        c.save();
        c.translate(left, top);
        c.beginPath();
        c.rect(0, 0, w, h);
        c.clip();
        art[id]?.texture(c, w, h, kind, rand, left, top);
        if (id === 'city') facade(c, w, h, kind, rand, left);
        if (id === 'mine') shaft(c, w, h, kind, rand);
        if (id === 'factory') platform(c, w, h, kind, rand);
        c.restore();
    });
}

export function venueMotion(c, id, time, land) {
    art[id]?.motion(c, time, land);
    if (id === 'city') express(c, time);
    if (id === 'mine') mineCarts(c, time);
    if (id === 'factory') machinery(c, time);
}

export function venueHazard(c, venue, time) {
    if (venue.id === 'station') station.hazard(c, venue, time);
    if (venue.id === 'city') traffic(c, venue, time);
    if (venue.id === 'factory') lava(c, venue, time);
}


// The city. The first silhouettes are just silhouettes at dusk. The near roofs,
// windows, clock hands and cooling units below are part of the breakable surface.
function skyline(c, rand) {
    for (let i = 0; i < 215; i++) {
        const x = rand() * 1440, y = rand() * 250;
        if (i % 16) disc(c, '#f4e3ffac', x, y, .4 + rand() * .82);
        else sparkle(c, '#fff3ffac', x, y, 2.8);
    }
    glow(c, '#ffb68bb8', 1074, 212, 258);
    glow(c, '#ffdee3bb', 1074, 212, 118);
    disc(c, ramp(c, 137, 142, '#fff9da', '#ffb3af'), 1074, 212, 74);
    for (let i = 0; i < 48; i++) {
        const x = rand() * 1440, y = 93 + rand() * 240;
        disc(c, '#ffc9d338', x, y, 26 + rand() * 114, 1 + rand() * 4);
        disc(c, '#ffe8d944', x - 40, y + 9, 33, 1);
    }
    // A landmark with an observation deck well behind the old town.
    shape(c, '#735498', 313, 390, 335, 195, 346, 195, 369, 390);
    line(c, '#675393', 4, 340, 210, 340, 106);
    for (let i = 0; i < 3; i++) {
        disc(c, '#a95895', 340, 208 - 12 * i, 50 - i * 7, 11);
        box(c, '#795396', 297 + 7 * i, 202 - 12 * i, 86 - i * 14, 8);
        box(c, '#ffc1b5', 301 + 7 * i, 202 - 12 * i, 78 - i * 14, 3);
    }
    for (const [level, shade, side, width, step] of [
        [276, '#ae75a4', '#956a9f', 38, 9], [326, '#7961a3', '#695b9b', 64, 13],
        [394, '#49498c', '#343979', 95, 17],
    ]) {
        for (let x = -24; x < 1440;) {
            const w = Math.round(width * (.54 + rand()));
            const y = Math.round(level - 34 + rand() * 113);
            const roof = Math.round(w * .43);
            box(c, shade, x, y, w, 691 - y);
            box(c, shade, x + 6, y - 12, roof, 14);
            box(c, side, x + w * .78, y, w * .22, 691 - y);
            box(c, '#ffd0be80', x, y, w * .8, 2);
            if (rand() > .55) {
                box(c, side, x + 14, y - 29, 2, 20);
                disc(c, '#ff9d98', x + 15, y - 29, 2);
            }
            for (let v = y + 7; v < 680; v += step + 3) {
                for (let u = x + 4; u < x + w * .76 - 5; u += step) {
                    const lit = rand();
                    if (lit < .47) continue;
                    box(c, lit > .8 ? '#ffe8acaa' : '#cbb5ff80', u, v, step - 5, step * .46);
                }
            }
            x += w - 1;
        }
        box(c, ramp(c, level - 20, 358, '#c891fa00', '#f299ce7f'), 0, level, 1440, 691 - level);
    }
    box(c, ramp(c, 400, 290, '#774ca500', '#443478', '#1d2046'), 0, 400, 1440, 290);
    // The railway is distant and offset from the solid roof edges.
    c.globalAlpha = .53;
    for (let x = -45; x < 1440; x += 105) {
        box(c, '#523965', x, 288, 9, 255);
        line(c, '#523965', 7, x + 4, 336, x + 55, 294, x + 108, 336);
    }
    box(c, '#523965', 0, 286, 1440, 11);
    box(c, '#d288aa', 0, 286, 1440, 3);
    c.globalAlpha = 1;
}

function express(c, t) {
    glow(c, '#ff6276', 340, 106, 9 + 3 * Math.cos(t * 3));
    disc(c, '#ffd9bb', 340, 106, 3);
    c.translate(0, -73);
    const x = (t * 64 + 1060) % 2040 - 406;
    for (let i = 0; i < 4; i++) {
        const u = x + i * 98;
        box(c, '#5e487e', u, 335, 96, 25, 6);
        box(c, '#c79cbd', u + 2, 335, 92, 3, 2);
        box(c, '#ff846d', u, 352, 96, 3);
        for (let j = 0; j < 6; j++) box(c, '#ffdf9c', u + 5 + j * 15, 341, 10, 7, 2);
    }
    glow(c, '#fff4bd9e', x + 390, 350, 16);
    c.translate(0, 73);
}

function clock(c, x, y) {
    disc(c, '#f1a257', x, y, 52);
    disc(c, '#492945', x, y, 49);
    disc(c, '#fcd687', x, y, 44);
    disc(c, '#fff3c4', x, y, 38);
    c.save();
    c.translate(x, y);
    for (let i = 0; i < 12; i++) {
        box(c, '#633347', -1.5, -41, 3, i % 3 ? 5 : 10);
        c.rotate(Math.PI / 6);
    }
    c.lineCap = 'round';
    line(c, '#583251', 5, -18, -12, 0, 0, 16, -24);
    disc(c, '#ae3654', 0, 0, 5);
    c.restore();
}

function storefront(c, x, y, bunny) {
    // Coloured tubes are part of the wall texture, so a hit takes out the sign too.
    c.save();
    c.translate(x, y);
    const color = bunny ? '#72f7ff' : '#ffb354';
    box(c, '#211834af', -62, -49, 124, 109, 18);
    box(c, '#261934', -62, -54, 124, 109, 18);
    box(c, '#843565', -59, -51, 118, 103, 16);
    box(c, '#211839', -55, -47, 110, 95, 14);
    glow(c, bunny ? '#22eeff44' : '#fc613263', 0, 0, 71);
    for (const layer of [0, 1]) {
        c.lineWidth = layer ? 2 : 6;
        c.lineJoin = c.lineCap = 'round';
        c.strokeStyle = layer ? '#fffae5' : color;
        c.shadowColor = color;
        c.shadowBlur = layer ? 0 : 11;
        c.beginPath();
        if (bunny) {
            c.moveTo(-20, -8);
            c.bezierCurveTo(-43, -49, -10, -56, -6, -12);
            c.lineTo(6, -12);
            c.bezierCurveTo(10, -56, 43, -49, 20, -8);
            c.bezierCurveTo(72, 48, -72, 48, -20, -8);
            c.moveTo(-11, 5);
            c.lineTo(-11, 9);
            c.moveTo(11, 5);
            c.lineTo(11, 9);
            c.moveTo(-2, 15);
            c.lineTo(2, 15);
        } else {
            c.moveTo(-34, 33);
            c.quadraticCurveTo(-7, -48, 16, -18);
            c.quadraticCurveTo(52, 4, -34, 33);
            c.moveTo(-12, -6);
            c.lineTo(-5, 0);
            c.moveTo(1, 16);
            c.lineTo(-5, 10);
        }
        c.stroke();
        if (!bunny) {
            c.shadowColor = '#69ffd0';
            line(c, layer ? '#dfffea' : '#36ebb4', c.lineWidth, 14, -28, 12, -38, 22, -30, 34, -35, 29, -23, 41, -15, 30, -14);
        }
    }
    c.restore();
}

function facade(c, w, h, kind, rand, left) {
    if (kind === 'vent') {
        box(c, '#495271', 0, 0, w, h);
        for (let y = 9; y < h - 4; y += 5) box(c, '#181d42', 8, y, w - 16, 3);
        box(c, '#ff8b67', 0, 3, w, 3);
        return;
    }
    const brick = kind === 'brick', tower = kind === 'clock';
    box(c, ramp(c, 0, h, brick ? '#a84a69' : '#396296', brick ? '#632f52' : '#1f285b'), 0, 0, w, h);
    if (brick || tower) {
        for (let v = 12; v < h; v += 11) {
            for (let u = v % 2 * 15 - 29; u < w; u += 30) {
                box(c, rand() > .5 ? '#1b183228' : '#ffb99128', u, v, 28, 10, 1);
            }
        }
    }
    const neon = brick ? '#ff9066' : '#59f8ff';
    box(c, '#271d40', 0, 0, w, 19);
    box(c, neon, 0, 3, w, 7);
    box(c, '#ffffff86', 0, 3, w, 3);
    for (const u of [4, w - 16]) {
        box(c, '#21143293', u, 15, 12, h);
        box(c, '#ffe1bd60', u, 15, 4, h);
    }
    if (tower) {
        clock(c, w / 2, 81);
        for (const u of [21, w - 26]) box(c, neon, u, 34, 5, 95, 3);
        box(c, '#2b2148', 0, 143, w, 9);
        box(c, '#ffb54b', 0, 143, w, 3);
    }
    const n = Math.floor((w - 30) / 30), dx = (w - 30) / n;
    for (let y = tower ? 166 : 31; y < h - 18; y += 48) {
        for (let i = 0; i < n; i++) {
            const x = 20 + i * dx, lit = rand() > .38;
            const glass = lit ? ramp(c, y, 27, '#ffac57', '#ffec9a') : ramp(c, y, 27, '#171632', '#46528b');
            box(c, '#201634', x - 3, y - 3, dx - 4, 34, 3);
            box(c, glass, x, y, dx - 10, 28, 2);
            box(c, '#382141', x, y + 8, dx - 10, 3);
            box(c, '#36244c', x + dx / 2 - 6, y, 2, 28);
            box(c, '#ffd9d275', x - 3, y + 31, dx - 4, 3);
            if (lit && rand() > .81) {
                const mid = x + dx / 2 - 5;
                disc(c, '#563049', mid, y + 26, 6, 5);
                disc(c, '#563049', mid - 3, y + 21, 1.9, 5.2);
                disc(c, '#563049', mid + 3, y + 21, 1.9, 5.2);
            }
        }
    }
    if (w === 172 && brick) storefront(c, w / 2, 140, left < 720);
    box(c, ramp(c, h - 80, 80, '#12122b00', '#12122bd9'), 0, h - 80, w, 80);
}

function traffic(c, venue, t) {
    box(c, ramp(c, 0, 128, ...venue.ocean), 0, -2, 1440, 132);
    box(c, '#ffa679', 0, -3, 1440, 3);
    for (let x = 0; x < 1440; x += 72) {
        box(c, '#8586ad', x, 20, 34, 3);
        box(c, '#9285b1', x, 58, 34, 3);
        box(c, '#de9e56', x, 98, 70, 2);
    }
    for (let i = 0; i < 7; i++) {
        const x = (i * 484 + t * 119) % 1648 - 132;
        const color = ['#fa9a2c', '#596dc4', '#dd4954'][i % 3];
        box(c, color, x, 8, 67, 16, 6);
        box(c, color, x + 14, -4, 39, 20, 6);
        box(c, '#17213c', x + 18, -1, 31, 10, 3);
        box(c, color, x + 31, -1, 4, 14);
        for (const u of [14, 53]) {
            disc(c, '#111930', x + u, 24, 7);
            disc(c, '#a89ab6', x + u, 24, 3);
        }
        disc(c, color + '42', x + 33, 39, 43, 4);
        disc(c, '#fff1aa53', x + 76, 35, 18, 3);
        glow(c, '#ffe784b7', x + 67, 14, 23);
        box(c, '#fff6a6', x + 60, 12, 7, 4);
    }
}


// The mine uses cut amethysts, hanging lanterns and old trestles deep under the surface.
function crystal(c, x, y, h, tilt, violet = false) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(h / 100, h / 100);
    const deep = violet ? '#7850e6' : '#1cc5df';
    const light = violet ? '#fbacff' : '#75fff7';
    shape(c, deep, -16, 0, -16, -69, 0, -100, 19, -73, 19, 0);
    shape(c, light, -16, -69, 0, -100, 2, -61, -2, 0, -16, 0);
    shape(c, '#f5ffff', -16, -69, 0, -100, 2, -61);
    shape(c, '#06204755', 19, -73, 19, 0, 3, 0);
    shape(c, '#ffffff67', 0, -100, 19, -73, 2, -61);
    box(c, ramp(c, -63, 63, '#18367700', '#162559c9'), -16, -60, 35, 60);
    c.restore();
}

function pendant(c, x, y, r) {
    line(c, '#232045', 2, x, 0, x, y);
    glow(c, '#ff863d7d', x, y, r * 9);
    glow(c, '#ffdf6e91', x, y, r * 3);
    box(c, '#663b44', x - r, y - 1.4 * r, 2 * r, 2.8 * r, 3);
    box(c, '#ffd456', x - .78 * r, y - r, r * 1.56, r * 2, 3);
    disc(c, '#ffffbb', x, y, .45 * r, .9 * r);
    box(c, '#482a3d', x - r * 1.12, y - 1.52 * r, r * 2.24, r * .46, 2);
}

function cavern(c, rand) {
    glow(c, '#26ebcbba', 788, 250, 394);
    for (let i = 0; i < 13; i++) {
        const x = rand() * 1440;
        shape(c, '#96fffc0f', x, 16, x + 20, 0, x + 81, 540, x - 125, 540);
    }
    for (let row = 0; row < 3; row++) {
        c.globalAlpha = .45 + .22 * row;
        for (let i = 0; i < 32; i++) {
            const x = rand() * 1440, width = 32 + rand() * 128;
            const y = 206 + 64 * row + rand() * 193;
            shape(c, ['#296887', '#1d4870', '#202652'][row], x - width, 695, x - width * .27, y + 93,
                x - 14, y + 77, x, y, x + .32 * width, y + 105, x + width, 695);
        }
    }
    c.globalAlpha = .72;
    for (let i = 0; i < 29; i++) {
        const x = rand() * 1440, y = 518 + 100 * rand();
        crystal(c, x, y, 108 + rand() * 160, rand() * .87 - .41, i % 3 === 0);
    }
    c.globalAlpha = 1;
    for (let row = 0; row < 3; row++) {
        let x = -30;
        while (x < 1440) {
            const w = 17 + rand() * 95;
            const y = 40 + (2 - row) * 55 + rand() * 93 + 43 * Math.cos(x * .011);
            shape(c, ['#22436f', '#192850', '#131336'][row], x, 0, x + w, 0, x + .72 * w, y * .72,
                x + .6 * w, y * .76, x + .47 * w, y, x + .2 * w, y * .74);
            x += w * .72;
        }
    }
    for (const [x, y, h] of [[121, 177, 11], [298, 248, 8], [578, 126, 8], [865, 171, 10], [1171, 202, 9], [1332, 139, 12]]) {
        pendant(c, x, y, h);
    }
    for (const [x, y] of [[19, 472], [406, 460], [1078, 460], [1375, 550]]) {
        glow(c, '#6d6cfa52', x, y - 104, 189);
        crystal(c, x, y, 114, -.5);
        crystal(c, x, y, 142, -.18, true);
        crystal(c, x, y, 92, .33);
    }
    c.globalAlpha = .62;
    for (let x = -5; x < 1440; x += 109) {
        box(c, '#291e3f', x, 316, 12, 340);
        line(c, '#31234c', 7, x + 6, 377, x + 57, 327, x + 115, 377);
    }
    box(c, '#19183c', 0, 313, 1440, 14);
    box(c, '#7e6a8c', 0, 313, 1440, 3);
    c.globalAlpha = 1;
    box(c, ramp(c, 315, 351, '#10245900', '#121632d9'), 0, 315, 1440, 371);
}

function mineCarts(c, t) {
    const x = 1500 - ((t * 29 + 532) % 1780);
    for (let i = 0; i < 2; i++) {
        const u = x + 58 * i;
        crystal(c, u + 18, 296, 25, -.36, true);
        crystal(c, u + 27, 296, 21, .29);
        shape(c, '#413055', u, 287, u + 52, 287, u + 45, 307, u + 7, 307);
        box(c, '#89576b', u - 1, 286, 54, 4);
        for (const a of [12, 40]) {
            disc(c, '#171530', u + a, 307, 7);
            disc(c, '#885873', u + a, 307, 3);
        }
    }
    glow(c, '#ffad4a9d', x, 294, 22);
    disc(c, '#ffe99a', x, 294, 4);
    for (let i = 0; i < 88; i++) {
        const u = i * 337 % 1440 + 13 * Math.sin(i + t * .36);
        const v = 170 + i * 103 % 441 + 25 * Math.cos(i * 5 + t * .4);
        const pulse = 1.7 + 1.5 * Math.sin(t * 1.7 + i);
        sparkle(c, '#bdffefce', u, v, pulse);
    }
}

function bolt(c, x, y) {
    disc(c, '#21172f', x, y + 1, 3.4);
    disc(c, '#acb9d1', x, y, 2.4);
    disc(c, '#ffffff9a', x - .7, y - .7, 1.2);
}

function shaft(c, w, h, kind, rand) {
    if (kind === 'wood') {
        box(c, '#603344', 0, 0, w, h);
        for (let x = 1; x < w; x += 22) {
            box(c, '#b46443', x, 3, 20, h - 9);
            box(c, '#f5b455', x, 3, 20, 5);
            line(c, '#753e40', 1.5, x + 1, 15, x + 6, 12, x + 13, 14);
            bolt(c, x + 13, 13);
        }
        box(c, '#da813a', 0, h - 6, w, 3);
        return;
    }
    box(c, ramp(c, 0, h, '#5c4c93', '#3a316c', '#211841'), 0, 0, w, h);
    for (let y = -9; y < h; y += 27) {
        for (let x = -49 * rand(); x < w;) {
            const a = 23 + rand() * 55, b = 21 + rand() * 27, k = rand() * a * .72;
            const y0 = y + rand() * 14;
            shape(c, '#0f123c54', x, y0, x + a, y, x + a + 8, y + b * .7, x + k, y + b, x - 12, y + b * .5);
            shape(c, '#b091ff47', x, y0, x + a, y, x + k, y + b * .4, x - 12, y + b * .5);
            shape(c, '#28205866', x + a, y, x + a + 8, y + b * .7, x + k, y + b * .4);
            x += a + 8;
        }
    }
    if (h >= 100) {
        const a = w / 2, b = h * .72;
        glow(c, '#40bde9a4', a, b - 27, 49);
        crystal(c, a, b, 48, -.51, true);
        crystal(c, a - 3, b, 59, .08);
        crystal(c, a, b, 39, .7, true);
        sparkle(c, '#ffffff', a, b - 50, 5);
    }
    for (let i = 0; i < w / 30; i++) {
        const x = rand() * w;
        const y = 43 + rand() * (h - 23);
        glow(c, '#4b98ef5a', x, y, 42);
        crystal(c, x, y, 17 + rand() * 23, -.43, i % 3 === 0);
        crystal(c, x + 4, y, 12 + rand() * 15, .41, i % 4 === 1);
    }
    box(c, '#2eb4b6', 0, 4, w, 8);
    box(c, '#aaffef', 0, 3, w, 4);
    for (let x = 0; x < w; x += 14) {
        shape(c, '#228db5', x, 11, x + 12, 11, x + 5, 14 + rand() * 11);
    }
}


// The foundry has no continuous floor. Runners can drop through the gaps and
// reach another catwalk while the yellow bands mark the tops of the girders.
function gear(c, x, y, r, a) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    const color = '#533046';
    const count = 18;
    for (let i = 0; i < count; i++) {
        box(c, color, -r * .097, -r, r * .19, r * .2);
        if (i % 3 === 0) box(c, color, -r * .092, -r * .86, r * .184, r * .86);
        c.rotate(Math.PI * 2 / count);
    }
    c.lineWidth = r * .16;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(0, 0, r * .78, 0, 2 * Math.PI);
    c.stroke();
    disc(c, color, 0, 0, r * .31);
    disc(c, '#7b3d45', 0, 0, r * .12);
    c.restore();
}

function foundry(c, rand) {
    glow(c, '#ffd562c9', 672, 411, 323);
    for (let i = 0; i < 13; i++) {
        const x = Math.floor(rand() * 1440), y = 131 + rand() * 280;
        const w = 17 + rand() * 43;
        shape(c, '#54233b82', x - w, 571, x - w * .53, y, x + w * .53, y, x + w, 571);
        for (let j = 0; j < 3; j++) box(c, '#5d213c80', x - w * .6, y + j * 22, w * 1.2, 9);
        for (let j = 0; j < 13; j++) disc(c, '#e6908133', x + j * 10, y - 16 - j * 6, 9 + j * 3);
    }
    for (let x = -26; x < 1440; x += 74) {
        const y = 264 + rand() * 85;
        shape(c, '#70334b91', x, 646, x, y + 42, x + 75, y, x + 75, 646);
        for (let i = 0; i < 5; i++) box(c, '#ffb168ae', x + 8 + i * 13, y + 56, 9, 15);
    }
    box(c, ramp(c, 352, 338, '#86344f00', '#bc493b', '#ff912b'), 0, 352, 1440, 338);
    for (const x of [65, 371, 1031, 1356]) {
        box(c, '#45233e', x, 0, 19, 654);
        box(c, '#985046', x + 14, 0, 3, 647);
        for (let y = 151; y < 690; y += 136) box(c, '#502238', x - 5, y, 29, 17);
    }
    for (const y of [65, 241]) {
        const col = y < 90 ? '#341b36' : '#582539';
        for (let x = -54; x < 1440; x += 80) line(c, col, 6, x, y, x + 40, y + 37, x + 80, y);
        box(c, col, 0, y - 3, 1440, 10);
        box(c, col, 0, y + 32, 1440, 10);
        box(c, '#e98c598c', 0, y - 1, 1440, 2);
    }
    for (const x of [123, 1306]) {
        for (let y = 104; y < 207; y += 12) {
            disc(c, '#3c2036', x, y, 6, 8);
            disc(c, '#803943', x, y, 3, 4);
        }
        box(c, '#482338', x - 18, 194, 36, 24, 6);
        for (let u = -16; u <= 8; u += 13) line(c, '#d47437', 5, x + u, 212, x + u + 8, 201);
        c.strokeStyle = '#401b33';
        c.beginPath();
        c.arc(x, 227, 10, -1.6, 2.92);
        c.stroke();
    }
    // A series of blast furnaces behind the catwalks.
    for (const x of [226, 612, 829, 1214]) {
        glow(c, '#ffc45693', x, 421, 177);
        shape(c, '#6d3040', x - 68, 682, x - 68, 404, x - 29, 346, x - 29, 283,
            x + 29, 283, x + 29, 346, x + 68, 404, x + 68, 682);
        for (const y of [315, 340, 396, 409]) {
            const w = y > 345 ? 73 : 37;
            box(c, '#452238', x - w, y, w * 2, 8);
        }
        box(c, '#ff8b38', x - 34, 442, 68, 263, 29);
        box(c, '#ffda6f', x - 23, 457, 46, 247, 21);
        glow(c, '#ff9137bf', x, 502, 87);
    }
}

function machinery(c, t) {
    gear(c, 459, 345, 83, t * .24);
    gear(c, 355, 313, 40, -t * .48 + .13);
    gear(c, 997, 356, 80, -t * .21);
    for (let i = 0; i < 133; i++) {
        const x = i * 381.7 % 1440 + 13 * Math.sin(t * 1.6 + i);
        const y = 692 - (i * 41.3 + (32 + i % 53) * t) % 575;
        const r = 1.15 + Math.sin(t * 2.1 + i * .73);
        disc(c, '#ffe989ae', x, y, r * .62, r * 1.3);
    }
}

function platform(c, w, h, kind, rand) {
    if (kind === 'pipe') {
        const pipe = c.createLinearGradient(0, 0, w, 0);
        ['#211c33', '#685265', '#bd8281', '#685265', '#241e37'].forEach((v, i) => pipe.addColorStop(i / 4, v));
        box(c, pipe, 0, 0, w, h);
        for (let y = 12; y < h; y += 64) {
            box(c, '#271d31', 0, y, w, 19);
            box(c, '#b19099', 0, y, w, 3);
            box(c, '#5d4c61', 0, y + 3, w, 11);
            bolt(c, 11, y + 8);
            bolt(c, w - 11, y + 8);
        }
        return;
    }
    if (kind === 'furnace') {
        box(c, '#292338', 0, 0, w, h);
        for (let y = 22; y < h; y += 56) {
            box(c, '#53374c', 6, y - 7, w - 12, 50, 7);
            box(c, ramp(c, y, 34, '#cd3b21', '#ffa11f', '#fff066'), 20, y, w - 40, 34, 5);
            for (let x = 26; x < w - 23; x += 13) box(c, '#422139', x, y - 1, 6, 36);
            bolt(c, 13, y + 15);
            bolt(c, w - 13, y + 15);
        }
        return;
    }
    box(c, ramp(c, 0, h, '#9bbbc5', '#39516b', '#24354e'), 0, 0, w, h);
    box(c, '#171728', 0, 0, w, 18);
    for (let x = -14; x < w; x += 23) shape(c, '#ffbc21', x, 15, x + 8, 4, x + 20, 4, x + 12, 15);
    box(c, '#ffdc72', 0, 3, w, 3);
    box(c, '#98c3ce', 0, 17, w, 3);
    box(c, '#1c2035', 0, h - 6, w, 4);
    for (let x = 13; x < w; x += 24) {
        bolt(c, x, h - 10);
        if (rand() > .5) box(c, '#7655489c', x + 5, 21, 3, 8);
    }
}

function lava(c, venue, t) {
    const light = ramp(c, -31, 32, '#ff6b0000', '#ff6b00b6');
    box(c, light, 0, -31, 1440, 32);
    for (let j = 0; j < 3; j++) {
        const path = [0, 132];
        for (let x = 0; x <= 1440; x += 8)
            path.push(x, -6 + j * 6 + 4 * Math.sin(x * .046 + t * 1.4) + 2 * Math.sin(x * .12 + t + j * .3));
        shape(c, j === 0 ? '#fff29f' : j === 1 ? '#ffb92c' : ramp(c, 0, 129, ...venue.ocean.slice(1)), ...path, 1440, 132);
    }
    for (let i = 0; i < 90; i++) {
        const x = (137.6 * i + t * 12) % 1440, y = 16 + (i * 71) % 121;
        const r = 7 + 4 * Math.sin(i - 2 * t);
        disc(c, i % 3 ? '#ffcb377a' : '#ac181d90', x, y, r * 2, r * .36);
        if (i % 6 === 0) {
            disc(c, '#ffbf24', x, 2, r, r);
            disc(c, '#fff399', x - r * .3, 2 - r * .43, .37 * r, .23 * r);
        }
    }
}
