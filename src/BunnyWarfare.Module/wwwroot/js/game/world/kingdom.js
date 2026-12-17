import * as THREE from 'three';

// Both waters use the same swell. Their shorelines and colours are local to
// each layout. Foam follows the hulls on the sea and the banks of the moat.
const waves = /* glsl */ `
    float t = uTime * .68;
    vec2 wave = p * vec2(.64,1.64);
    float swell = bwNoise(wave * .21 + vec2(t * .17, t * .46));
    float crest = bwNoise(wave + vec2(0., t) + 2. * swell);
    float spark = pow(smoothstep(.71,.96,crest), 2.);
    vec3 gleam = vec3(.52,.97,.99);
`;

export const sea = waves + /* glsl */ `
    vec2 hull = vec2(abs(abs(p.x) - 11.04), p.x < 0. ? -p.y : p.y);
    float bow = clamp((hull.y - 11.) / 10.36,0.,1.);
    float d = max(hull.x - 6.72 * sqrt(1. - bow), abs(hull.y) - 21.36);
    float shore = 1. - smoothstep(.16, 3.9, d + swell);
    float horizon = smoothstep(25.,103.,length(p));
    float deep = bwNoise(p * .081 + swell * .27);
    vec3 col = mix(vec3(.002,.128,.39),vec3(.012,.49,.59), .39 * deep + .43 * swell + .18 * crest);
    col = mix(col, vec3(.012,.169,.47), horizon);
    col += vec3(.05,.37,.31) * shore;
    float lip = abs(d - .35 - .46 * (crest - .45));
    col = mix(col, gleam, .84 * (1. - smoothstep(.1,.48,lip)));
    col += (1. - horizon) * (spark * .73 + shore * .24 * crest) * gleam;
`;

export const moat = waves + /* glsl */ `
    vec2 edge = abs(p);
    float hill = bwNoise(p * .14);
    float radius = max(edge.x,edge.y) + hill * 1.45;
    vec3 lake = mix(vec3(.009,.17,.24),vec3(.027,.68,.67),.4 * swell + .4 * hill + .2 * crest);
    lake += gleam * (spark * .47 + smoothstep(24.4,26.8,radius + .37 * crest) * .78);
    vec2 field = p * .102 + hill * .053;
    float furrow = .5 + .5 * sin(field.x * 31.4);
    vec3 crop = mix(vec3(.146,.414,.106), vec3(.64,.62,.161),bwHash(floor(field)));
    crop *= .8 + .13 * furrow + .34 * hill;
    float lane = min(edge.x,edge.y) + .36 * sin(radius * .57);
    crop = mix(crop, vec3(.77,.51,.22), 1. - smoothstep(1.23,1.56, lane));
    vec3 grass = mix(vec3(.206,.535,.12), crop, smoothstep(28.,33.,radius));
    grass = mix(vec3(.92,.62,.24),grass,smoothstep(26.5,27.4,radius));
    vec3 col = mix(lake, grass, smoothstep(26.3,26.42,radius));
`;

const cone = new THREE.ConeGeometry(.5, 1, 8).toNonIndexed();
const pyramid = new THREE.ConeGeometry(.5, 1, 4).rotateY(Math.PI / 4).toNonIndexed();
const mill = new THREE.CylinderGeometry(.31,.5,1,10).toNonIndexed();

function banner(set, x, y, z, size, color) {
    set.tank(0x743937, x, y + size * .5, z, .1 * size, size, .1 * size);
    set.rock('#ffd04a', x, y + size, z, .19 * size, .22 * size, .19 * size);
    set.box(color, x + size * .35, y + .69 * size, z, .72 * size, .41 * size, .055 * size, .05);
    set.box(color, x + size * .88, y + .64 * size, z, .44 * size, .33 * size, .055 * size, -.19);
    set.box('#ffe66c', x + size * .32, y + .68 * size, z, .21 * size, .21 * size, .08 * size, Math.PI / 4);
}

function turret(set, x, y, z, height, radius, roof) {
    set.tank(0xe4c89e, x,y + height * .5,z, radius, height, radius);
    set.tank(0xa58575, x,y + height * .12,z, radius * 1.1, height * .24, radius * 1.1);
    set.tank(0xcba289, x,y + height * .9,z, radius * 1.15, height * .12, radius * 1.15);
    set.put(cone, roof, x, y + height + .33 * height, z, radius * 1.38, height * .81, radius * 1.38);
    for (const sign of [-1,1]) {
        set.box(0x563647, x + radius * sign * .21, y + height * .69, z + radius * .44, radius * .11, height * .2, radius * .07);
    }
    banner(set, x, y + height * 1.69, z, height * .41, 0xee364b);
}

