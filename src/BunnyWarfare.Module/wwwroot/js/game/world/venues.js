// The arena is 48 design units across. The whole set, road markings and
// traffic scale together with the authoritative heightfield. All scenery
// outside the playing surface is decorative and has no collision.
import * as THREE from 'three';
import { GLSL_NOISE, disposeTree, seeded } from './util.js';
import { castle, fleet, moat, sea } from './kingdom.js';
import { station, nebula } from './orbit.js';

const floorStyle = {
    Castle: moat, Fleet: sea, Station: nebula,
    City: /* glsl */ `
        // Streets every quarter of the grid, with crossings and double amber lines.
        vec2 d = abs(mod(p + 6., 12.) - 6.);
        float edge = min(d.x, d.y);
        float along = max(d.x, d.y);
        float grain = bwNoise(p * 2.8);
        vec3 col = mix(vec3(.032,.026,.067), vec3(.092,.077,.148), grain * .5);
        float flare = .5 + .5 * sin(p.x + p.y + uTime * .53);
        col += mix(vec3(.01,.08,.14), vec3(.17,.032,.069), flare)
            * smoothstep(.5, 2., edge) * bwNoise(p * vec2(.8, 3.1));
        col = mix(col, vec3(.89,.46,.085), (1. - smoothstep(.027,.058,abs(edge - .08))) * step(2.65,along));
        float lines = step(.19,fract(edge * 2.)) * step(1.7,along) * step(along,2.4) * step(edge,1.42);
        lines = max(lines, step(abs(edge - 1.48),.042) * step(1.65,along));
        col = mix(col, vec3(.69,.77,1.), lines * .72);
        col = mix(col, vec3(.115,.118,.213), smoothstep(1.57,1.65,edge));
    `,
    Foundry: /* glsl */ `
        // Currents of liquid steel catch the firelight, with a bright central crucible.
        vec2 flow = p * vec2(.68, .21) + vec2(0., uTime * .56);
        float slag = bwNoise(flow + 1.65 * bwNoise(flow * 1.45 + vec2(0.,-uTime * .83)));
        float heat = .17 * bwNoise(flow * 3.5) + .83 * slag;
        heat += .24 * (1. - smoothstep(2., 4.5, length(p)));
        vec3 col = mix(vec3(.37,.021,.024), vec3(1.,.112,.01), smoothstep(.1,.45,heat));
        col = mix(col, vec3(1.,.68,.072), smoothstep(.38,.84,heat));
        col += vec3(.18,.37,.31) * (1. - smoothstep(.015,.064,abs(slag - .69)));
        float wall = max(abs(p.x),abs(p.y));
        col *= 1. - .67 * smoothstep(20.,27.,wall);
        if (wall > 24.7) {
            vec2 tile = fract(p / 3.);
            float crack = step(min(tile.x,tile.y),.035);
            col = mix(vec3(.082,.043,.059),vec3(.31,.059,.013),crack);
        }
    `,
    Canyon: /* glsl */ `
        // A dusty dry wash follows the meandering bottom of the gorge.
        float gully = abs(p.x + 2.784 * sin(.13089969 * p.y));
        float grit = bwNoise(p * 2.4) + .34 * bwNoise(p * 8.);
        float silt = bwNoise(p * vec2(.42,.18));
        vec3 col = mix(vec3(.205,.063,.048), vec3(.52,.208,.126), silt);
        col *= .66 + .32 * grit;
        col = mix(col, vec3(.65,.32,.14), smoothstep(1.,4.,gully + silt) * .68);
        vec2 breeze = p * vec2(.18,1.6) + vec2(uTime * .93, 0.);
        float dust = smoothstep(.55,.95,bwNoise(breeze + silt));
        col += vec3(.15,.093,.05) * dust;
    `,
};

