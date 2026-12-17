// The side-view cast is drawn in world pixels, relative to each bunny's feet.
// Every pose and effect is cosmetic. Only SideGame determines motion and hits.
import { furOf } from '../fx/furs.js';

const ink = '#14223e';
const gold = '#ffcb35';
const tau = Math.PI * 2;
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const paths = new Map();

// All cached paths are fixed silhouettes. Moving parts use canvas transforms.
function art(c, d, fill, width = 0, stroke = ink) {
    if (!paths.has(d)) paths.set(d, new Path2D(d));
    const shape = paths.get(d);
    if (fill) {
        c.fillStyle = fill;
        c.fill(shape);
    }
    if (width) {
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.stroke(shape);
    }
}

function oval(c, x, y, w, h, color, outline = 0, tilt = 0) {
    c.beginPath();
    c.ellipse(x, y, w, h, tilt, 0, tau);
    c.fillStyle = color;
    c.fill();
    if (outline) {
        c.strokeStyle = ink;
        c.lineWidth = outline;
        c.stroke();
    }
}

function gloss(c, y, h, base, shade) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, base);
    g.addColorStop(.57, base);
    g.addColorStop(1, shade);
    return g;
}

function star(c, x, y, r, color, edge = false) {
    c.save();
    c.translate(x, y);
    c.scale(r / 10, r / 10);
    art(c, 'M0-10 3-4 10-3 5 2 6 9 0 6-6 9-5 2-10-3-3-4Z', color, edge ? 2 : 0);
    c.restore();
}

function leaves(c) {
    art(c, 'M-10 0Q-25-3-28-14Q-20-17-12-8Q-15-17-8-20Q-2-17-5-7Q3-16 8-11Q8-3-6 1Z', '#7ccb39', 3);
    art(c, 'M-20-10-10-3M-9-13-8-6', null, 2.6, '#d4f677');
}

/** A vegetable in flight or an icon. Zero radians faces right. */
export function paintItem(c, kind, x, y, size, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(size / 60, size / 60);
    c.lineJoin = c.lineCap = 'round';
    if (kind === 'beet') {
        c.rotate(.74);
        c.translate(3, -1);
        c.save();
        c.translate(-3, -7);
        leaves(c);
        c.restore();
        art(c, 'M0-9Q3-24 13-21', null, 3.5);
        star(c, 17, -19, 9.5, '#ffe54e', true);
        art(c, 'M-2-13C-29-13-27 12-14 17Q-5 21-1 27Q2 21 9 19C30 10 21-15-2-13Z', gloss(c, -14, 33, '#f14d90', '#a8165a'), 3.3);
        art(c, 'M-15 2Q-13-6-4-6', null, 4, '#ffd2e6');
        art(c, 'M1 15Q12 11 15 3', null, 3, '#841755');
    } else if (kind === 'cabbage' || kind === 'leaf') {
        c.rotate(.78);
        if (kind !== 'leaf') {
            art(c, 'M-22 8Q-29-6-17-14Q-12-27 1-23Q13-27 19-16Q27-12 22 7Z', '#abe947', 3.3);
            art(c, 'M-16-14Q-6-15 3 2M17-16Q8-14 5-9', null, 2.8, '#428e40');
            art(c, 'M-11-17Q-7-21-2-19', null, 3.7, '#fffda7');
            art(c, 'M3 23Q-23 23-26 3Q-28-12-17-6Q4-8 9 20Z', '#77dc43', 3.3);
            art(c, 'M-19 0Q-10 2-2 17L-8 10-16 9', null, 3, '#cafe85');
        }
        art(c, 'M-5 23Q-7 6 9-2Q12-10 21-7Q31-7 24 11Q16 26-5 23Z', '#42bc5f', 3.3);
        art(c, 'M0 18Q10 7 19 3M12 7V2M6 13H14', null, 2.7, '#b8ff70');
    } else if (kind === 'drill') {
        art(c, 'M-17-7-26-16Q-15-19-9-10Q-3-23 2-19L-5-6Z', '#97df3f', 3);
        art(c, 'M-21-10Q-31 0-21 11L0 14V-14Z', gloss(c, -12, 24, '#ffd42f', '#df5c18'), 3.4);
        art(c, 'M-20-6V4M-12-7V5', null, 3);
        art(c, 'M-6-15Q-11 0-6 15Q11 14 29 0Q12-12-6-15Z', gloss(c, -15, 30, '#ccf1ff', '#48618f'), 3.4);
        art(c, 'M-5-14Q9-6 1 13M7-10Q18-6 13 9', null, 3.3, '#314574');
        art(c, 'M-1-9 4-6M11-7 14-5', null, 3, 'white');
    } else {
        c.save();
        c.translate(-12, -9);
        c.rotate(-.8);
        c.scale(.82, .82);
        leaves(c);
        c.restore();
        art(c, 'M-15-12Q-28-2-17 11Q-6 20 26 3Q32 0 25-4Q-4-17-15-12Z', gloss(c, -12, 23, '#ff9626', '#e44515'), 3.4);
        art(c, 'M-15-5Q-10-10-3-7', null, 4, '#ffed97');
        art(c, 'M-10 11-9 5M3-9 2-4M11 7 11 3', null, 2.8, '#b34b10');
    }
    c.restore();
}