function hamlet(set, x, z, roof, size) {
    const h = size * .64;
    set.box(0xe1b885, x, h * .5, z, size, h, size * .72);
    set.put(pyramid, roof, x, h + size * .24, z, size * 1.68, size * .6, size * 1.32);
    set.box(0x75463b, x + size * .24,h * 1.51,z, .14 * size,.49 * size,.14 * size);
    set.box(0x5e3342, x,h * .32,z + size * .365,.22 * size,h * .64,.1);
    for (const side of [-1,1]) {
        set.box(0x884237, x + size * .455 * side,h * .5,z + size * .36,size * .06,h,.11);
        set.box('#ffedac', x + size * .287 * side,h * .63,z + size * .36,size * .16,h * .36,.12);
    }
}

function forest(set, random, x, z, height) {
    const tint = random.pick([0x147957,0x37874c,0x649b39,0x89b931]);
    const r = height * random.range(.52,.75);
    set.box(0x783c27,x,height * .23,z,height * .14,height * .46,height * .14);
    set.put(cone, tint, x, height * .57,z,r,height * .76,r);
    set.put(cone, tint, x, height * .81,z,r * .82,height * .64,r * .82);
}

function windmill(set, add, x) {
    set.put(mill, 0xede199, x, 4.5, -42, 4.92, 9.7, 4.92);
    set.put(cone, 0xb04435, x, 10.74, -42, 4.72, 3.26, 4.72);
    set.box(0x653d35,x, 1.36,-39.62, 1.38, 2.67, .27);
    set.box(0x593745,x, 4.62,-40, 1.07, 1.39, .2);
    const rotor = set.fork();
    for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        const dx = Math.cos(a), dy = Math.sin(a);
        rotor.box(0x694030,dx * 2.68,dy * 2.68,0,5.51,.27,.25,a);
        rotor.box(0xf6eeb1,dx * 3.56 - dy * .57,dy * 3.56 + dx * .57,0,3.54,1.14,.11,a);
        for (let j = 0; j < 5; j++) {
            const r = 1.78 + j * .88;
            rotor.box(0x975340,dx * r - dy * .57,dy * r + dx * .57,.08,.096,1.21,.17,a);
        }
    }
    rotor.rock(0x83503c,0,0,0,1.18,1.18,.83);
    const mesh = rotor.mesh();
    mesh.position.set(x,8.56,-39.94).applyAxisAngle(new THREE.Vector3(0,1,0),set.side);
    mesh.rotation.y = set.side;
    add(mesh, t => { mesh.rotation.z = t * .45; });
}

export function castle(set, random, add) {
    for (let side = 0; side < 4; side++) {
        set.side = side * Math.PI / 2;
        for (let i = -4; i <= 4; i++) {
            const x = i * 19;
            const size = random.range(11,26);
            set.put(cone,0x537fa0,x,size * .5,-81,35,size,33);
            set.put(cone,0xc3ebee,x,size * .86,-81,10,size * .33,11);
            set.rock(0x64a447,x,.3,-55,31,random.range(8,21),29);
        }

        // Two opposing keeps sit beyond the village on grassy ridges.
        if (side % 2 === 0) {
            set.rock(0x547b4d, 0, 0, -55, 39, 27, 35);
            set.box(0xe6c79c, 0, 11, -55, 18, 10, 11);
            set.put(pyramid, 0x38559a, 0, 18, -55, 28, 6, 18);
            for (const dx of [-9,-3,3,9]) {
                const outer = Math.abs(dx) === 9;
                turret(set, dx, 9, outer ? -50 : -56, outer ? 8 : 13, outer ? 4.1 : 5, outer ? 0x39499b : 0x3c67bb);
            }
            for (let j = -4; j <= 4; j++) set.box(0x37264d, j * 1.6, 14, -49.47, .64, 1.66, .2);
        } else {
            windmill(set, add, 0);
        }

        for (const sign of [-1,1]) {
            for (let i = 0; i < 6; i++) hamlet(set, (5 + i * 5.3) * sign, random.range(-39,-31),
                random.pick([0xea553e, 0xc13e3a, 0x5388ad, 0xd9793c]), random.range(2.9,4.6));
            for (let i = 0; i < 20; i++) {
                const x = sign * random.range(8,43), z = random.range(-46,-40);
                forest(set, random, x, z, random.range(3.9,7.8));
            }
            for (let i = 0; i < 11; i++) {
                const x = sign * random.range(4.5,28), z = random.range(-30,-27.5);
                forest(set, random, x, z, random.range(1.88,4.05));
                set.rock(0x9bba4d,x,.1,z + .6,1.42,.97,1.21);
            }
            // Roadside watchtowers and a little bannered gate face the moat.
            turret(set, sign * 2.7, 0, -28, 3.87, 2.04, 0xb84439);
            for (let i = 0; i < 5; i++) {
                set.rock(0x8e8982, sign * (5 + i * 4.2),.1,-25.5,1.36,.74,1.11);
                const x = sign * (5.5 + i * 4.2);
                set.box(0xac6537,x,.61,-26.44,.25,1.32,.23);
                if (i < 4) {
                    for (const y of [.42,.97]) set.box(0xc78252,x + sign * 2.1,y,-26.4,4.2,.18,.16);
                }
            }
        }
        set.box(0x7f4e3a,0,2.77,-28,5.51,.79,.6);
        for (let x = -2; x <= 2; x++) set.box(0xf35435, x,2.39,-28,.76,.76,.21,Math.PI / 4);
    }
    birds(set, add, 0x463344);
}