function floor(theme, clock) {
    const geometry = new THREE.PlaneGeometry(480, 480).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
        uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), uTime: clock },
        fog: theme !== 'Station',
        toneMapped: false,
        vertexShader: /* glsl */ `
            #include <fog_pars_vertex>
            varying vec2 vGround;
            void main() {
                vGround = position.xz;
                vec4 mvPosition = modelViewMatrix * vec4(position,1.);
                gl_Position = projectionMatrix * mvPosition;
                #include <fog_vertex>
            }`,
        fragmentShader: /* glsl */ `
            #include <common>
            #include <fog_pars_fragment>
            varying vec2 vGround;
            uniform float uTime;
            ${GLSL_NOISE}
            void main() {
                vec2 p = vGround;
                ${floorStyle[theme]}
                gl_FragColor = vec4(col,1.);
                #include <colorspace_fragment>
                #include <fog_fragment>
            }`,
    });
    const plane = new THREE.Mesh(geometry, material);
    // Space has real depth. The station's material clips the terrain below
    // the lethal level, so we can see the planet and stars underneath it.
    if (theme === 'Station') plane.position.y = -62;
    plane.name = 'hazard';
    return plane;
}

// Reuse a few unit shapes. Bake light and colour directly to the vertices
// and upload the whole backdrop as one mesh, outside of the shadow pass.
const cube = new THREE.BoxGeometry().toNonIndexed();
const drum = new THREE.CylinderGeometry(.5, .5, 1, 10).toNonIndexed();
const boulder = new THREE.DodecahedronGeometry(.5);
const transform = new THREE.Matrix4(), normal = new THREE.Matrix3(), sideMatrix = new THREE.Matrix4();
const point = new THREE.Vector3(), face = new THREE.Vector3(), tint = new THREE.Color();

class SetPieces {
    constructor() {
        this.positions = [];
        this.colors = [];
        this.windows = [];
        this.side = 0;
    }