// Each ear pivots at the root and bends back separately from the face.
function ear(c, x, tilt, fur, far) {
    c.save();
    c.translate(x, -6);
    c.rotate(tilt);
    art(c, 'M-4 0C-6-7-9-24-1-25C5-27 7-14 3 0Z', far ? fur.shade : fur.fur, 2.15);
    art(c, 'M-2-4Q-6-20-1-21Q2-21 1-5Z', fur.inner);
    c.restore();
}

function hat(c, key, color) {
    if (key === 'crown' || key === 'party') {
        art(c, 'M-12-8-15-19-6-14 0-22 6-14 15-19 12-8Z', gloss(c, -20, 15, '#ffe062', '#db7405'), 2.2);
        oval(c, 0, -13, 2.5, 3, color, 1);
    } else if (key === 'pirate' || key === 'cowboy' || key === 'tophat') {
        art(c, 'M-12-8-11-20Q0-24 11-20L13-8Z', key === 'cowboy' ? '#b76532' : '#283451', 2);
        art(c, 'M-10-13 11-14', null, 3, color);
        art(c, 'M-19-10Q-3-7 19-11', null, 4);
        star(c, 3, -14, 4, '#ffe569');
    } else if (key === 'bandana' || key === 'mohawk' || key === 'horns') {
        if (key === 'mohawk') art(c, 'M-11-10-14-19-7-17-6-24 1-18 6-23 9-12Z', '#ff538c', 2);
        if (key === 'horns') art(c, 'M-12-10Q-17-14-14-22L-5-11M9-11 12-22Q17-17 14-10', '#ff554b', 2);
        art(c, 'M-16-6Q-5-11 15-9', null, 7.5);
        art(c, 'M-16-6Q-5-11 15-9', null, 4.5, color);
    } else {
        const base = { chef: '#fff7ed', carrot: '#ff941e', astronaut: '#defaff', viking: '#969aba' }[key] || color;
        if (key === 'viking') art(c, 'M-10-10Q-24-10-22-21L-10-16M10-10Q24-10 22-21L10-16', '#fff2c2', 2);
        art(c, key === 'beret' ? 'M-16-4Q-25-14-12-16Q14-23 16-9Z'
            : key === 'chef' ? 'M-16-5Q-25-18-14-18Q-9-25-1-20Q14-24 15-10Z'
            : 'M-17-4Q-19-15-6-17Q11-21 16-9Z', base, 2.2);
        art(c, 'M-13-11Q-11-14-4-15', null, 2.4, '#ffffff87');
        art(c, key === 'cap' ? 'M-17-5Q4-12 21-9' : 'M-17-5Q4-12 16-9', null, 5);
        art(c, 'M-17-5Q4-12 16-9', null, 2, base);
        star(c, 6, -13, 4.2, '#fff4af');
    }
}

