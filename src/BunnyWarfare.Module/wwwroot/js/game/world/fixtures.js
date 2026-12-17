// Small dressing on playable structures. Static parts are merged once and then
// instanced like the plants, so a crater can also take a fan or a pipe with it.
import * as THREE from 'three';
import { merge, paint } from './util.js';

const box = (x, y, z, w, h, d, colour) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour);
const tube = (x, y, z, r, h, colour) => paint(new THREE.CylinderGeometry(r, r, h, 12).translate(x, y, z), colour);

export function airHandler() {
    const parts = [
        box(0,.1,0,1.66,.26,1.12,'#293249'),
        box(0,.41,0,1.55,.46,1.02,'#bac5d6'),
        box(0,.67,0,1.62,.08,1.09,'#edf0e3'),
    ];
    for (const sign of [-1, 1]) {
        const x = .38 * sign;
        parts.push(tube(x,.73,0,.33,.06,'#7c88a2'), tube(x,.77,0,.27,.04,'#273248'));
        for (let i = -2; i <= 2; i++) parts.push(box(x,.801,.081*i,.41,.026,.025,'#758598'));
        for (let i = 0; i < 4; i++) parts.push(box(0,.29+i*.083,.516*sign,1.24,.037,.03,'#556682'));
    }
    return merge(parts);
}

export function relay() {
    const parts = [
        box(0,.08,0,.5,.21,.5,'#262743'), tube(0,.74,0,.049,1.44,'#c7cee5'),
        tube(0,1.41,0,.095,.16,'#ff3158'), tube(0,.68,0,.07,.45,'#49556b'),
    ];
    for (let i = 0; i < 3; i++) parts.push(box(0,.94+.15*i,0,1.2-.22*i,.048,.048,'#f1e4dc'));
    return merge(parts);
}

export function pipeRack() {
    const parts = [];
    for (const s of [-1,1]) {
        parts.push(box(s*.61,.07,0,.22,.21,1.26,'#29303e'));
        const pipe = paint(new THREE.CylinderGeometry(.24,.24,1.95,12).rotateZ(Math.PI / 2), s > 0 ? '#de5a22' : '#f5ae32');
        parts.push(pipe.translate(0,.4,s*.3));
        for (const x of [-.87,.87]) {
            const ring = paint(new THREE.CylinderGeometry(.284,.284,.095,12).rotateZ(Math.PI / 2), '#45495b');
            const bore = paint(new THREE.CircleGeometry(.17,12).rotateY(Math.sign(x)*Math.PI/2), '#18172a');
            parts.push(ring.translate(x,.4,s*.3),bore.translate(Math.sign(x)*.982,.4,s*.3));
        }
    }
    return merge(parts);
}

export function drum() {
    const parts = [tube(0,.37,0,.31,.8,'#cc4328'), tube(.1,.79,0,.059,.04,'#424053')];
    for (const y of [.05,.55,.75]) parts.push(tube(0,y,0,.327,.055,'#384054'));
    parts.push(tube(0,.34,0,.315,.16,'#ffc844'));
    return merge(parts);
}

export function crossingPost() {
    return merge([
        box(0,.43,0,.23,1,.23,'#693821'), box(0,.93,0,.25,.08,.25,'#eda857'),
        box(0,.75,0,.27,.14,.27,'#402b27'), box(0,.32,0,.27,.085,.27,'#402b27'),
    ]);
}

// A curved sheet of cloth with a two-colour pennant or the ship's rabbit crest.
// Each cell gets one colour so its edges stay sharp in close shots.
function cloth(cols, rows, position, colour) {
    const sheet = new THREE.PlaneGeometry(1,1,cols,rows);
    const pos = sheet.attributes.position, uv = sheet.attributes.uv;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...position(uv.getX(i),uv.getY(i)));
    sheet.computeVertexNormals();
    const geometry = sheet.toNonIndexed();
    const rgb = new Float32Array(geometry.attributes.position.count * 3);
    const tint = new THREE.Color();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        tint.set(colour((i + .5) / cols, 1 - (j + .5) / rows));
        for (let k = 0; k < 6; k++) tint.toArray(rgb, ((j * cols + i) * 6 + k) * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb,3));
    return geometry;
}

const gold = '#ffbd35', oak = '#6e3421', iron = '#323345';

