// Burg Zottelstein. Distant turrets and the village recede into blue haze.
// All the near masonry, banners and gatehouses are part of the damage mask.
import { box, ramp, disc, glow, line, shape } from './ink.js';

function cloud(c, x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = ramp(c, -56, 70, '#fffdee', '#fffef9', '#bde7f5');
    c.beginPath();
    c.moveTo(-145, 0);
    c.bezierCurveTo(-128, -7, -113, -4, -102, -7);
    c.bezierCurveTo(-98, -19, -86, -23, -73, -20);
    c.bezierCurveTo(-72, -43, -46, -52, -26, -42);
    c.bezierCurveTo(-4, -84, 55, -65, 53, -26);
    c.bezierCurveTo(86, -33, 79, -8, 92, -9);
    c.quadraticCurveTo(133, -5, 147, 1);
    c.bezierCurveTo(83, 4, -55, 10, -145, 0);
    c.fill();
    disc(c, '#f2feffb3', -80, 11, 55, 2);
    disc(c, '#f2feffb3', 53, 7, 37, 1.5);
    c.restore();
}

// Peaks are modelled in two planes, lit from the left.
function mountain(c, x, y, w) {
    c.save();
    c.translate(x,y);
    c.scale(w / 210,w / 210);
    shape(c, '#91c7de', -210,237, -45,54, -25,42, 0,0, 60,68, 96,88, 210,237);
    shape(c, '#79a7cf', 0,0, 60,68, 96,88, 210,237, 40,237, 56,169, 16,112, 29,91, 4,52);
    shape(c, '#eaffff', -79,92, -45,54, -25,42, 0,0, 60,68, 37,53, 20,63, 2,42, -44,92, -39,69);
    shape(c, '#beebf4', 0,0, 60,68, 37,53, 20,63, 2,42);
    c.restore();
}

function turret(c, x, y, r) {
    const base = y + r * 2.5;
    box(c, '#ffe4be', x - r * .8, base, 1.6 * r, 393 - base);
    box(c, '#c6b7b9', x + .24 * r, base, r * .56, 393 - base);
    box(c, '#a08faa', x - .8 * r, base, r * 1.6, 6);
    for (const dx of [-.47, 0, .47]) box(c, '#756a91', x + dx * r - 2, base + 14, 4, 12, 2);
    shape(c, '#485f9a', x, y, x + r,base, x - r,base);
    shape(c, '#779bda', x, y, x + .22 * r,base, x - .84 * r,base);
    line(c, '#a9dbff', 2, x, y + 6, x - r * .84, base);
    box(c, '#fff2b0', x - .67 * r, base - .91 * r, 1.34 * r, 2);
    box(c, '#53568a', x - 1, y - 16, 2, 20);
    disc(c, '#ffc640', x, y, 3.5);
}

function keep(c) {
    turret(c, 674, 203, 21);
    turret(c, 762, 188, 19);
    turret(c, 720, 140, 27);
    box(c, '#f5d6b7', 641, 275, 158, 89);
    shape(c, '#5c6eaa', 634,275, 663,254, 778,254, 807,275);
    for (let x = 660; x < 798; x += 15) box(c, '#736993', x, 280, 5, 13, 2);
    turret(c, 633, 234, 17);
    turret(c, 807, 234, 17);
    for (const x of [683,757]) turret(c, x, 233, 15);
    box(c, '#ffe3bd', 626, 303, 188, 60);
    for (let x = 626; x < 812; x += 18) box(c, '#ffe3bd', x, 294, 10, 12);
    box(c, '#99839c', 626, 310, 188, 4);
    box(c, '#92819a', 705, 305, 30, 43, 14);
    box(c, '#595781', 709, 309, 22, 43, 11);
    for (const x of [652,775]) shape(c, '#d8626b', x,314, x+12,314, x+12,332, x+6,339, x,332);
    // Stony bluff, grass on top and a golden path winding down from the gate.
    shape(c, '#578a9d', 481,513, 618,338, 823,338, 968,513);
    for (let i = 0; i < 9; i++) {
        const x = 618 + i * 23;
        shape(c, i % 2 ? '#749aa5' : '#81acaf', x,340, x+22,340, x+41,428, x+9,394);
    }
    disc(c, '#649d87', 720, 345, 122, 13);
    disc(c, '#b3d275', 720, 340, 119, 8);
    shape(c, '#f8db97', 709,333, 731,333, 705,351, 756,367, 666,353);
}