function face(c, fur, look, blink, charging, hit) {
    art(c, 'M-15-6Q-8-16 7-12Q15-10 16-2Q23 3 15 10Q8 15-3 13Q-18 12-17 2Z', gloss(c, -8, 22, fur.fur, fur.shade), 2.4);
    if (fur.pattern === 'spots') oval(c, -5, .5, 6, 6.5, fur.ink);
    if (fur.pattern === 'tiger' || fur.pattern === 'zebra') art(c, 'M-15-4-9-3-15-1M-16 2-10 3-15 5Z', fur.ink);
    if (fur.pattern === 'galaxy' || fur.pattern === 'lava') star(c, -11, -1, 3.2, fur.ink);
    if (fur.pattern === 'rainbow') {
        for (const [i, color] of ['#ff6593', '#ffbc3d', '#87dc82', '#42a9ff'].entries()) {
            oval(c, -12, -3 + i * 2.5, 3, 1.4, color);
        }
    }

    oval(c, 6, 7, 11.6, 5.2, '#fff8ec');
    oval(c, -9, 5, 3.7, 2.1, look === 'blush' ? '#fa4b70' : '#f18b9fcc');
    for (const x of [-3, 12]) {
        if (hit) {
            art(c, x < 0 ? 'M-6-2-2 0-6 2' : 'M14-3 10-1 14 1', null, 2.2);
        } else if (blink) {
            art(c, x < 0 ? 'M-6 1-1 1' : 'M10 0 14 0', null, 2);
        } else {
            const y = x < 0 ? 0 : -1;
            oval(c, x, y, x < 0 ? 3.8 : 3.1, 5, '#fff6e6');
            oval(c, x + .4, y, x < 0 ? 3 : 2.5, 4.65, look === 'lasers' ? '#ef334e' : '#281a2c');
            oval(c, x - .5, y - 2, 1.12, 1.46, 'white');
        }
    }
    if (charging) art(c, 'M-8-5 0-2M9-3 15-6', null, 2.5);
    if (look === 'glasses' || look === 'sunglasses' || look === 'goggles' || look === 'monocle' || look === 'eyepatch') {
        const glass = look === 'sunglasses' || look === 'eyepatch' ? ink : '#32beed29';
        oval(c, -3, .5, 6.1, 5.6, glass, 1.6);
        if (look !== 'monocle' && look !== 'eyepatch') {
            oval(c, 12, 0, 5.1, 5.4, glass, 1.6);
            art(c, 'M3 0H7', null, 1.8);
        }
        art(c, 'M-6-1-4-3', null, 1.4, '#ffffffcc');
    } else if (look === 'scar' || look === 'warpaint') {
        art(c, 'M-14 3-9 5M-15 6-10 8', null, 2, look === 'scar' ? '#c64258' : '#375346');
    }
    if (hit) oval(c, 6, 9, 2.5, 2.7, ink);
    else art(c, 'M1 7Q5 11 7 6Q10 10 13 6', null, 1.35);
    if (look === 'mustache') art(c, 'M7 6Q-3 4-5 10Q2 12 7 8Q13 11 17 8Q14 5 7 6Z', '#5a3723');
    art(c, 'M4 4Q6 1 10 3Q10 5 7 6Q4 6 4 4Z', '#f35c7c', 1);
}

