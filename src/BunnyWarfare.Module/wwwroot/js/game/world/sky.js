// The sky of a theme: a gradient dome with the sun, drifting puffy clouds, and for the moon a starfield and the Earth.
import * as THREE from 'three';
import { GLSL_NOISE, merge, paint, seeded } from './util.js';

export const SKIES = {
    Castle: { top: '#3382da', horizon: '#d8f6fb', bottom: '#97c6dc', sun: '#fffaeb', glow: '#ffeba6', fog: '#b3d5e0', clouds: true, cloud: ['#b2c4ea', '#f4f4ff', '#fffde6'] },
    Station: { top: '#05041b', horizon: '#302364', bottom: '#08052d', sun: '#ffffff', glow: '#86daff', fog: '#21194c', clouds: false },
    Fleet: { top: '#1684c8', horizon: '#ffe6ad', bottom: '#88d5ed', sun: '#ffefc5', glow: '#ffbb5c', fog: '#ffdaae', clouds: true, cloud: ['#efa18c', '#ffedca', '#fffce1'], cloudCount: 7 },
    City: { top: '#211d64', horizon: '#f196b3', bottom: '#61549e', sun: '#ffefbf', glow: '#ff935c', fog: '#9e83cc', clouds: true, cloud: ['#614593', '#c471a6', '#ffb7b1'], cloudCount: 6 },
    Foundry: { top: '#162039', horizon: '#c17762', bottom: '#814234', sun: '#fff2bf', glow: '#fc8442', fog: '#936a6c', clouds: true, cloud: ['#3b3046', '#775064', '#ca8061'], cloudCount: 10 },
    Canyon: { top: '#1592d8', horizon: '#ffd7a0', bottom: '#d2835a', sun: '#fffce1', glow: '#ffda87', fog: '#ffc28c', clouds: true, cloud: ['#ffbd91', '#fff1c8', '#fffde6'], cloudCount: 6 },
    Meadow: { top: '#2184ee', horizon: '#afebff', bottom: '#afebff', sun: '#fff1c9', glow: '#ffe3a0', fog: '#afebff', clouds: true },
    Snow: { top: '#4f80c4', horizon: '#cde4fa', bottom: '#cde4fa', sun: '#ffffff', glow: '#e9f2ff', fog: '#cde4fa', clouds: true },
    Desert: { top: '#3f94d8', horizon: '#ffdfa8', bottom: '#ffdfa8', sun: '#fff0c0', glow: '#ffc773', fog: '#ffdfa8', clouds: true, cloud: ['#ffdaaf', '#fff2dd', '#fffff6'] },
    Moon: { top: '#090929', horizon: '#231950', bottom: '#0b0925', sun: '#ffffff', glow: '#7a86b8', fog: '#0b0925', clouds: false },
    // a golden afternoon in the autumn wood
    Autumn: { top: '#728cde', horizon: '#ffc591', bottom: '#ffc591', sun: '#ffe2a8', glow: '#ffb45a', fog: '#ffc591', clouds: true, cloud: ['#f6b6a4', '#ffecce', '#fff8f0'] },
    // smoke and ash over the volcano: a dark red sky, a sun like an ember, heavy grey clouds
    Volcano: { top: '#352246', horizon: '#e9784e', bottom: '#e9784e', sun: '#ffb070', glow: '#ff6a2a', fog: '#e9784e', clouds: true, cloud: ['#602f4c', '#9c525f', '#dc806a'], cloudCount: 9 },
    // hot and humid: a bright hazy sky over the jungle
    Jungle: { top: '#138cd6', horizon: '#adf0db', bottom: '#adf0db', sun: '#fffbe0', glow: '#fff2b0', fog: '#adf0db', clouds: true, cloudCount: 8 },
};

export function skyOf(theme) {
    return SKIES[theme] ?? SKIES.Meadow;
}