function pennant(y, colour) {
    return cloth(22,14,(u,v) => [
        u * (3.4 - .83 * (1 - 2 * Math.abs(v - .5))),
        y + (v - 1) * 1.94 - .32 * u + .16 * Math.sin(u * 6),
        .36 * Math.sin(u * 7),
    ],(u,v) => {
        const diamond = Math.abs(u - .39) + Math.abs(v - .5) * .68;
        return v < .06 || v > .94 || diamond < .175 ? gold : colour;
    });
}

export function standard(colour) {
    return merge([
        tube(0,.14,0,.33,.41,iron), tube(0,2.52,0,.087,5.1,oak),
        tube(0,4.99,0,.135,.21,gold), tube(0,2.94,0,.122,.18,gold),
        paint(new THREE.OctahedronGeometry(.27).scale(1,2,1).translate(0,5.41,0),gold),
        pennant(4.93, colour),
    ]);
}

export function cask() {
    const parts = [tube(0,.49,0,.45,1.04,'#b05f2e'), tube(0,1.02,0,.39,.024,'#d49148')];
    for (const y of [.11,.5,.92]) parts.push(tube(0,y,0,.47,.093,iron));
    return merge(parts);
}

function line(a, b, r, colour) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const mid = start.clone().lerp(end,.5);
    const rod = new THREE.CylinderGeometry(r,r,start.distanceTo(end),6);
    rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.sub(start).normalize()));
    return paint(rod.translate(mid.x,mid.y,mid.z),colour);
}

export function cannon() {
    const parts = [
        box(0,.31,0,1.47,.38,.82,oak),
        line([-.61,.78,0],[1.38,1.04,0],.31,iron),
        line([1.23,1.02,0],[1.41,1.05,0],.38,'#b28b55'),
        line([1.41,1.05,0],[1.43,1.055,0],.252,'#151324'),
    ];
    for (const x of [-.51,.51]) for (const z of [-.44,.44]) {
        parts.push(line([x,.32,z * .84],[x,.32,z * 1.28],.33,'#49272a'));
        parts.push(line([x,.32,z],[x,.32,z * 1.32],.12,gold));
    }
    return merge(parts);
}

function sails(colour) {
    return cloth(38,28,(u,v) => {
        const side = u * 2 - 1;
        return [side * (4.72 - .62 * v), 4.85 + 4.84 * v + .57 * side * side * (1 - v),
            -.15 - 1.14 * Math.sin(v * Math.PI) - .14 * Math.cos(side * 9)];
    },(u,v) => {
        if (u < .055 || u > .945 || v < .075 || v > .92) return colour;
        const x = Math.abs(u - .5), y = v - .41;
        const ear = ((x - .074 - .23 * y) / .046) ** 2 + ((y - .22) / .18) ** 2 < 1;
        const head = (x / .17) ** 2 + (y / .192) ** 2 < 1;
        const eye = Math.abs(x - .073) < .034 && Math.abs(y) < .04;
        return (head || ear) && !eye ? '#302337' : '#fff1c1';
    });
}

export function rigging(colour) {
    const parts = [
        tube(0,6.52,0,.214,13.2,oak), tube(0,.33,0,.34,.72,iron),
        tube(0,10.05,0,.84,.59,oak), tube(0,10.34,0,.91,.12,gold),
        tube(0,13.11,0,.24,.18,gold), pennant(12.96,colour), sails(colour),
        line([-4.65,9.7,0],[4.65,9.7,0],.137,oak),
    ];
    for (const s of [-1,1]) {
        parts.push(line([0,11.67,0],[s * 4.49,9.7,0],.046,'#4e2e27'));
        parts.push(line([s * 4.65,5.46,-.08],[s * .52,.14,0],.04,'#673c26'));
        parts.push(line([s * 4.54,9.67,0],[s * 4.75,5.46,-.08],.04,'#794122'));
    }
    for (const y of [.65,2.1,4.11,9.35,10.71]) parts.push(tube(0,y,0,.26,.12,gold));
    return merge(parts);
}

export function beacon() {
    return merge([
        tube(0,.09,0,.46,.24,iron), tube(0,.47,0,.31,.59,'#edf3fc'),
        tube(0,.93,0,.21,.53,'#395984'), tube(0,1.15,0,.31,.17,iron),
    ]);
}
