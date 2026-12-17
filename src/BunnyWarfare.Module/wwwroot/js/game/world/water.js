// The sea: animated waves, colour by depth (shallow turquoise to deep blue, from a height texture of the island), moving foam at the coast,
// sun glint and a fresnel sky reflection. The moon has no sea but a faint violet haze at the "water level" (below it is the void).
import * as THREE from 'three';
import { GLSL_NOISE } from './util.js';

const STYLES = {
    Meadow: { shallow: '#5cfbd8', deep: '#1686b8', far: '#328cb6', foam: '#eeffff', sky: '#bfe4fb', opacity: 0.96 },
    Snow: { shallow: '#82ecff', deep: '#215c92', far: '#447aa1', foam: '#f2fbff', sky: '#dfecf6', opacity: 0.95 },
    Desert: { shallow: '#64ffdc', deep: '#0b94ac', far: '#2894ae', foam: '#fffdda', sky: '#f6e3bb', opacity: 0.96 },
    Autumn: { shallow: '#75e9d1', deep: '#28789d', far: '#447a96', foam: '#fff6e6', sky: '#f2d8b0', opacity: 0.95 },
    Jungle: { shallow: '#52f7c5', deep: '#108792', far: '#1f8390', foam: '#f2fff8', sky: '#cfeedd', opacity: 0.96 },
};

/**
 * Lava: crust plates drifting on glowing rivers, bright cracks, popping bubbles (unlit, it is its own light). For the sea of the volcano
 * (mesh at the level of the sea) and the pool in the caldera (pool = true: a little brighter, faster).
 */
export function lavaMaterial(uniforms, pool = false) {
    return new THREE.ShaderMaterial({
        uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), uTime: uniforms.uTime, uPool: { value: pool ? 1 : 0 } },
        fog: true,
        vertexShader: /* glsl */ `
            #include <common>
            #include <fog_pars_vertex>
            uniform float uTime;
            varying vec3 vW;
            void main() {
                vec4 world = modelMatrix * vec4(position, 1.0);
                world.y += sin(world.x * 0.4 + uTime * 0.6) * 0.04 + sin(world.z * 0.33 - uTime * 0.45) * 0.04;
                vW = world.xyz;
                vec4 mvPosition = viewMatrix * world;
                gl_Position = projectionMatrix * mvPosition;
                #include <fog_vertex>
            }`,
        fragmentShader: /* glsl */ `
            #include <common>
            #include <fog_pars_fragment>
            uniform float uTime;
            uniform float uPool;
            varying vec3 vW;
            ${GLSL_NOISE}
            void main() {
                vec2 p = vW.xz;
                float t = uTime * (1.0 + uPool);
                vec2 flow = vec2(t * 0.05, t * 0.03);
                float warp = bwFbm(p * 0.09 + flow * 0.5);
                // big slow rivers of molten rock between dark crust; the crust breaks into plates of different sizes
                float river = smoothstep(0.38, 0.7, bwFbm(p * 0.05 + warp * 0.8 - flow * 0.6));
                vec3 v = bwVoronoi(p * 0.34 + flow + warp * 1.1);
                float gap = v.y - v.x;
                float blur = min(0.3, fwidth(gap));
                float crack = 1.0 - smoothstep(0.02 - blur, 0.07 + 0.08 * river + blur, gap);
                float heat = bwFbm(p * 0.21 - flow * 2.0);
                vec3 crust = mix(vec3(0.065, 0.026, 0.064), vec3(0.18, 0.045, 0.038), heat) * (0.7 + 0.6 * v.z);
                float glow = max(crack * (0.42 + 0.55 * river), river * smoothstep(0.28, 0.8, heat)) * (0.9 + 0.1 * sin(t * 2.2 + heat * 11.0));
                glow = max(glow, uPool * 0.6);
                vec3 col = mix(crust, vec3(1.35, 0.068, 0.009), smoothstep(0.03, 0.48, glow));
                col = mix(col, vec3(2.2, 0.96, 0.15), smoothstep(0.45, 1.0, glow));
                col += vec3(0.34, 0.024, 0.0) * (1.0 - smoothstep(0.0, 0.3, gap));
                vec3 b = bwVoronoi(p * 1.8 + vec2(0.0, t * 0.15));
                float pop = (1.0 - smoothstep(0.04, 0.12, b.x)) * step(0.96, fract(b.z * 13.0 + t * 0.25)) * river;
                col = mix(col, vec3(1.9, 1.3, 0.55), pop);
                col = mix(col, vec3(0.51, 0.094, 0.069), smoothstep(24.0, 110.0, length(vW - cameraPosition)) * 0.84);
                gl_FragColor = vec4(col, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                #include <fog_fragment>
            }`,
    });
}

