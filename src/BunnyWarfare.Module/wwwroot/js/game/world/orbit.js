import * as THREE from 'three';
import { GLSL_NOISE } from './util.js';

// A plane far below the decks. The two wisps scroll independently of
// the stars while the station's camera supplies the parallax.
export const nebula = /* glsl */ `
    vec2 uv = p * .022;
    float swirl = bwNoise(uv + vec2(.021 * uTime, .43));
    float dust = bwFbm(uv + swirl * 2.4 - uTime * .006);
    float band = abs(uv.x * .53 + uv.y - swirl * 2.1 + .83);
    vec3 col = vec3(.005,.007,.052);
    vec3 ink = mix(vec3(.054,.23,.55),vec3(.39,.038,.57),smoothstep(.15,.83,swirl));
    col += ink * (smoothstep(.23,.84,dust) * exp(-band * .77) + .13 * dust);
    vec2 stars = p * .33;
    vec2 cell = floor(stars);
    float id = bwHash(cell);
    vec2 jitter = vec2(id,bwHash(cell + 1.33)) * .72 + .14;
    vec2 d = abs(fract(stars) - jitter);
    float radius = length(d);
    float aa = clamp(fwidth(stars.x) + fwidth(stars.y), .01, .16) * .27;
    float glow = (1. - smoothstep(.005, .027 + aa, radius)) * (.13 + id * id);
    if (id > .972) {
        glow += exp(-radius * 10.) * .62;
        glow += (1. - smoothstep(.0,.012 + aa,min(d.x,d.y))) * (1. - smoothstep(.0,.19,max(d.x,d.y)));
    }
    col += glow * vec3(.86,.95,1.);
    // The distant end fades into the lower hemisphere of the sky dome.
    col = mix(col, vec3(.00243,.00152,.02624), smoothstep(131.,226.,length(p)));
`;

// Both the oblate globe and the rings are real geometry. The depth
// buffer sorts their front and back edges as the player turns the camera.
function planet(add, clock) {
    const globe = new THREE.Group();
    globe.position.set(42, -24, -23);
    globe.rotation.z = -.55;
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(17.2, 52, 32), new THREE.ShaderMaterial({
        uniforms: { uTime: clock },
        toneMapped: false,
        vertexShader: /* glsl */ `
            varying vec3 vSphere, vView;
            void main() {
                vSphere = normalize(position);
                vec4 world = modelMatrix * vec4(position,1.);
                vView = cameraPosition - world.xyz;
                gl_Position = projectionMatrix * viewMatrix * world;
            }`,
        fragmentShader: /* glsl */ `
            varying vec3 vSphere, vView;
            uniform mat4 modelMatrix;
            uniform float uTime;
            ${GLSL_NOISE}
            void main() {
                vec3 n = normalize(vSphere);
                vec3 normalW = normalize(mat3(modelMatrix) * n);
                float edge = 1. - max(0.,dot(normalW,normalize(vView)));
                float sun = dot(normalW, normalize(vec3(-.84,.64,.19)));
                vec2 flow = vec2(n.x + n.z * .58 + uTime * .016,n.y);
                float curl = bwFbm(flow * vec2(3.2,8.7));
                float belts = n.y + .113 * curl + .009 * sin(n.z * 11. + n.x * 7.);
                float gas = bwNoise(vec2(belts * 13.,.6));
                float jet = bwNoise(vec2(belts * 43.,.8));
                vec3 shell = mix(vec3(.78,.089,.092),vec3(1.,.51,.19),gas);
                shell = mix(shell,vec3(1.,.84,.51), smoothstep(.53,.87,jet * .4 + gas * .6));
                shell *= .88 + .31 * jet;
                vec3 shade = mix(vec3(.038,.013,.105),shell * (.38 + .72 * max(sun,0.)), smoothstep(-.19,.18,sun));
                vec3 rim = mix(vec3(.37,.13,.86),vec3(1.,.81,.49),smoothstep(-.16,.65,sun));
                gl_FragColor = vec4(shade + pow(edge,2.7) * rim, 1.);
                #include <colorspace_fragment>
            }`,
    }));
    sphere.scale.y = .94;
    globe.add(sphere);
    const rings = new THREE.Mesh(new THREE.RingGeometry(19.2, 34, 128), new THREE.ShaderMaterial({
        side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
        vertexShader: /* glsl */ `
            varying vec2 vDisc;
            void main() {
                vDisc = position.xy;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
            }`,
        fragmentShader: /* glsl */ `
            varying vec2 vDisc;
            void main() {
                float t = (length(vDisc) - 19.2) / 14.8;
                float waves = .6 + .17 * sin(t * 197.) + .16 * sin(t * 274.) + .11 * cos(t * 53.);
                float ice = smoothstep(.06,.16,t) * (1. - smoothstep(.83,1., t));
                ice *= smoothstep(.022,.048,abs(t - .67)) * smoothstep(.004,.012,abs(t - .45));
                vec3 col = mix(vec3(.67,.34,.63),vec3(1.,.9,.61),waves);
                gl_FragColor = vec4(col, ice * (.43 + waves * .56));
                #include <colorspace_fragment>
            }`,
    }));
    rings.rotation.x = Math.PI / 2;
    globe.add(rings);
    add(globe);
}