function cloudGeometry(random, colours = ['#c5ddff', '#edfaff', '#ffffff']) {
    const parts = [];
    const puffs = 5 + Math.floor(random() * 4);
    for (let i = 0; i < puffs; i++) {
        const k = i / (puffs - 1) - 0.5;
        const r = 1.55 + (1 - 2 * Math.abs(k)) * random.range(1.6, 3.2);
        const g = new THREE.IcosahedronGeometry(r, 2);
        g.scale(1.38, 0.88, 1);
        g.translate(k * 16, r * 0.67, random.range(-1.3, 1.3));
        parts.push(paint(g, (x, y) => (y < 0.2 ? colours[0] : y < 1.3 ? colours[1] : colours[2])));
    }
    return merge(parts);
}

/** A slowly turning planet. Sample continents and cloud streams on the sphere to avoid a UV seam. */
function earthMesh() {
    return new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
        toneMapped: false,
        vertexShader: `
            varying vec3 vSphere, vEye, vNormal;
            void main() {
                vSphere = position;
                vNormal = normalMatrix * normal;
                vec4 mv = modelViewMatrix * vec4(position, 1.0);
                vEye = -mv.xyz;
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: `
            varying vec3 vSphere, vEye, vNormal;
            ${GLSL_NOISE}
            void main() {
                vec3 p = normalize(vSphere);
                vec2 uv = p.xy + vec2(p.z, -p.z * 0.52);
                float height = bwFbm(uv * 2.45 + p.z * p.y);
                vec3 ocean = mix(vec3(0.015, 0.07, 0.41), vec3(0.02, 0.48, 0.78), smoothstep(0.27, 0.58, height));
                vec3 land = mix(vec3(0.09, 0.5, 0.28), vec3(0.71, 0.73, 0.25), smoothstep(0.57, 0.86, height));
                vec3 col = mix(ocean, land, smoothstep(0.55, 0.57, height));
                float clouds = bwFbm(uv * vec2(3.0, 14.0) + height * 2.0);
                col = mix(col, vec3(0.89, 0.98, 1.0), max(smoothstep(0.59, 0.73, clouds), smoothstep(0.84, 0.9, abs(p.y))));
                vec3 n = normalize(vNormal);
                float lit = smoothstep(-0.2, 0.25, dot(n, normalize(vec3(-0.7, 0.64, 0.44))));
                col *= mix(vec3(0.1, 0.12, 0.28), vec3(1.0), lit);
                float halo = pow(1.0 - clamp(dot(n, normalize(vEye)), 0.0, 1.0), 2.5);
                gl_FragColor = vec4(mix(col, vec3(0.45, 0.95, 1.0), halo), 1.0);
                #include <colorspace_fragment>
            }`,
    }));
}

function starField(center, radius, count, random) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
        const u = random() * 1.9 - 0.9, a = random() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        positions[i * 3] = center.x + radius * s * Math.cos(a);
        positions[i * 3 + 1] = radius * u;
        positions[i * 3 + 2] = center.z + radius * s * Math.sin(a);
        c.setHSL(0.55 + random() * 0.15, 0.4, 0.65 + random() * 0.35);
        colors.set([c.r, c.g, c.b], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const stars = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false }));
    stars.name = 'stars';
    stars.renderOrder = -1;
    return stars;
}

export class Sky {
    constructor(theme, center, radius, sunDirection, seed) {
        const style = skyOf(theme);
        const space = theme === 'Moon' || theme === 'Station';
        this.group = new THREE.Group();
        this.radius = radius;
        this.center = center.clone();
        const random = seeded(seed);

        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(radius, 48, 24),
            new THREE.ShaderMaterial({
                side: THREE.BackSide,
                depthWrite: false,
                fog: false,
                toneMapped: false,
                uniforms: {
                    uTop: { value: new THREE.Color(style.top) },
                    uHorizon: { value: new THREE.Color(style.horizon) },
                    uBottom: { value: new THREE.Color(style.bottom) },
                    uSunColor: { value: new THREE.Color(style.sun) },
                    uGlow: { value: new THREE.Color(style.glow) },
                    uSun: { value: sunDirection.clone().normalize() },
                    uMoon: { value: space ? 1 : 0 },
                },
                vertexShader: /* glsl */ `
                    varying vec3 vDir;
                    void main() {
                        vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }`,
                fragmentShader: /* glsl */ `
                    uniform vec3 uTop, uHorizon, uBottom, uSunColor, uGlow, uSun;
                    uniform float uMoon;
                    varying vec3 vDir;
                    void main() {
                        vec3 d = normalize(vDir);
                        float h = d.y;
                        vec3 c = h > 0.0 ? mix(uHorizon, uTop, pow(min(1.0, h * 1.9), 0.55)) : mix(uHorizon, uBottom, min(1.0, -h * 5.0));
                        if (uMoon > 0.5) {
                            float belt = h - d.x * 0.32 - sin(4.0 * d.z + d.x) * 0.13;
                            c += vec3(0.033, 0.008, 0.09) * exp(-44.0 * belt * belt) * smoothstep(-0.15, 0.2, h);
                        }
                        float s = max(dot(d, normalize(uSun)), 0.0);
                        c += uGlow * pow(s, 8.0) * (0.35 - uMoon * 0.2);
                        c += uGlow * pow(s, 64.0) * 0.5;
                        c = mix(c, uSunColor * 1.6, smoothstep(0.9975, 0.9988, s));
                        gl_FragColor = vec4(c, 1.0);
                        #include <colorspace_fragment>
                    }`,
            }));
        dome.position.copy(center);
        dome.renderOrder = -2;
        dome.frustumCulled = false;
        this.group.add(dome);
        this.dome = dome;

        this.clouds = null;
        if (style.clouds) {
            const geometries = [cloudGeometry(random, style.cloud), cloudGeometry(random, style.cloud), cloudGeometry(random, style.cloud)];
            const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
            this.cloudSets = [];
            const perSet = style.cloudCount ?? (theme === 'Snow' ? 7 : theme === 'Desert' ? 3 : 6);
            for (const geometry of geometries) {
                const mesh = new THREE.InstancedMesh(geometry, material, perSet);
                mesh.frustumCulled = false;
                const items = [];
                for (let i = 0; i < perSet; i++) {
                    const angle = (i + (this.cloudSets.length + random()) / geometries.length) * Math.PI * 2 / perSet;
                    const dist = radius * random.range(0.2, 0.27);
                    items.push({
                        angle, dist, y: center.y + dist * random.range(0.09, 0.26),
                        s: dist * random.range(0.008, 0.018), speed: random.range(0.6, 1.4),
                    });
                }
                this.cloudSets.push({ mesh, items });
                this.group.add(mesh);
            }
            this.cloudMaterial = material;
            this.clouds = true;
            this.updateClouds(0, new THREE.Vector2(1, 0.4));
        }

        if (space) this.group.add(starField(center, radius * 0.9, 2600, random));
        if (theme === 'Moon') {
            const earth = earthMesh();
            earth.scale.setScalar(radius * 0.085);
            const dir = new THREE.Vector3(-0.55, 0.1, 0.72).normalize();
            earth.position.copy(center).addScaledVector(dir, radius * 0.8);
            this.earth = earth;
            this.group.add(earth);
        }
    }

    updateClouds(dt, wind) {
        if (!this.clouds) return;
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
        const up = new THREE.Vector3(0, 1, 0);
        for (const set of this.cloudSets) {
            set.items.forEach((c, i) => {
                // Project the wind onto a ring: a cloud never drifts over the bird's-eye camera.
                const along = wind.y * Math.cos(c.angle) - wind.x * Math.sin(c.angle);
                c.angle += (0.45 + along * 0.36) * c.speed * dt / c.dist;
                q.setFromAxisAngle(up, Math.PI / 2 - c.angle);
                s.set(c.s, c.s, c.s);
                p.set(this.center.x + Math.cos(c.angle) * c.dist, c.y, this.center.z + Math.sin(c.angle) * c.dist);
                m.compose(p, q, s);
                set.mesh.setMatrixAt(i, m);
            });
            set.mesh.instanceMatrix.needsUpdate = true;
        }
    }

    update(dt, time, wind) {
        this.updateClouds(dt, wind);
        if (this.earth) this.earth.rotation.y += dt * 0.02;
    }

    dispose() {
        this.group.traverse(o => {
            if (o.isInstancedMesh) o.dispose();
            o.geometry?.dispose?.();
            if (o.material) o.material.dispose();
        });
    }
}