function drawBunny(c, b, game, look, t, hit) {
    const color = game.teams[b.team].color;
    const fur = furOf(look.fur);
    const aiming = game.phase === 'aim' && game.active === b;
    const charging = aiming && game.charging;
    const speed = clamp(Math.abs(b.vx) / 74, 0, 1);
    const walking = b.grounded && speed > .1;
    const stride = walking ? Math.sin(t * 19) * speed : 0;
    const breath = Math.sin(t * 3);
    const hop = b.grounded ? Math.abs(stride) * 3 : 0;
    const lean = hit ? -.34 : charging ? -.06 : Math.sign(b.vx) * b.facing * speed * .14;
    const bob = breath * .78 - hop + (charging ? 2 : 0);

    c.save();
    c.translate(b.x, b.y);
    c.scale(b.facing, 1);
    if (b.grounded) oval(c, 0, 0, 20, 3.8, '#17223860');
    c.rotate(lean);
    // Opposed feet, cotton tail, coat and bib.
    for (const sign of [-1, 1]) {
        const stretch = b.grounded ? stride : .9;
        oval(c, sign * (7 + stretch * 5), -3 - Math.max(0, sign * stride) * 4 - hop * .5,
            7, 4, sign === 1 ? fur.belly : fur.shade, 2, b.grounded ? 0 : sign * -.36);
    }
    c.translate(0, bob);
    oval(c, -14, -11 + breath, 6, 5.7, '#fff9f3', 2);
    oval(c, -1, -13, 12, 11.6, fur.shade, 2.4);
    oval(c, 3, -12, 7, 8, fur.belly);

    // Flowing scarf, clipped behind the chin.
    c.save();
    c.translate(-11, -20);
    c.rotate(Math.sin(t * 6) * .11 + speed * .28);
    art(c, 'M1-2Q-8-5-14-1L-23-2-19 2-22 8Q-15 9-9 6L1 5Z', color, 2);
    art(c, 'M-16 1Q-9 2-7 0', null, 2, '#ffffff61');
    c.restore();
    art(c, 'M-13-22Q-3-17 10-22Q15-20 11-15Q0-10-13-15Q-16-18-13-22Z', color, 2);
    art(c, 'M-11-18Q-6-15-1-16', null, 1.7, '#ffffff70');

    // At steep angles the bunny holds the vegetable out to one side to keep the face visible.
    const angle = game.angle * Math.PI / 180;
    if (aiming) {
        oval(c, 12, -14 - Math.sin(angle) * 4, 9.5, 4.5, fur.shade, 2, -angle * .49);
    }

    c.save();
    c.translate(0, -30 + Math.abs(stride) * .8);
    c.rotate((aiming ? -game.angle * .0024 : .03 * breath) + (hit ? -.08 : 0));
    const flick = Math.sin(t * 5) * .07 - .48 * speed + clamp(b.vy * .00068, -.23, .23);
    ear(c, 4, .26 + flick * .63, fur, true);
    ear(c, -6, -.41 + flick, fur, false);
    face(c, fur, look.face, t % 3.75 < .125, charging, hit);
    hat(c, look.outfit, color);
    c.restore();

    if (aiming) {
        const lift = Math.sin(angle);
        const size = charging ? 32 + game.power * 4 : 31;
        paintItem(c, game.weapon, 25 + Math.cos(angle) * 3, -15 - lift * 12, size, -angle - lean);
        oval(c, 17 + Math.cos(angle), -13 - lift * 6, 5.8, 5, fur.belly, 1.9);
    }
    oval(c, aiming ? -5 : -8 - stride * 3, aiming ? -10 : -11, 5.3, 4.4, fur.fur, 1.9, -.31 + stride * .33);
    c.restore();
}

function trajectory(c, game, t) {
    const dots = game.preview();
    const last = dots.at(-1);
    if (!last) return;
    const warm = game.charging;
    const color = warm ? '#ffde52' : '#fffdf1';
    // Draw the prediction behind the characters, leaving the landing mark hollow.
    for (let i = 1; i < dots.length - 1; i++) {
        const p = dots[i];
        const radius = 3.46 + .7 * Math.cos(i * .6 - t * 7);
        oval(c, p.x, p.y, radius, radius, color, 1.9);
    }
    return last;
}

function landing(c, point, t, color) {
    c.save();
    c.translate(point.x, point.y);
    c.scale(1 + .055 * Math.sin(t * 6), 1 + .055 * Math.sin(t * 6));
    for (const [width, stroke] of [[5, ink], [2.4, color]]) {
        c.beginPath();
        c.arc(0, 0, 10, 0, tau);
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.stroke();
        art(c, 'M-15 0H-7M15 0H7M0-15V-7M0 15V7', null, width, stroke);
    }
    c.restore();
}