function satellite(kit) {
    kit.box(0xd0d5e0, 0, 0, 0, 2.1, 1.6, 1.7);
    kit.box(0xfba333, 0, .12, 0, 1.65, 1.84, 1.76);
    kit.tank(0x465581, 0, 1.06, 0, .43, .71, .43);
    kit.tank(0xbcdaed, 0, 1.44, 0, 1.68, .28, 1.68);
    kit.rock('#49fcff', 0, 1.64, 0, .51, .42, .51);
    for (const sign of [-1, 1]) {
        kit.box(0xa6cde3, sign * 2, 0, 0, 2.05, .25, .26);
        kit.box(0x8097cb, sign * 4.65, 0, 0, 5.52, .11, 2.42);
        for (let i = 0; i < 5; i++) {
            for (const k of [-1,1]) kit.box(i % 2 ? 0x4654bb : 0x293d9e, sign * (2.54 + i * 1.06), 0, k * .57, .98, .16, 1.06);
        }
    }
    return kit.mesh();
}

function shuttle(kit) {
    kit.rock(0xe5f6ff, 0, 0, 0, 5.67, 1.58, 1.57);
    kit.rock(0x14769f, .64, .5, 0, 2.18, 1.14, 1.15);
    kit.box(0xd26221, -.47, .08, 0, .53, 1.71, 1.49);
    for (const sign of [-1, 1]) {
        kit.box(0xb1bce2, -.8, -.16, sign * 1.23, 1.74, .19, 2);
        kit.tank(0x49477f, -1.41, -.1, sign * 2.15, .81, 2.23, .81, Math.PI / 2);
        kit.rock('#40eeff', -3.1, -.1, sign * 2.15, 2.08, .68, .68);
        kit.rock('#f5fcff', -2.82, -.1, sign * 2.15, 1.23, .75, .75);
    }
    return kit.mesh();
}

export function station(set, random, add, clock) {
    planet(add, clock);
    // A belt of tumbling rubble frames the pods. Even the nearest asteroid
    // stays well below the surface so a zoomed camera cannot pass through it.
    for (let i = 0; i < 185; i++) {
        const a = i * 2.4;
        const r = random.range(24, 83), x = r * Math.cos(a), z = r * Math.sin(a);
        const size = random.range(.3, 1) ** 3 * 5.24;
        const y = random.range(-29,-8);
        if (Math.hypot(x - 42, z + 23) < 27) continue;
        set.rock(random.pick([0x646098, 0x504760, 0x85769d, 0x596188]), x, y, z, size, size * 1.53, size * .85, a);
    }
    for (const sign of [-1, 1]) {
        const orbiter = satellite(set.fork());
        orbiter.position.set(sign * 31, -5, sign * 12);
        orbiter.rotation.x = .42;
        add(orbiter, t => {
            orbiter.rotation.y = t * .13;
            orbiter.rotation.z = sign * .51 + .19 * Math.sin(t * .81);
        });
    }
    const ship = shuttle(set.fork());
    add(ship, t => {
        const angle = .18 * t + 3;
        ship.rotation.y = -angle - Math.PI / 2;
        ship.rotation.x = .31;
        ship.position.set(36 * Math.cos(angle), -3 + 3.2 * Math.cos(angle * 2), 36 * Math.sin(angle));
    });
}