    // Work in front of one side of the arena, then turn the local coordinates.
    put(shape, color, x, y, z, w, h, d, tilt = 0, lights = 0) {
        transform.makeRotationZ(tilt).scale(point.set(w, h, d)).setPosition(x, y, z);
        const turn = this.side;
        if (turn) transform.premultiply(sideMatrix.makeRotationY(turn));
        normal.getNormalMatrix(transform);
        const { position, normal: normals } = shape.attributes;
        const glow = typeof color === 'string';
        tint.set(color);
        for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i).applyMatrix4(transform);
            face.fromBufferAttribute(normals, i).applyMatrix3(normal).normalize();
            this.positions.push(point.x, point.y, point.z);
            const light = glow ? 1 : .77 + face.y * .38 + face.x * .21 - face.z * .16;
            if (shape.attributes.strata) tint.set(shape.attributes.strata.getX(i));
            this.colors.push(tint.r * light, tint.g * light, tint.b * light);
            this.windows.push(lights && Math.abs(face.y) < .1 ? lights : 0);
        }
    }

    // A separate batch for a moving prop such as an orbiting satellite.
    fork() { return new SetPieces(); }
    box(...args) { this.put(cube, ...args); }
    tank(...args) { this.put(drum, ...args); }
    rock(...args) { this.put(boulder, ...args); }

    mesh(background = false, city = false) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
        const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
        if (city) geometry.setAttribute('windows', new THREE.Float32BufferAttribute(this.windows, 1));
        if (background) {
            material.customProgramCacheKey = () => 'venue-' + city;
            material.onBeforeCompile = shader => {
                // Lower foreground set pieces only for very wide or low camera
                // angles. Scenery behind the arena always retains its skyline.
                shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
                    #include <begin_vertex>
                    vec3 cam = (cameraPosition - modelMatrix[3].xyz) / length(modelMatrix[0].xyz);
                    float radius = max(.01, length(cam.xz));
                    float front = dot(cam.xz / radius, position.xz);
                    float nearSide = smoothstep(18., 30., front) * smoothstep(-8.,4.,radius - front);
                    transformed.y *= 1. - .94 * nearSide * (1. - smoothstep(12.,52.,cam.y));
                `);
                if (city) cityWindows(shader);
            };
        }
        return new THREE.Mesh(geometry, material);
    }
}

function cityWindows(shader) {
    shader.vertexShader = 'attribute float windows; varying vec3 vFacade;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
            #include <begin_vertex>
            vFacade = vec3(position.x + position.z, position.y, windows);`);
    shader.fragmentShader = 'varying vec3 vFacade;\n' + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
        #include <color_fragment>
        if (vFacade.z > .01) {
            vec2 panel = vFacade.xy * vec2(.95,.74);
            vec2 grid = abs(fract(panel) - .5);
            vec2 cell = floor(panel);
            float light = fract(52.982 * fract(dot(cell, vec2(.06711,.005837)) + vFacade.z));
            vec2 lit = 1. - smoothstep(vec2(.26,.16), vec2(.39,.31),grid);
            vec3 tint = mix(vec3(.15,.65,1.), vec3(1.,.54,.21), step(.54,vFacade.z));
            float glow = smoothstep(.46,.61,light) * (.18 + .63 * light);
            diffuseColor.rgb += tint * glow * lit.x * lit.y;
            diffuseColor.rgb *= mix(.63,1.,step(grid.y,.45));
        }
    `);
}

// Roofline signs are made of the same neon strips as the towers.
function neonSign(set, x, y, z, neon) {
    set.box(0x161636, x, y, z, 5, 3.2, .28);
    for (const sign of [-1, 1]) {
        set.box(neon, x, y + sign * 1.46, z + .16, 4.82, .09, .08);
        set.box(neon, x + sign * 2.36, y, z + .16, .09, 3, .08);
        set.rock(neon, x + sign * .45, y + .5, z + .19, .62, 1.56, .26, -sign * .4);
        set.box(neon, x + sign * 1.6, y, z + .18, .56, .56, .06, Math.PI / 4);
    }
    set.rock(neon, x, y - .46, z + .19, 2.06, 1.45, .35);
    for (const sign of [-1, 1]) set.box(0x221332, x + sign * .39, y - .4, z + .4, .18, .32, .06);
    set.box('#ff457b', x, y - .62, z + .4, .24, .21, .06, Math.PI / 4);
}

function tower(set, random, x, z, width, height, detailed) {
    const facade = random.pick([0x403869, 0x31305d, 0x232847, 0x56507d, 0x33395d, 0x465481]);
    const neon = random.pick(['#ffa33b', '#fc6dc0', '#55f4ff', '#be87ff']);
    const depth = width * random.range(.75, 1.05);
    const pane = random.range(.12, 1);
    set.box(facade, x, height * .5, z, width, height, depth, 0, pane);
    if (!detailed) return;
    set.box(0x262548, x, height, z, width + .25, .48, depth + .25);
    set.box(0x485072, x + width * .19, height + .67, z, width * .36, 1.2, depth * .51);
    if (random() < .52) {
        set.tank(0x27254a, x - 1.6, height + 1.44, z, .13, 3.1, .13);
        set.rock('#ff4764', x - 1.6, height + 3.1, z, .34, .34, .34);
    }
    if (random() < .5) {
        for (const sign of [-1, 1]) set.box(neon, x + sign * (width * .5 - .26), height * .52,
            z + depth * .5 + .01, .1, height * .85, .09);
    } else {
        for (const y of [height - .32, height - .64]) set.box(neon, x, y, z, width + .14, .12, depth + .14);
    }
}

function cab(paint) {
    const part = new SetPieces();
    part.box(0x15112d, 0, .13, 0, 1.46, .22, .72);
    part.box(paint, 0, .32, 0, 1.66, .32, .75);
    part.box(0x272442, -.1, .58, 0, .98, .32, .67);
    part.box(paint, -.1, .76, 0, .9, .09, .72);
    part.box('#fff586', -.07, .86, 0, .28, .12, .4);
    for (const sign of [-1, 1]) {
        part.box('#ffffbe', .83, .4, sign * .25, .04, .11, .16);
        part.box('#ff193d', -.83, .4, sign * .25, .04, .11, .16);
        for (const x of [-.52, .52]) part.rock(0x0d1021, x, .19, sign * .34, .4, .4, .22);
    }
    return part.mesh();
}

function city(set, random, add) {
    for (let side = 0; side < 4; side++) {
        set.side = side * Math.PI / 2;
        for (let i = -7; i <= 7; i++) {
            const h = random.range(11, 34);
            tower(set, random, i * 9, -73 + random.range(-3, 3), 9, h, false);
        }
        for (let i = -4; i <= 4; i++) {
            const h = random.range(5, 19);
            tower(set, random, i * 10, -46 + random.range(-2, 2), 8, h, true);
        }
        for (let i = -2; i <= 2; i++) {
            const h = random.range(2, 6);
            const x = i * 12 + 6;
            tower(set, random, x, -31, 8.6, h, true);
            if (i === -2 || i === 1) neonSign(set, x, h + 1.74, -27, side % 2 ? '#ff70b8' : '#55efff');
            set.box(0x6a627f, x, .1, -30, 8.92, .21, 9.2);
            // Twin-headed streetlights at each intersection.
            for (const sign of [-1, 1]) {
                const px = x + sign * 4;
                set.tank(0x222646, px, 1.45, -25.67, .12, 2.75, .12);
                set.box(0x232947, px, 2.8, -25.34, .2, .18, .9);
                set.box('#fff392', px, 2.69, -25.17, .24, .07, .54);
            }
        }
    }

    // Opposing taxis travel on the through street; side streets have viaducts.
    for (const lane of [-1, 1]) {
        for (const sign of [-1, 1]) {
            const car = cab(random.pick([0xffae22, 0xff4a54, 0x3ec7e2, 0xffc72b]));
            car.rotation.y = sign < 0 ? Math.PI : 0;
            add(car, t => {
                car.position.x = sign * ((t * 5 + (lane > 0 ? 42 : 0) + 32) % 84 - 42);
                car.position.z = sign * .79;
            });
        }
    }
}

function chimney(set, x, z, h) {
    set.tank(0x443446, x, h / 2, z, 2.45, h, 2.45);
    for (let i = 1; i < 4; i++) set.tank(0xb3493a, x, h - i * 1.65, z, 2.5, .76, 2.5);
    set.tank(0x261e31, x, h, z, 2.76, .52, 2.76);
    set.tank('#ff5421', x, h - .45, z, 2.55, .19, 2.55);
    set.rock('#ffb242', x, h + .26, z, 1.9, .18, 1.9);
}

function gantry(set, x, z, h) {
    for (const sign of [-1, 1]) {
        const px = x + sign * 10;
        set.box(0x483443, px, h / 2, z, 1.23, h, 1.36);
        set.box(0xd67a2d, px, h / 2, z + .68, .47, h, .09);
        set.box(0x2d2338, px, .92, z, 2, 1.84, 2);
    }
    set.box(0xbb552a, x, h + .05, z, 22.4, .52, 1.5);
    set.box(0xe38037, x, h + 2.35, z, 22.4, .39, 1.45);
    for (let i = 0; i < 10; i++) {
        const px = x - 9 + i * 2;
        set.box(0x644253, px, h + 1.26, z, .4, 3.2, .66, i % 2 ? .72 : -.72);
        set.box('#ffd778', px, h, z + .79, .58, .12, .09);
    }
    // A hoist and suspended ladle.
    const hook = x - 3;
    set.box(0xc66732, hook, h - .69, z, 4.2, 1.37, 2.42);
    set.box('#93dfeb', hook, h - .7, z + 1.23, 3.38, .56, .11);
    for (const sign of [-1, 1]) {
        set.box(0x281e31, hook + sign * 1.23, h - 3.31, z, .12, 4, .12);
    }
    set.tank(0x684254, hook, h - 6, z, 2.86, 2.2, 2.86);
    set.tank(0x362634, hook, h - 5, z, 3.25, .6, 3.25);
    set.tank('#ffaf3d', hook, h - 4.67, z, 2.95, .15, 2.95);
}

function foundry(set, random, add, clock) {
    for (let side = 0; side < 4; side++) {
        set.side = side * Math.PI / 2;
        for (let i = -4; i <= 4; i++) {
            const x = i * 12;
            const h = random.range(8, 24);
            set.box(0x372b41, x, h * .5, -55, 11.6, h, 9.5);
            set.box(0x221b33, x, h, -55, 12, .43, 9.86);
            for (const dx of [-5.37, 5.37]) set.box(0x65414b, x + dx, h * .5, -50.2, .38, h, .64);
            for (const y of [2.4, 3.8]) set.tank(0x764453, x, y, -49.3, .92, 12, .92, Math.PI / 2);
            for (let j = -3; j <= 3; j++) set.box('#ef733f', x + j * 1.42, h - 2, -50.2, 1.12, 1.13, .12);
            if (i % 2) chimney(set, x, -54, h + random.range(5, 11));
        }
        gantry(set, -10, -37, random.range(12, 16));
        for (const x of [5, 9, 13]) chimney(set, x, -38, random.range(14, 23));
        // Massive banded tanks feed the runnels in the floor.
        for (const sign of [-1, 1]) {
            const x = 19 * sign;
            const h = random.range(6, 10);
            set.tank(0x834649, x, h * .5, -30, 7, h, 7);
            for (const y of [.5, h * .52, h]) set.tank(0x413143, x, y, -30, 7.47, .64, 7.47);
            set.tank('#ff8437', x, h - .51, -30, 7.08, .27, 7.08);
            set.tank(0x874240, x, h + .42, -30, 4.12, .74, 4.12);
            set.tank(0x472637, x, h + .87, -30, 3.5, .28, 3.5);
            set.tank('#ffb338', x, h + 1.01, -30, 3.1, .06, 3.1);
            for (const offset of [-.67,.67]) set.box(0x372339, x + offset, h * .5, -26.43, .14, h, .18);
            for (let y = .4; y < h; y += .6) set.box(0xd88637, x, y, -26.42, 1.39, .105, .12);
            // Overhead piping in pairs, with collars and elbow bends.
            for (const y of [2.4, 3.75]) {
                set.tank(0xa45334, sign * 10, y, -28, .96, 14, .96, Math.PI / 2);
                for (let i = 0; i < 3; i++) set.tank(0x462e40, sign * (5 + i * 4), y, -28, 1.3, .32, 1.3, Math.PI / 2);
            }
        }
        set.box(0x543042, 0, 3.4, -28, 8, 6.8, 5);
        set.box(0x37263c, 0, 6.84, -28, 8.3, .35, 5.26);
        for (let i = -4; i <= 4; i++) {
            set.box(0x985434, i * .85, 6.04, -25.42, .37, .82, .13, -.48);
            set.box(0x705063, i * .85, 7.05, -28, .24, .26, 4.71);
        }
        set.box(0x2d2235, 0, 3.8, -25.4, 6, 3, 1);
        set.box('#ff601b', 0, 3.8, -24.85, 5.32, 2.32, .15);
        for (const x of [-1.77, 0, 1.77]) {
            set.box(0x322236, x, 3.56, -24.75, .4, 2.9, .2);
        }
        for (const x of [-2.46, 2.46]) {
            set.box(0x774339, x, 1.5, -23.64, .5, 3, 3.57);
        }
        set.box('#ff9325', 0, 2.42, -23.67, 4.65, .66, 3.6);
        set.box('#ffe152', 0, 1.27, -21.89, 4.25, 2.53, .16);
        for (let i = 0; i < 8; i++) {
            set.box('#ff8c33', random.range(-1.85,1.85), 1.31, -21.77, random.range(.05, .26), 2.5, .14);
        }
    }

    // Convection at the crucible and at each of the four pouring spouts.
    const points = [];
    for (let i = 0; i < 175; i++) {
        const a = i * Math.PI / 2;
        const r = i < 115 ? 21.45 : 0;
        points.push(Math.cos(a) * r + random.range(-1.93,1.93), random(), Math.sin(a) * r + random.range(-1.93,1.93));
    }
    const sparks = new THREE.BufferGeometry();
    sparks.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    sparks.computeBoundingSphere();
    sparks.boundingSphere.radius += 10;
    const material = new THREE.PointsMaterial({ size: .093, color: '#ffcf52', transparent: true, depthWrite: false, toneMapped: false });
    material.onBeforeCompile = shader => {
        shader.uniforms.uTime = clock;
        shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
            #include <begin_vertex>
            float life = fract(position.y + uTime * (.32 + .081 * sin(position.x)));
            transformed.y = life * (6. + 2. * cos(position.z));
            transformed.xz += vec2(sin(life * 7. + position.z), cos(life * 4. + position.x)) * life;
        `);
    };
    add(new THREE.Points(sparks, material));
}