// Square sails bulge downwind between the yards. Both sides are painted
// so a ship reads the same way when the camera orbits to the far side.
function clothGeometry() {
    const cloth = new THREE.PlaneGeometry(1,1,6,6);
    const pos = cloth.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        const curve = (.27 - y * y) * (1. - .73 * x * x);
        pos.setXYZ(i, x * (1. + y * .21), y + .33 * x * x, curve);
    }
    const front = cloth.toNonIndexed();
    const rear = front.clone();
    const back = rear.attributes.position;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < back.count; i += 3) {
        tmp.fromBufferAttribute(back,i);
        back.setXYZ(i, back.getX(i + 1), back.getY(i + 1), back.getZ(i + 1));
        back.setXYZ(i + 1,tmp.x,tmp.y,tmp.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
        ...front.attributes.position.array, ...back.array,
    ], 3));
    geo.computeVertexNormals();
    return geo;
}

const sail = clothGeometry();
const hull = new THREE.CylinderGeometry(.5,.31,1,12).rotateY(Math.PI / 2).toNonIndexed();

function galleon(set, x, z, canvas, band) {
    set.put(hull, 0x713925,x,.86,z,13.2,2.38,4.52);
    set.put(hull, 0xe9a543,x,1.98,z,13.73,.47,4.76);
    set.tank(0x93543b,x,2.22,z,13.6,.37,4.75);
    set.box(0x764035,x - 4.1,2.73,z,3.4,1.74,2.92);
    set.box(0xf4b94a,x - 4.1,3.64,z,3.7,.21,3.14);
    set.box(0x4a2d32,x + 6.63,2.5,z,4.81,.22,.21,.27);
    for (const sign of [-1,1]) {
        for (let i = -3; i <= 3; i++) {
            const pz = z + sign * (2.05 - i * i * .027);
            set.box(0x311f32,x + i * 1.21,1.26,pz,.53,.49,.43);
        }
        for (let i = 0; i < 3; i++) set.box('#ffd777', x - 5 + i * .91,3.06, z + sign * 1.47, .63,.62,.11);
    }
    for (const i of [-1,0,1]) {
        const dx = x + i * 3.72, h = i ? 8.53 : 11.46;
        set.tank(0x572e26,dx, h * .5 + 2.26, z, .24, h, .24);
        for (const sign of [-1,1]) {
            set.box(0x4b2c26,dx + sign * 1.37,5.04,z,.064,6.09,.064,sign * .46);
        }
        for (let j = 0; j < 2; j++) {
            const sw = (j ? 2.88 : 3.47) * (i ? .84 : 1);
            const sh = h * (j ? .26 : .33);
            const y = 2.3 + h * (j ? .78 : .418);
            set.put(sail, j ? band : canvas,dx,y,z,sw,sh,sw);
            set.box(0x4f3026,dx,y + sh * .52,z,sw * 1.21,.17,.17);
        }
        set.tank(0x744436,dx,h + 2.21,z,1.23,.57,1.23);
        banner(set,dx,h + 2.21,z,1.84,band);
    }
    // A black rabbit crest on the largest sail.
    set.rock(0x322744,x,6.83,z + 1,1,.95,.27);
    for (const sign of [-1,1]) set.rock(0x322744,x + sign * .24,7.44,z + .89,.33,.93,.36,sign * -.32);
}