/** The falling water of the jungle's waterfall: streaks rushing down, foam at the foot. */
export function waterfallMaterial(uniforms) {
    return new THREE.ShaderMaterial({
        uniforms: { uTime: uniforms.uTime },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
            uniform float uTime;
            varying vec2 vUv;
            ${GLSL_NOISE}
            void main() {
                float streak = bwNoise(vec2(vUv.x * 9.0, vUv.y * 3.0 + uTime * 2.6)) * 0.6 + bwNoise(vec2(vUv.x * 23.0, vUv.y * 7.0 + uTime * 4.1)) * 0.4;
                vec3 col = mix(vec3(0.45, 0.78, 0.86), vec3(1.0), smoothstep(0.45, 0.85, streak));
                float foam = smoothstep(0.18, 0.0, vUv.y);
                col = mix(col, vec3(1.0), foam);
                float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
                gl_FragColor = vec4(col, (0.62 + 0.3 * streak + foam * 0.3) * edge);
                #include <colorspace_fragment>
            }`,
    });
}

/** A height texture of the map (half floats, linear filtering) for the depth of the water; update() after a crater. */
class HeightTexture {
    constructor(data) {
        this.data = data;
        const s = data.size;
        this.array = new Uint16Array(s * s);
        this.texture = new THREE.DataTexture(this.array, s, s, THREE.RedFormat, THREE.HalfFloatType);
        this.texture.minFilter = THREE.LinearFilter;
        this.texture.magFilter = THREE.LinearFilter;
        this.texture.wrapS = this.texture.wrapT = THREE.ClampToEdgeWrapping;
        this.update(0, s - 1, 0, s - 1);
    }

    update(minX, maxX, minZ, maxZ) {
        const s = this.data.size, h = this.data.heights;
        for (let iz = Math.max(0, minZ); iz <= Math.min(s - 1, maxZ); iz++) {
            for (let ix = Math.max(0, minX); ix <= Math.min(s - 1, maxX); ix++) {
                this.array[iz * s + ix] = THREE.DataUtils.toHalfFloat(h[iz * s + ix]);
            }
        }
        this.texture.needsUpdate = true;
    }

    dispose() {
        this.texture.dispose();
    }
}

/** A flat disc (y = 0) of concentric rings whose spacing grows outwards. */
function ringDisc(cx, cz, radius, segments) {
    const radii = [0];
    let r = 0, step = 0.7;
    while (r < radius) {
        r += step;
        step *= 1.045;
        radii.push(Math.min(r, radius));
    }
    const positions = [cx, 0, cz];
    for (let i = 1; i < radii.length; i++) {
        for (let k = 0; k < segments; k++) {
            const a = (k / segments) * Math.PI * 2;
            positions.push(cx + Math.cos(a) * radii[i], 0, cz + Math.sin(a) * radii[i]);
        }
    }
    const index = [];
    const at = (ring, k) => 1 + (ring - 1) * segments + (k % segments);
    for (let k = 0; k < segments; k++) index.push(0, at(1, k + 1), at(1, k));
    for (let ring = 1; ring < radii.length - 1; ring++) {
        for (let k = 0; k < segments; k++) {
            const a = at(ring, k), b = at(ring, k + 1), c = at(ring + 1, k), d = at(ring + 1, k + 1);
            index.push(a, b, c, b, d, c);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(index);
    g.computeBoundingSphere();
    return g;
}

export class Water {
    /** sun: direction towards the sun (normalised). */
    constructor(data, theme, uniforms, sunDirection, reach) {
        this.data = data;
        this.theme = theme;
        this.group = new THREE.Group();
        const W = data.width;
        if (theme === 'Volcano') {
            // the sea of the volcano is lava: same level, same rule (falling in ends a bunny), its own glow
            this.heights = null;
            const lava = new THREE.Mesh(ringDisc(W / 2, W / 2, reach * 2.3, 128), lavaMaterial(uniforms));
            lava.position.y = data.waterLevel;
            lava.name = 'lava';
            lava.renderOrder = 2;
            lava.frustumCulled = false;
            this.mesh = lava;
            this.group.add(lava);
            // the glow of the lava lights the island from below
            const light = new THREE.HemisphereLight(0x3a2a40, 0xff5a1a, 0.55);
            this.group.add(light);
            return;
        }
        if (theme === 'Moon') {
            this.heights = null;
            // the void below the island: a glowing violet mist at the level where bunnies are lost, thicker away from the island
            const haze = new THREE.Mesh(
                ringDisc(W / 2, W / 2, reach * 2.3, 96),
                new THREE.ShaderMaterial({
                    transparent: true, depthWrite: false, fog: false,
                    uniforms: { uTime: uniforms.uTime, uCenter: { value: new THREE.Vector2(W / 2, W / 2) }, uWidth: { value: W } },
                    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
                    fragmentShader: `uniform float uTime; uniform vec2 uCenter; uniform float uWidth; varying vec3 vW; ${GLSL_NOISE}
                        void main(){ float d = length(vW.xz - uCenter) / uWidth; float n = bwFbm(vW.xz * 0.05 + uTime * 0.03);
                        float a = (0.1 + 0.16 * n) * smoothstep(0.3, 0.75, d) * (1.0 - smoothstep(2.0, 4.5, d));
                        gl_FragColor = vec4(mix(vec3(0.16, 0.09, 0.3), vec3(0.42, 0.28, 0.75), n), a); }`,
                }));
            haze.position.y = data.waterLevel - 3.5;
            haze.renderOrder = 2;
            this.mesh = haze;
            this.group.add(haze);
            return;
        }
        const style = STYLES[theme] ?? STYLES.Meadow;
        this.heights = new HeightTexture(data);
        // a disc of rings around the island, fine in the middle and coarse far out, that reaches the sky (the fog hides its rim)
        const geometry = ringDisc(W / 2, W / 2, reach * 2.3, 128);

        this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
        Object.assign(this.uniforms, {
            uTime: uniforms.uTime,
            uWind: uniforms.uWind,
            uLevel: { value: data.waterLevel },
            uHeights: { value: this.heights.texture },
            uTexel: { value: 1 / data.size },
            uMapWidth: { value: W },
            uSun: { value: sunDirection.clone().normalize() },
            uShallow: { value: new THREE.Color(style.shallow) },
            uDeep: { value: new THREE.Color(style.deep) },
            uFar: { value: new THREE.Color(style.far) },
            uFoam: { value: new THREE.Color(style.foam) },
            uSky: { value: new THREE.Color(style.sky) },
            uOpacity: { value: style.opacity },
        });
        const material = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            transparent: true,
            depthWrite: false,
            fog: true,
            vertexShader: /* glsl */ `
                #include <common>
                #include <fog_pars_vertex>
                uniform float uTime;
                uniform vec2 uWind;
                uniform float uLevel;
                varying vec3 vWorld;
                varying vec3 vNormalW;
                vec3 wave(vec2 p, vec2 dir, float freq, float amp, float speed, inout vec3 n) {
                    float ph = dot(p, dir) * freq + uTime * speed;
                    float s = sin(ph), c = cos(ph);
                    n.xz -= dir * (amp * freq * c);
                    return vec3(0.0, amp * s, 0.0);
                }
                void main() {
                    vec4 world = modelMatrix * vec4(position, 1.0);
                    vec3 n = vec3(0.0, 1.0, 0.0);
                    float storm = 0.6 + length(uWind) * 0.12;
                    vec3 d = vec3(0.0);
                    d += wave(world.xz, normalize(vec2(0.8, 0.6)), 0.35, 0.07 * storm, 1.2, n);
                    d += wave(world.xz, normalize(vec2(-0.5, 0.85)), 0.62, 0.04 * storm, 1.9, n);
                    d += wave(world.xz, normalize(vec2(0.2, -1.0)), 1.15, 0.02 * storm, 2.7, n);
                    world.xyz += d;
                    world.y = uLevel + d.y;
                    vWorld = world.xyz;
                    vNormalW = normalize(n);
                    vec4 mvPosition = viewMatrix * world;
                    gl_Position = projectionMatrix * mvPosition;
                    #include <fog_vertex>
                }`,
            fragmentShader: /* glsl */ `
                #include <common>
                #include <fog_pars_fragment>
                uniform float uTime;
                uniform float uLevel;
                uniform sampler2D uHeights;
                uniform float uTexel;
                uniform float uMapWidth;
                uniform vec3 uSun;
                uniform vec3 uShallow, uDeep, uFar, uFoam, uSky;
                uniform float uOpacity;
                varying vec3 vWorld;
                varying vec3 vNormalW;
                ${GLSL_NOISE}
                float groundAt(vec2 p) {
                    // The corners of the terrain grid are the centres of the corner texels.
                    vec2 q = clamp(p, 0.0, uMapWidth);
                    vec2 uv = (q / uMapWidth) * (1.0 - uTexel) + 0.5 * uTexel;
                    float floorY = texture2D(uHeights, uv).r;
                    return mix(floorY, uLevel - 5.5, smoothstep(0.0, 22.0, length(p - q)));
                }
                void main() {
                    vec2 p = vWorld.xz;
                    float depth = vWorld.y - groundAt(p);
                    float breakup = bwNoise(p * 1.5 + uTime * 0.32);
                    float ripple = bwNoise(vec2(p.x * 1.45 + p.y * 0.55, p.y * 2.3) - uTime * 0.45);
                    vec3 n = normalize(vNormalW + vec3(breakup - 0.5, 0.0, ripple - 0.5) * 0.13);
                    vec3 view = normalize(cameraPosition - vWorld);
                    float distance = length(cameraPosition.xz - vWorld.xz);

                    // Broad bands of colour from the reef to open sea, with short, broken glints.
                    float drift = bwNoise(p * 0.16 + uTime * 0.055);
                    float bank = smoothstep(0.12, 3.7, depth + drift * 0.85);
                    vec3 col = mix(uShallow, uDeep, bank);
                    col = mix(col, uFar, smoothstep(uMapWidth * 0.65, uMapWidth * 2.2, distance));
                    col *= 0.87 + 0.22 * smoothstep(0.37, 0.57, drift);
                    float visible = 1.0 - smoothstep(0.075, 0.4, length(fwidth(p)));
                    float fresnel = pow(clamp(1.0 - vNormalW.y * view.y, 0.0, 1.0), 3.0);
                    col = mix(col, uSky, fresnel * 0.48);
                    vec3 h = normalize(uSun + view);
                    float spec = pow(max(dot(n, h), 0.0), 108.0);
                    float glint = smoothstep(0.8, 0.94, ripple * 0.72 + breakup * 0.28);
                    col += vec3(0.92, 0.98, 1.0) * (glint * 0.2 + spec * (0.22 + glint * 1.55)) * visible;

                    // Follow the moving waterline. Filter the rolling ribbons by screen size so
                    // they stay readable from the map view without flickering on steep cliffs.
                    vec2 shoreSlope = vec2(dFdx(depth), dFdy(depth)) /
                        max(vec2(0.001), vec2(length(dFdx(p)), length(dFdy(p))));
                    float grade = clamp(length(shoreSlope), 0.16, 1.4);
                    float surf = smoothstep(0.14, 0.63, grade);
                    float shore = depth + 0.14 * grade * (breakup - 0.5);
                    float aa = clamp(fwidth(depth) * 0.68, 0.015, 0.12);
                    float rim = 1.0 - smoothstep(0.11 * grade - aa, 0.17 * grade + aa, shore);
                    float roll = abs(fract(shore * 1.45 + uTime * 0.24 + drift * 0.76) - 0.5);
                    float crest = 1.0 - smoothstep(0.027, 0.082 + aa, roll);
                    float foam = max(rim * (0.54 + 0.46 * surf),
                        crest * surf * smoothstep(0.21, 0.52, breakup) * (1.0 - smoothstep(0.3, 1.45, depth)));
                    col = mix(col, uFoam * 1.8, foam);

                    float alpha = mix(0.55, uOpacity, smoothstep(0.0, 1.9, depth));
                    alpha = max(alpha, foam);
                    alpha = mix(alpha, 1.0, smoothstep(uMapWidth, uMapWidth * 2.0, distance));
                    // the water ends softly at the coast
                    alpha *= smoothstep(-0.21, -0.02, depth);
                    gl_FragColor = vec4(col, alpha);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                    #include <fog_fragment>
                }`,
        });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.name = 'water';
        this.mesh.renderOrder = 2;
        this.mesh.frustumCulled = false;
        this.group.add(this.mesh);
    }

    /** After a crater: the depth changes where the ground was dug. */
    crater(region) {
        this.heights?.update(region.minX - 1, region.maxX + 1, region.minZ - 1, region.maxZ + 1);
    }

    dispose() {
        this.heights?.dispose();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