function mesa(set, x, z, width, height, hue) {
    // The same irregular outline at each level, with erosion at the foot,
    // a cap of hard pale sandstone and a gradual dip of the strata.
    const profile = [[.82,0], [.51,.31], [.43,.39], [.4,.46], [.42,.5], [.35,.85], [.34,.92], [.36,.97], [.32,1], [0,1]];
    const segments = 9;
    const rock = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r, y)), segments);
    const vertices = rock.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
        const px = vertices.getX(i), y = vertices.getY(i), pz = vertices.getZ(i);
        const a = Math.atan2(px,pz);
        const radius = 1 + .26 * Math.cos(a * 3 + x) + .11 * Math.sin(a * 4 + z) + .06 * Math.sin(y * 6 + a);
        const tilt = px * Math.sin(x) * .16 + .13 * pz * Math.cos(x + z);
        vertices.setXYZ(i, radius * px + y * .065, y * (1 + tilt), pz * radius);
    }
    const faces = rock.toNonIndexed();
    faces.computeVertexNormals();
    const bands = [0xbb5940, 0x9c4337, 0xc45128, 0xf28559, hue, 0xe6854e, 0xb24933, 0xec8f50, 0xffaf68];
    const colors = new Uint32Array(faces.attributes.position.count);
    for (let i = 0; i < colors.length; i++) colors[i] = bands[Math.floor(i / 6) % bands.length];
    faces.setAttribute('strata', new THREE.BufferAttribute(colors, 1));
    set.put(faces, hue, x, 0, z, width, height, width * .8);
}