function village(c, x, y, w) {
    const h = w * .81;
    box(c, '#ffdb99', x, y, w, h);
    box(c, '#ba8680', x + w * .71, y, w * .29, h);
    box(c, '#8a6c76', x + w * .15, y + 5, w * .2, h * .33);
    box(c, '#8a6c76', x + w * .5, y + h * .42, w * .16, h * .58);
    box(c, '#bc8572', x + w * .8, y - h * .8, 4, h * .8);
    shape(c, '#de6350', x - 4,y + 1, x + w * .2,y - h * .74, x + w * .78,y - h * .74, x + w + 4,y + 1);
    shape(c, '#a24653', x + w * .55,y + 1, x + w * .78,y - h * .74, x + w + 4,y + 1);
}

export function sky(c, rand) {
    glow(c, '#fffbdccf', 352, 166, 241);
    disc(c, '#fffdda', 352, 166, 52);
    for (const [x, y, size] of [[109,153,1.3],[353,206,.73],[558,114,.75],[907,192,1.14],[1164,124,.58],[1414,202,1.66]]) {
        cloud(c,x,y,size);
    }
    for (const peak of [[45,233,229],[457,248,179],[1011,241,207],[1356,215,247]]) mountain(c,...peak);
    box(c, ramp(c, 214, 230, '#ffefc600', '#cff5fab8', '#98d6eb'), 0, 214, 1440, 468);
    for (let x = 0; x < 1640; x += 203) disc(c, '#6ab8b7', x, 461 + rand() * 48, 233, 142);
    keep(c);
    // Separate the warm walls of the keep from the playable stone.
    box(c, ramp(c, 84, 337, '#d7f0ff00', '#cbf3f53d', '#a5dcdf96'), 0, 84, 1440, 337);
    for (let x = -6; x < 1480; x += 11) {
        const floor = 378 - 27 * Math.sin(x * .0076) + rand() * 19;
        const h = 16 + 28 * rand();
        shape(c, '#549c9e', x - 10,floor + 30, x,floor - h, x + 12,floor + 30);
    }
    disc(c, '#87c572', 762, 527, 1060, 155);
    for (let x = -15; x < 1440; x += 39) {
        const y = 385 + 25 * Math.sin(x * .014) + rand() * 10;
        if (x < 582 || x > 832) village(c,x,y,23 + 16 * rand());
    }
    // A mill with moving sails above the village.
    shape(c, '#fff4cc', 375,387, 384,318, 405,318, 415,387);
    shape(c, '#b77778', 398,318, 405,318, 415,387, 401,387);
    shape(c, '#df6155', 378,323, 394,301, 411,323);
    for (let x = -5; x < 1470; x += 15) {
        const y = 453 + 31 * Math.cos(x * .021);
        const size = 14 + 31 * rand();
        disc(c, '#418f79', x, y, size, size * 1.4);
        disc(c, '#81c45d', x - 4, y - 14, size * .89, size * .89);
    }
    // Reflections from the distant shore beneath the open drawbridge.
    box(c, ramp(c, 267, 415, '#eafcff00', '#89c2c693', '#2a7b94', '#175173'), 0, 267, 1440, 415);
    for (let i = 0; i < 145; ++i) {
        const x = rand() * 1440, y = 520 + rand() * 161;
        disc(c, '#7ce5ed26',x,y,4 + rand()*37,1 + rand() * 1.8);
    }
}


// The near flags and drawbridge chains break away if either anchor is blasted.
function pennant(c, x, y, scale, t, red) {
    c.save();
    c.translate(x,y);
    c.scale(scale,Math.abs(scale));
    line(c, '#533044', 5, 0,0, 0,-91);
    line(c, '#ffb840', 2, -1,0, -1,-91);
    disc(c, '#a46035', 0,-92,6);
    disc(c, '#ffde5d', 0,-94,5);
    const lift = 5 * Math.sin(t * 3);
    const flag = new Path2D();
    flag.moveTo(2,-84);
    flag.bezierCurveTo(25,-96 + lift, 31,-68, 61,-80 - lift);
    flag.lineTo(48,-62 - lift);
    flag.lineTo(61,-47 - lift);
    flag.bezierCurveTo(31,-35, 25,-63 + lift, 2,-51);
    flag.closePath();
    c.fillStyle = red ? '#e42d4a' : '#1a6ad8';
    c.fill(flag);
    c.strokeStyle = '#ffdb66';
    c.stroke(flag);
    shape(c, '#ffdf6e', 14,-69, 21,-79, 28,-67, 21,-58);
    c.restore();
}