function lighthouse(set) {
    set.rock(0x716073,0,-.52,-56,23,9.8,14);
    set.tank(0x585578,0,4.12,-56,7.89,2.2,7.89);
    for (let i = 0; i < 5; i++) {
        const r = 5.57 - i * .42;
        set.tank(i % 2 ? 0xcd3036 : 0xffedd7,0,6.27 + i * 2.15,-56,r,2.24,r);
    }
    set.tank(0x423960,0,16.06,-56,5.5,.57,5.5);
    set.tank('#fff6a2',0,17.35,-56,3.32,2.04,3.32);
    set.put(cone,0xbd3033,0,19.24,-56,5.45,2.16,5.45);
    banner(set,0,20.2,-56,2.63,0x307bd1);
}

function birds(set, add, color) {
    // All gulls share a single batch, flexing the wings at their shoulders.
    const birds = set.fork();
    for (let i = 0; i < 7; i++) {
        const x = i * 3 - 9;
        birds.rock(color,x,0,0,.81,.24,.31);
        for (const sign of [-1,1]) {
            birds.box(color,x,.11,sign * .37,.29,.12,.8);
            birds.box(color,x - .15,.11,sign * .92,.19,.09,.43,.06);
        }
    }
    const flock = birds.mesh(), clock = { value: 0 };
    flock.frustumCulled = false;
    flock.material.onBeforeCompile = shader => {
        shader.uniforms.uTime = clock;
        shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
            #include <begin_vertex>
            float phase = floor(position.x / 3. + .5);
            transformed.y += .48 * sin(uTime * 4.1 + phase * .82) * abs(position.z) + 1.23 * cos(phase * 1.84);
            transformed.z += 2.6 * sin(phase * 1.77);
        `);
    };
    add(flock, t => {
        clock.value = t;
        const a = t * .084 - .43;
        flock.rotation.y = -a;
        flock.position.set(Math.sin(a) * 47,10.5 + 1.43 * Math.sin(t * .81), -47 * Math.cos(a));
    });
}

export function fleet(set, random, add) {
    for (let side = 0; side < 4; side++) {
        set.side = side * Math.PI / 2;
        for (let i = -4; i <= 4; i++) {
            if (i % 3 === 1) continue;
            const x = 17 * i;
            const r = random.range(7,22);
            set.rock(0x6786ad, x, .29, -85, r * 2, r * .93, r * 1.33);
            set.rock(0x3d996f, x, r * .29,-85,r * 1.78,r * .56,r);
            for (let j = 0; j < 5; j++) {
                const px = x + random.range(-9,9);
                set.put(cone, 0x308061, px,r * .5,-81,3.1,random.range(3.55,7.9),3.12);
            }
        }
        if (side % 2 === 0) lighthouse(set);
        for (let i = 0; i < 11; i++) {
            const x = random.range(-34,34), z = random.range(-36,-30), r = random.range(.4,2.32);
            set.rock(0x465575,x,0,z,2.6 * r,2.25 * r,2.67 * r);
            set.rock(0x927c86,x + .51 * r,.14,z + .52 * r,2.04 * r,1.63 * r,2.69 * r);
            // Broken arcs of white water rather than a solid flat disc.
            for (let j = 0; j < 8; j++) {
                const a = j * Math.PI * .25;
                set.rock('#a3f6ff', x + Math.cos(a) * 1.36 * r, .024,z + Math.sin(a) * r * 1.27,r * .55,.16,r * .42);
            }
        }
        const ships = set.fork();
        ships.side = set.side;
        galleon(ships,17,-42,0xffebb2,side % 2 ? 0xea4646 : 0x287aca);
        galleon(ships,-19,-54,0xfff0cf,side % 2 ? 0x4f3d87 : 0x3ea8a4);
        const mesh = ships.mesh(true);
        add(mesh, t => {
            mesh.position.y = .19 * Math.sin(t * 1.13 + side);
            mesh.rotation.y = .048 * Math.sin(t * .38 + side);
        });
    }
    birds(set, add, 0xffffff);
}