function cactus(set, x, z, h) {
    set.tank(0x328c6a, x, h * .5, z, h * .19, h, h * .19);
    set.rock(0x60b869, x, h, z, h * .19, h * .15, h * .19);
    for (const sign of [-1, 1]) {
        const y = (.45 + sign * .095) * h;
        set.tank(0x4ca561, x + sign * h * .14, y, z, h * .14, h * .33, h * .14, Math.PI / 2);
        set.tank(0x4ca561, x + sign * h * .29, y + h * .14, z, h * .14, h * .35, h * .14);
    }
    set.rock('#ea4652', x + h * .29, h * .87, z, h * .17, h * .14, h * .17);
}

function train() {
    const set = new SetPieces();
    for (let i = 0; i < 4; i++) {
        const x = -i * 3.94;
        for (const dx of [-1.22, 1.22]) {
            set.box(0x292335, x + dx, .56, 0, .74, .69, 1.37);
            for (const sign of [-1, 1]) set.rock(0x9f4e3b, x + dx, .56, sign * .71, .58, .58, .14);
        }
        set.box(0x3e3341, x, .94, 0, 3.97, .3, 1.5);
        if (!i) {
            set.tank(0x386069, x + .59, 1.71, 0, 1.24, 2.44, 1.24, Math.PI / 2);
            set.tank(0x342b39, x + 1.15, 2.48, 0, .48, .85, .48);
            set.tank(0x764431, x + 1.15, 2.92, 0, .71, .31, .71);
            set.rock('#fff5b4', x + 1.82, 1.72, 0, .36, .51, .51);
            set.box(0xb72e24, x - 1.13, 1.96, 0, 1.43, 1.88, 1.61);
            set.box(0x81d8e6, x - 1.13, 2.34, 0, .92, .74, 1.64);
            set.box(0x562633, x - 1.13, 2.96, 0, 1.74, .24, 1.86);
        } else {
            set.box(0x943e36, x, 1.66, 0, 3.64, 1.12, 1.55);
            for (const dx of [-1.56, 0, 1.56]) set.box(0xde924c, x + dx, 1.66, 0, .19, 1.14, 1.65);
            set.rock(0x543d42, x, 2.21, 0, 3.57, .81, 1.58);
        }
    }
    return set.mesh();
}