export function motion(c, t, land) {
    c.save();
    c.translate(394,328);
    c.rotate(t * .42 + .48);
    for (let i = 0; i < 4; i++) {
        line(c, '#795565', 3, 0,0, 0,-47);
        box(c, '#ba8660', 0,-46, 11,33);
        box(c, '#ffe7b0', 1,-45, 9,30);
        for (let j = 0; j < 4; j++) box(c, '#cd936f', 1,-40 + j * 7, 9,1);
        c.rotate(Math.PI / 2);
    }
    disc(c, '#714458', 0,0,5);
    c.restore();
    pennant(c,720,140,.42,t,true);
    for (const sign of [-1,1]) {
        const x = 720 + sign * 672;
        if (!land || land.solid(x,319)) pennant(c,x,322,-sign,t,sign < 0);
        const start = 720 + sign * 125, end = 720 + sign * 44;
        if (land && (!land.solid(start,389) || !land.solid(end,445))) continue;
        line(c, '#3c3a55', 6, start,389, end,445);
        for (let i = 1; i <= 8; i++) disc(c,'#f3bf6e',start - sign * 9 * i,389 + 6.2 * i,2);
    }
    for (let i = 0; i < 5; i++) {
        const x = (t * 29 + 1020 + 29 * i) % 1580 - 70;
        const y = 201 + 16 * Math.sin(i * 5 + t * .57);
        const flap = 6 * Math.sin(4 * t + i);
        line(c, '#48658c', 2, x-8,y+flap, x,y+2, x+8,y+flap);
    }
}


// Mortar, bevels and split faces are baked only once, then cut with the same
// 1-pixel mask that the simulation uses for the rabbits and shells.
function masonry(c, w, h, rand) {
    box(c, ramp(c,0,h,'#75677c','#443856'), 0,0,w,h);
    for (let y = 0; y < h; y += 22) {
        for (let x = -(y % 44); x < w; x += 44) {
            const color = ['#b2a1a0','#a29799','#bbaaa3','#c0aba0','#afa09b'][Math.floor(rand()*5)];
            box(c,color,x+1,y+1,42,20,3);
            box(c,'#ffecbb9e',x+2,y+1,40,3,1);
            shape(c,'#6655746e',x+1,y+19, x+39,y+17, x+43,y+3, x+43,y+20, x+2,y+21);
            if (rand() > .5) box(c,'#735d7244',x+5+rand()*19,y+6+rand()*8,8,3,2);
        }
    }
    box(c,ramp(c,0,h,'#97668900','#66537b3d','#232646a8'),0,0,w,h);
    box(c,'#362a5057',w-19,0,19,h);
    box(c,'#ffddac3b',0,0,12,h);
}

function slit(c, x, y) {
    box(c,'#ecd0a8',x-11,y-4,22,44,10);
    box(c,'#43364f',x-9,y,18,40,8);
    box(c,ramp(c,y,35,'#d26017','#ffdc56','#fff3b3'),x-4,y+6,8,30,4);
    glow(c,'#ffa62677',x,y+21,28);
    box(c,'#543345',x-8,y+14,16,4);
    box(c,'#4e425f',x-14,y+35,28,8,1);
    box(c,'#ffdfae',x-14,y+35,28,3,1);
}

function standard(c, x, red) {
    c.save();
    c.translate(x,24);
    shape(c,'#38244261',-26,3, 33,3, 33,87, 5,107, -26,87);
    shape(c,'#ffca50',-29,0, 29,0, 29,82, 0,101, -29,82);
    shape(c,red ? '#8b2141' : '#153677',-26,0, 26,0, 26,80, 0,96, -26,80);
    shape(c,red ? '#db2349' : '#2268cb',-19,2, 19,2, 19,78, 0,89, -19,78);
    // Gold hare crest with tiny upright ears.
    for (const s of [-1,1]) {
        c.save();
        c.translate(s*6,39);
        c.rotate(s*.25);
        disc(c,'#ffe596',0,0,4,13);
        c.restore();
    }
    disc(c,'#ffe596',0,54,14,12);
    for (const s of [-1,1]) disc(c,'#493044',s*6,53,2,3);
    shape(c,'#493044',-3,57,3,57,0,60);
    line(c,'#ffcb49',3,-25,73,0,88,25,73);
    box(c,'#5b3246',-34,-4,68,8,3);
    box(c,'#ffe791',-34,-4,68,3,1);
    for (const s of [-1,1]) disc(c,'#ffa324',s*34,0,5);
    c.restore();
}

