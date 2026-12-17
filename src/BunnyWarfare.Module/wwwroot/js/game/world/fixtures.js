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