function canyon(set, random, add) {
    for (let side = 0; side < 4; side++) {
        set.side = side * Math.PI / 2;
        for (let i = -4; i <= 4; i++) {
            const h = random.range(7, 24), x = i * 19;
            const hue = random.pick([0xbd5440, 0xd57343, 0xc95424]);
            mesa(set, x, -72, random.range(14, 23), h, hue);
            if (i % 2) mesa(set, x + 9, -64, 7.3, h * 1.21, hue);
        }
        for (let i = -3; i <= 3; i++) {
            const h = random.range(3, 11), x = i * 12 + random.range(-1.5, 1.5);
            mesa(set, x, -43, random.range(8, 15), h, 0xda7340);
            if (i % 2) mesa(set, x + 4, -41, 5, h * 1.48, 0xd87940);
        }
        for (let i = -5; i <= 5; i++) {
            const radius = random.range(.7, 3.32), x = i * 5 + random();
            set.rock(0xb75438, x, .11, -34, radius * 2.7, radius * 1.72, radius * 1.86, random.range(-.32,.32));
            set.rock(0xed9351, x + 1, .06, -32, radius * 1.42, radius * .89, radius * 1.62);
            cactus(set, x + 1.28, -25.24, random.range(1.43, 3.85));
        }
    }
    // Telegraph poles and a little ore train on a track along the rim.
    set.side = 0;
    for (const x of [-55, 55]) mesa(set, x, -28, 15, 8, 0xb95938);
    for (const sign of [-1, 1]) set.box(0x67534a, 0, .16, -28 + sign * .62, 112, .21, .12);
    for (let i = -55; i < 56; i++) {
        set.box(0x773f31, i, .06, -28, .36, .15, 2.03);
        if (!(i % 10)) {
            set.box(0x693829, i, 2, -30, .27, 4, .27);
            set.box(0x6a4835, i, 3.61, -30, 2, .22, .23);
            if (i < 50) set.box(0x523339, i + 5, 3.9, -30, 10, .07, .07);
        }
    }
    const engine = train();
    add(engine, t => {
        engine.position.set((t * 5.2 + 41) % 147 - 68, 0, -28);
    });
}

const build = { City: city, Foundry: foundry, Canyon: canyon, Castle: castle, Fleet: fleet, Station: station };

export class Venue {
    constructor(data, theme, seed) {
        this.group = new THREE.Group();
        this.group.name = theme;
        this.group.position.set(data.width / 2, data.waterLevel, data.width / 2);
        this.group.scale.setScalar(data.width / 48);
        this.clock = { value: 0 };
        this.motion = [];
        const add = (mesh, move) => {
            this.group.add(mesh);
            if (move) this.motion.push(move);
        };
        add(floor(theme, this.clock));
        const set = new SetPieces();
        build[theme](set, seeded(seed), add, this.clock);
        add(set.mesh(theme !== 'Station', theme === 'City'));
        this.update(0, 0);
    }

    update(dt, time) {
        this.clock.value = time;
        for (const move of this.motion) move(time);
    }

    dispose() {
        disposeTree(this.group);
    }
}