const display = '"Lilita One", "Arial Black", sans-serif';
function drawTag(c, b, color, active, tags, t, left, right) {
    if (b.x < left || b.x > right) return;
    c.font = '17px ' + display;
    const textWidth = Math.min(93, c.measureText(b.name).width);
    const life = String(Math.ceil(b.hp));
    const width = Math.ceil(textWidth + c.measureText(life).width + 39);
    const x = clamp(b.x - width / 2, left + 8, right - 8 - width);
    let y = b.y - (active ? 111 : 100);
    // The active bunny keeps its tag nearest its head. Other names stack above it.
    while (tags.some(r => x < r.x + r.width + 3 && x + width + 3 > r.x && Math.abs(y - r.y) < 33)) y -= 33;
    tags.push({ x, y, width });
    c.save();
    c.translate(x, y);
    c.fillStyle = '#101f3bf5';
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(0, 0, width, 27, 11);
    c.fill();
    c.stroke();
    c.lineWidth = 2.6;
    c.strokeStyle = color;
    c.beginPath();
    c.roundRect(1, 1, width - 2, 24, 10);
    c.stroke();
    c.textAlign = 'left';
    c.fillStyle = '#fff';
    c.fillText(b.name, 9, 19, textWidth);
    c.textAlign = 'right';
    c.fillStyle = b.hp < 32 ? '#ffab9c' : '#fff';
    c.fillText(life, width - 8, 19);
    c.translate(textWidth + 20, 14);
    art(c, 'M0-3C-6-10-11-1 0 6C11-1 6-10 0-3Z', '#ff5f79');
    c.restore();
    if (active) {
        c.save();
        c.translate(b.x, y + 34 + Math.sin(t * 6) * 2);
        art(c, 'M-10-3H10L0 8Z', gold, 2.6);
        c.restore();
    }
}

function ring(c, x, y, radius, width, color) {
    c.beginPath();
    c.arc(x, y, radius, 0, tau);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
}

function burst(c, e, steady, space) {
    const age = e.age;
    const splash = e.type === 'splash';
    const blast = e.type === 'blast';
    const jump = e.type === 'jump';
    const r = e.r ?? (splash ? 57 : 24);
    const y = e.y + (jump ? 19 : 0);
    c.save();
    c.translate(e.x, y);
    const p = Math.min(1, age / .43);
    if (blast && p < 1) {
        const radius = r * (1 - (1 - p) ** 3);
        c.globalAlpha = (1 - p) * (steady ? .5 : 1);
        ring(c, 0, 0, radius, 7 * (1 - p), '#fff4bd');
        if (!steady) {
            c.save();
            c.scale(radius / 51, radius / 51);
            art(c, 'M-17-20-23-44-3-31 13-55 16-23 42-32 31-10 56-3 28 8 42 32 14 27 9 44-3 26-21 45-18 25-43 27-32 7-56-1-26-10-47-33Z', '#ff8b21', 3.2);
            c.scale(.69, .69);
            art(c, 'M-25-6-38-27-6-20 1-51 15-24 43-34 25-7 54-12 30 9 46 20 12 26 1 43-11 19-43 35-26 8-54-3Z', '#fff9ae');
            c.restore();
        }
    }
    const count = steady ? 4 : blast ? 20 : splash ? 13 : 7;
    for (let i = 0; i < count; ++i) {
        const progress = age / (.45 + (i * 13 % 8) * .06);
        if (progress >= 1) continue;
        const a = i * 2.4 + e.x;
        const distance = r * (.6 + (i % 7) * .14) * (steady ? .42 : 1);
        const speed = 1 - (1 - progress) ** 3;
        const x = Math.cos(a) * distance * speed;
        const h = Math.sin(a) * distance;
        const y = splash ? -(Math.abs(h) + 35) * Math.sin(progress * Math.PI)
            : (blast ? h * speed : -Math.abs(h) * speed) - progress * (blast ? 29 : 14);
        const size = r * (.1 + i % 4 * .04) * (1 - progress);
        c.globalAlpha = Math.min(1, 2 * (1 - progress));
        if (splash && space) {
            star(c, x, -(Math.abs(h) + 35) * speed, size, i % 2 ? '#9ef5ff' : '#edacff', true);
        } else if (splash) {
            oval(c, x, y, size * .72, size * 1.7, i % 2 ? '#faffff' : '#67ebfa', 0, x * .014);
        } else if (blast && i % 3 === 0) {
            star(c, x * 1.18, y + progress * progress * 96, size * .95, gold, true);
        } else {
            oval(c, x, y, size, size, i % 3 ? '#fffae5' : '#e8b682');
        }
    }
    c.restore();
}