function gate(c, x, h) {
    const y = h - 73;
    for (const [r,color] of [[48,'#49334e'], [43,'#c7aea2'], [32,'#241d37']]) {
        disc(c,color,x,y,r);
        box(c,color,x-r,y,r*2,76);
    }
    for (let i = -4; i <= 4; i++) {
        const dx = Math.sin(i*.39), dy = -Math.cos(i*.39);
        line(c,'#664c61',3,x+dx*32,y+dy*32,x+dx*45,y+dy*45);
    }
    shape(c,'#ffcf74', x-11,y-51, x+11,y-51, x+7,y-29, x-7,y-29);
    for (let i = -2; i <= 2; i++) {
        const u = x + i * 12;
        box(c,'#744358',u-3,y-30+3*i*i,6,96);
        box(c,'#ce9963',u-3,y-30+3*i*i,2,96);
    }
    for (let v = y; v < h; v += 24) {
        box(c,'#734354',x-32,v,64,7);
        box(c,'#c39264',x-32,v,64,2);
        for (let i = -2; i <= 2; i++) disc(c,'#e5af60',x+12*i,v+3,2);
    }
}

function ivy(c, x, y, length, rand) {
    for (let dy = 0; dy < length; dy += 7) {
        const u = x + Math.sin(dy * .1) * 3, v = y + dy;
        const s = 1 - dy / length * .53;
        for (const sign of [-1, 1]) {
            const w = sign * s * (10 + 5 * rand());
            shape(c, '#213546', u,v, u+w,v+3, u+w,v+15, u,v+9);
            shape(c, dy % 2 ? '#579333' : '#3f7b37', u,v, u+w,v+2, u+w,v+12, u,v+7);
            shape(c, '#b1cb42', u,v, u+w,v+2, u+w,v+5);
        }
    }
}

export function texture(c, w, h, kind, rand, left) {
    if (kind === 'bridge') {
        box(c,'#3e2734',0,0,w,h);
        for (let u = 0; u < w; u += 27) {
            box(c,ramp(c,0,h,'#ffc450','#b75d2e','#823930'),u,0,25,h-7,1);
            box(c,'#ffd57d',u,6,25,4,1);
            disc(c,'#663738',u+12,17,3);
            disc(c,'#ffca69',u+12,16,1.5);
        }
        for (let x = 21; x < w; x += 49) {
            box(c,'#3a354e',x,0,12,h);
            box(c,'#88819a',x+1,1,7,h);
            disc(c,'#f5d791',x+5,16,2);
        }
        return;
    }
    masonry(c,w,h,rand);
    if (kind === 'tower') {
        standard(c, w/2, left < 720);
        for (const dx of [-1,1]) slit(c,w/2+dx*52,65);
        gate(c,w/2,h);
    }
    if (kind === 'wall') for (let u = 31; u < w - 20; u += 57) slit(c,u,42);
    if (kind === 'merlon') {
        box(c,'#ffdfa9',0,5,w,5);
        box(c,'#54485d',0,h-4,w,4);
    }
    if (kind === 'pier') box(c,ramp(c,0,55,'#1b142baf','#462d5400'),0,0,w,55);
    if (kind === 'tower' || kind === 'wall') {
        box(c,'#30284260',0,13,w,15);
        box(c,'#483249',0,0,w,19);
        for (let x = 0; x < w; x += 36) {
            box(c,'#dbbb95',x,2,34,13,2);
            box(c,'#fff0c8',x,5,34,4);
        }
    }
    if (kind === 'tower' || kind === 'pier') {
        ivy(c, 14, 14, 39 + rand() * 59, rand);
        ivy(c, w - 13, 14, 28 + rand() * 38, rand);
    }
}