function damage(c, e, steady) {
    const p = e.age;
    c.save();
    c.translate(e.x, e.y - 44 - (steady ? 0 : 90 * Math.sqrt(p)));
    const scale = steady ? 1 : Math.min(1.3, .7 + p * 6, 1 + .3 * Math.exp(-Math.max(0, p - .1) * 11));
    c.scale(scale, scale);
    c.globalAlpha = clamp((1 - p) * 5, 0, 1);
    c.textAlign = 'center';
    c.font = '31px ' + display;
    c.lineWidth = 6;
    c.strokeStyle = '#511f30';
    c.fillStyle = '#ffe290';
    const label = '−' + e.amount;
    c.strokeText(label, 0, 0);
    c.fillText(label, 0, 0);
    c.restore();
}

const styles = [
    { fur: 'snow', outfit: 'helmet' },
    { fur: 'caramel', outfit: 'beret' },
    { fur: 'mint', outfit: 'cap' },
    { fur: 'pink', outfit: 'bandana' },
];

export class SideCast {
    constructor(game, look = {}) {
        this.game = game;
        this.look = look || {};
        this.effects = [];
        this.trails = new Map();
    }

    event(e) {
        if (['blast', 'splash', 'damage', 'jump', 'launch'].includes(e.type)) {
            this.effects.push({ ...e, age: 0 });
        }
    }

    flying(c, time, steady) {
        const shots = this.game.shots;
        for (const shot of this.trails.keys()) {
            if (!shots.includes(shot)) this.trails.delete(shot);
        }
        for (const shot of shots) {
            // A steep throw can rise far above the sky. Track it at the top edge
            // until the vegetable returns so a long flight never looks stalled.
            if (shot.y < 80) {
                this.trails.delete(shot);
                c.save();
                c.translate(clamp(shot.x, 23, 1417), 164);
                art(c, 'M-10-19 0-30 10-19Z', gold, 2.2);
                oval(c, 0, 0, 18, 18, '#162944eb', 2);
                paintItem(c, shot.kind, 0, 0, 32, -.75);
                c.restore();
                continue;
            }
            if (!steady) {
                if (!this.trails.has(shot)) this.trails.set(shot, []);
                const tail = this.trails.get(shot);
                const prev = tail.at(-1);
                if (!prev || Math.hypot(prev.x - shot.x, prev.y - shot.y) >= 7) {
                    tail.push({ x: shot.x, y: shot.y });
                    if (tail.length > 10) tail.shift();
                }
                for (const [i, p] of tail.entries()) {
                    const r = 1.2 + i * .48;
                    oval(c, p.x, p.y, r, r, '#fff3d4aa');
                }
            }
            const tumble = ['beet', 'cabbage', 'leaf'].includes(shot.kind);
            const angle = tumble && !steady ? time * 9 : Math.atan2(shot.vy, shot.vx);
            paintItem(c, shot.kind, shot.x, shot.y, shot.kind === 'leaf' ? 23 : 38, angle);
        }
    }

    draw(c, time, dt, steady = false, left = 0, right = 1440) {
        const game = this.game;
        const t = steady ? 0 : time;
        const aiming = game.phase === 'aim' ? game.active : null;
        const alive = game.bunnies.filter(b => b.hp > 0);
        // Keep the active bunny in front when two players occupy the same spot.
        if (aiming) alive.sort((a, b) => Number(a === aiming) - Number(b === aiming));
        c.save();
        c.lineCap = c.lineJoin = 'round';
        const target = aiming && trajectory(c, game, t);
        for (const b of alive) {
            const look = game.online ? game.teams[b.team] : b.team === 0 ? this.look : styles[b.team % styles.length];
            const hit = this.effects.some(e => e.id === b.id && e.type === 'damage' && e.age < .4);
            drawBunny(c, b, game, look, t + b.id * 1.62, hit);
        }
        if (target) landing(c, target, t, game.charging ? gold : '#fffdf1');
        for (const e of this.effects) {
            e.age += dt;
            if (e.type !== 'damage') burst(c, e, steady, game.inOrbit);
        }
        const tags = [];
        for (const b of alive.reverse()) drawTag(c, b, game.teams[b.team].color, b === aiming, tags, t, left, right);
        this.flying(c, t, steady);
        for (const e of this.effects) {
            if (e.type === 'damage') damage(c, e, steady);
        }
        this.effects = this.effects.filter(e => e.age < 1);
        c.restore();
    }
}
