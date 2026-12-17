// The island: the height map the server sends (base64 float32), its mesh with a procedural ground shader, the craters,
// and the "skirt" around the map that carries the island on into the sea floor and the horizon (so the map has no visible edge).
// HeightAt and Crater are the same formulas as Game/Terrain.cs, so the browser digs exactly what the server dug.
import * as THREE from 'three';
import { GLSL_NOISE, fbm2, noise2 } from './world/util.js';
import { isVenue } from './world/surfaces.js';

export const CELL = 0.5;
export const BEDROCK = -6;
export const ABYSS = -12;

/** Reads the base64 of little-endian float32 values into a Float32Array. */
export function decodeHeights(base64) {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const heights = new Float32Array(bytes.length / 4);
    for (let i = 0; i < heights.length; i++) heights[i] = view.getFloat32(i * 4, true);
    return heights;
}

/** The height map and its queries. */
export class TerrainData {
    constructor(size, heights, waterLevel) {
        this.size = size;
        this.heights = heights;
        this.original = heights.slice();
        this.waterLevel = waterLevel;
        this.width = (size - 1) * CELL;
        let top = waterLevel + 1;
        for (const h of heights) if (h > top) top = h;
        this.top = top;
    }

    inside(x, z) {
        return x >= 0 && z >= 0 && x <= this.width && z <= this.width;
    }

    heightAt(x, z) {
        if (!this.inside(x, z)) return ABYSS;
        const s = this.size;
        const gx = x / CELL, gz = z / CELL;
        const ix = Math.min(Math.floor(gx), s - 2), iz = Math.min(Math.floor(gz), s - 2);
        const fx = gx - ix, fz = gz - iz;
        const h = this.heights;
        const h00 = h[iz * s + ix], h10 = h[iz * s + ix + 1];
        const h01 = h[(iz + 1) * s + ix], h11 = h[(iz + 1) * s + ix + 1];
        return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
    }

    /** Steepness like the server: 0 flat, 1 = 45°. */
    slopeAt(x, z) {
        const e = CELL;
        const dx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
        const dz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
        const n = new THREE.Vector3(-dx, 2 * e, -dz).normalize();
        return Math.sqrt(n.x * n.x + n.z * n.z) / Math.max(0.05, n.y);
    }

    /** Digs a spherical crater (Terrain.Crater) and returns the touched grid region. */
    crater(cx, cy, cz, radius) {
        const s = this.size;
        const minX = Math.max(0, Math.floor((cx - radius) / CELL));
        const maxX = Math.min(s - 1, Math.ceil((cx + radius) / CELL));
        const minZ = Math.max(0, Math.floor((cz - radius) / CELL));
        const maxZ = Math.min(s - 1, Math.ceil((cz + radius) / CELL));
        const r2 = radius * radius;
        for (let iz = minZ; iz <= maxZ; iz++) {
            for (let ix = minX; ix <= maxX; ix++) {
                const dx = ix * CELL - cx, dz = iz * CELL - cz;
                const d2 = dx * dx + dz * dz;
                if (d2 >= r2) continue;
                const bottom = Math.fround(Math.max(BEDROCK, cy - Math.sqrt(r2 - d2)));
                const i = iz * s + ix;
                if (this.heights[i] > bottom) this.heights[i] = bottom;
            }
        }
        return { minX, maxX, minZ, maxZ };
    }
}

// ---------------------------------------------------------------- the ground shader

/** The colours of the ground of each theme (the shader mixes them with noise by height, slope and water). */
const PALETTES = {
    Meadow: {
        grassA: '#50aa57', grassB: '#a7d54b', grassDry: '#c9d856', dirt: '#c58a51', sand: '#ffda91', wetSand: '#d59b60', seabed: '#b5c997',
        rock: '#bd8d66', rockDark: '#735061', snow: '#f4f8fb', scorch: '#2b1d14', soil: '#9e5534',
    },
    Snow: {
        grassA: '#edfaff', grassB: '#c0d8ff', grassDry: '#a1d9f1', dirt: '#8a8f95', sand: '#aff1ff', wetSand: '#86c0ee', seabed: '#479bcd',
        rock: '#8daccb', rockDark: '#44527c', snow: '#ffffff', scorch: '#2a2a2e', soil: '#716480',
    },
    Desert: {
        grassA: '#e8c27c', grassB: '#f0cf8e', grassDry: '#d9a965', dirt: '#b77d45', sand: '#f3dca4', wetSand: '#c09a5f', seabed: '#d9c28c',
        rock: '#bf7243', rockDark: '#86462a', snow: '#fff3dc', scorch: '#3a2414', soil: '#9a5e34',
    },
    Moon: {
        grassA: '#9a9fc1', grassB: '#b6bedd', grassDry: '#817eac', dirt: '#68668a', sand: '#8e8e96', wetSand: '#5d5d66', seabed: '#3b3b44',
        rock: '#7476aa', rockDark: '#45416c', snow: '#d6d6dc', scorch: '#1c1c22', soil: '#55555e',
    },
    Autumn: {
        grassA: '#95a444', grassB: '#e0b544', grassDry: '#e89142', dirt: '#bf773d', sand: '#f5cb92', wetSand: '#c99763', seabed: '#b8a272',
        rock: '#b28361', rockDark: '#734958', snow: '#f4ede0', scorch: '#2b1d14', soil: '#7b432d',
    },
    Volcano: {
        grassA: '#555070', grassB: '#776785', grassDry: '#8a6880', dirt: '#3e3438', sand: '#4a4248', wetSand: '#2a2428', seabed: '#120e10',
        rock: '#716181', rockDark: '#413658', snow: '#9a9098', scorch: '#0e0a0a', soil: '#4a2a1c',
    },
    Jungle: {
        grassA: '#289759', grassB: '#83c638', grassDry: '#b2bd42', dirt: '#966335', sand: '#ffdb91', wetSand: '#c5965d', seabed: '#9aa078',
        rock: '#8d9784', rockDark: '#395565', snow: '#eef4e6', scorch: '#22180e', soil: '#6a4930',
    },
};

const THEME_INDEX = { Meadow: 0, Snow: 1, Desert: 2, Moon: 3, Autumn: 4, Volcano: 5, Jungle: 6 };

export function paletteOf(theme) {
    const p = PALETTES[theme] ?? PALETTES.Meadow;
    const out = {};
    for (const [k, v] of Object.entries(p)) out[k] = new THREE.Color(v);
    return out;
}

/**
 * The material of the ground (island and skirt): MeshStandardMaterial with a procedural world-space colour in the fragment shader
 * (grass clumps and blades, tiny flowers, trodden paths with pebbles, sand ripples and crust, snow ridges, rock blocks with cracks and moss,
 * moon regolith), a bump from the same patterns, fresh soil in craters and darker hollows. The details fade out with the distance (no shimmer).
 * Vertex colour: white, or dark where a crater scorched the ground. Attribute bwInfo: x = light of the hollows (ambient occlusion), y = metres dug.
 */
export function createGroundMaterial(theme, waterLevel, top) {
    const p = paletteOf(theme);
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
    const uniforms = {
        uWater: { value: waterLevel },
        uTop: { value: Math.max(waterLevel + 2, top) },
    };
    for (const [k, c] of Object.entries(p)) uniforms['c_' + k] = { value: c };
    material.userData.uniforms = uniforms;
    material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 bwInfo;\nattribute float bwContact;\nvarying vec3 vBwWorld;\nvarying vec3 vBwNormal;\nvarying vec2 vBwInfo;')
            .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
                vBwWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
                vBwNormal = normalize(mat3(modelMatrix) * objectNormal);
                vBwInfo = vec2(bwInfo.x * (1.0 - bwContact), bwInfo.y);`);
        const colorUniforms = Object.keys(p).map(k => `uniform vec3 c_${k};`).join('\n');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
                #define BW_THEME ${THEME_INDEX[theme] ?? 0}
                varying vec3 vBwWorld;
                varying vec3 vBwNormal;
                varying vec2 vBwInfo;
                uniform float uWater;
                uniform float uTop;
                ${colorUniforms}
                ${GLSL_NOISE}
                float bwPix; // metres per pixel here
                float bwGlow; // the glow of the lava in the cracks (volcano), added as emission
                // 1 while a pattern of this frequency (per metre) is larger than a few pixels, 0 when it would only shimmer
                float bwFade(float freq) { return clamp(1.6 - bwPix * freq * 2.2, 0.0, 1.0); }
                vec3 bwGround(vec3 wp, vec3 n, vec2 info, out float bump) {
                    float a = wp.y - uWater;                       // height above the water
                    // The surrounding sea floor fills most of the picture in an overview.
                    // Its fine ground patterns are hidden by deep water (or the lunar haze).
                    bwGlow = 0.0;
                    bump = 0.0;
                #if BW_THEME == 3
                    if (a < -18.0) return c_rockDark * 0.12;
                #else
                    if (a < -2.5) return c_seabed * 0.72;
                #endif
                    float slope = 1.0 - clamp(n.y, 0.0, 1.0);      // 0 flat, ~0.3 = 45 degrees
                    float big = bwFbm(wp.xz * 0.045);
                    float mid = bwFbm(wp.xz * 0.21 + 3.1);
                    float fine = bwNoise(wp.xz * 2.7);
                    float fD = bwFade(6.0), fF = bwFade(26.0);
                    bump = (fine * 0.6 + bwNoise(wp.xz * 7.3) * 0.4) * fD;
                    vec3 c;
                #if BW_THEME == 0 || BW_THEME == 4 || BW_THEME == 6
                    // meadow (and autumn, jungle in their colours): two greens in big patches, dry spots, clumps of grass with blades, tiny flowers, trodden paths with pebbles
                    float meadow = big * 0.57 + mid * 0.28 + 0.15 * clamp(a / (uTop - uWater), 0.0, 1.0);
                    c = mix(c_grassA, c_grassB, smoothstep(0.28, 0.68, meadow));
                    c = mix(c, c_grassDry, smoothstep(0.62, 0.8, mid) * 0.55);
                    vec3 tuft = bwVoronoi(wp.xz * 3.2);
                    float clump = 1.0 - smoothstep(0.05, 0.78, tuft.x);
                    c *= mix(1.0, 0.89 + 0.17 * clump + 0.08 * (tuft.z - 0.5), fD);
                    float blades = bwNoise(vec2(wp.x * 26.0 + wp.z * 9.0, wp.z * 7.0 - wp.x * 3.0)) * 0.55 + bwNoise(vec2(wp.z * 31.0 - wp.x * 8.0, wp.x * 6.0)) * 0.45;
                    c *= mix(1.0, 0.84 + 0.3 * blades, fF);
                    bump += (clump * 0.9 + blades * 0.5 * fF) * fD;
                    vec3 fl = bwVoronoi(wp.xz * 1.7 + 5.0);
                    float petals = smoothstep(0.075, 0.04, fl.x) * step(0.7, fl.z) * bwFade(16.0);
                    vec3 petal = fl.z > 0.92 ? vec3(1.0, 0.85, 0.22) : fl.z > 0.82 ? vec3(1.0, 1.0, 0.97) : vec3(0.97, 0.5, 0.68);
                    c = mix(c, petal, petals);
                    float path = (1.0 - smoothstep(0.009, 0.032, abs(bwFbm(wp.xz * 0.06 + 11.0) - 0.5))) * (1.0 - smoothstep(0.1, 0.28, slope));
                    vec3 peb = bwVoronoi(wp.xz * 6.0 + 2.0);
                    vec3 earth = c_dirt * (0.82 + 0.3 * fine);
                    float pebble = (1.0 - smoothstep(0.14, 0.24, peb.x)) * step(0.6, peb.z) * fD;
                    earth = mix(earth, mix(c_rock, c_sand, 0.7) * (0.75 + 0.4 * peb.z), pebble);
                    c = mix(c, earth, path * 0.72);
                    bump += path * pebble * 1.4;
                #if BW_THEME == 4
                    // autumn: fallen leaves everywhere, in reds, oranges and yellows
                    vec3 lf = bwVoronoi(wp.xz * 4.2 + 1.3);
                    float leaf = smoothstep(0.32, 0.18, lf.x) * step(0.45, lf.z) * bwFade(12.0);
                    vec3 leafCol = lf.z > 0.85 ? vec3(0.95, 0.75, 0.2) : lf.z > 0.68 ? vec3(0.85, 0.28, 0.1) : vec3(0.92, 0.48, 0.12);
                    c = mix(c, leafCol * (0.8 + 0.3 * fine), leaf * 0.85);
                    bump += leaf * 0.6;
                #elif BW_THEME == 6
                    // jungle: dark moss, leaf litter and wet mud in the hollows
                    c = mix(c, c_grassA * 0.7, smoothstep(0.4, 0.75, mid) * 0.5);
                    vec3 lit = bwVoronoi(wp.xz * 3.3 + 7.7);
                    float litter = smoothstep(0.3, 0.16, lit.x) * step(0.6, lit.z) * bwFade(12.0);
                    c = mix(c, mix(c_dirt, c_grassDry, lit.z) * 0.9, litter * 0.6);
                    c = mix(c, c_dirt * 0.6, smoothstep(0.62, 0.45, info.x) * 0.5);
                #endif
                #elif BW_THEME == 1
                    // snow: soft lumps, wind ridges with blue shadows, sparkles
                    c = mix(c_grassB, c_grassA, smoothstep(0.3, 0.75, big));
                    c = mix(c, c_grassDry, smoothstep(0.55, 0.85, mid) * 0.4);
                    float ridge = sin(wp.x * 2.3 + wp.z * 1.1 + mid * 9.0) * 0.5 + 0.5;
                    c = mix(c, c * vec3(0.84, 0.91, 1.0), smoothstep(0.55, 1.0, ridge) * 0.55 * fD);
                    vec3 lump = bwVoronoi(wp.xz * 1.6);
                    float soft = smoothstep(0.85, 0.1, lump.x);
                    c *= mix(1.0, 0.92 + 0.1 * soft, fD);
                    bump += (ridge * 0.7 + soft * 0.7) * fD;
                    c += vec3(step(0.986, bwHash(floor(wp.xz * 26.0)))) * 0.4 * fF;
                #elif BW_THEME == 2
                    // desert: sand with wind ripples, grains, little pebbles, cracked crust in the flat hollows
                    float ripple = sin((wp.x * 0.83 + wp.z * 0.42) * 5.5 + mid * 7.0) * 0.5 + 0.5;
                    c = mix(c_grassA, c_grassB, smoothstep(0.3, 0.7, big));
                    c = mix(c, c_grassDry, ripple * 0.25 * fD + smoothstep(0.6, 0.85, mid) * 0.3);
                    bump += ripple * 0.9 * fD;
                    c *= mix(1.0, 0.9 + 0.2 * bwNoise(wp.xz * 30.0), fF);
                    vec3 peb = bwVoronoi(wp.xz * 3.5 + 9.0);
                    float stone = smoothstep(0.1 + 0.1 * peb.z, 0.05 + 0.08 * peb.z, peb.x) * step(0.8, peb.z) * fD;
                    c = mix(c, mix(c_rock, c_sand, 0.3 + 0.3 * fract(peb.z * 7.0)) * (0.8 + 0.3 * peb.z), stone);
                    bump += stone * 1.4;
                    vec3 crack = bwVoronoi(wp.xz * 1.3 + 3.0);
                    float crust = smoothstep(0.56, 0.72, bwFbm(wp.xz * 0.11 + 7.0)) * (1.0 - smoothstep(0.1, 0.25, slope));
                    c = mix(c, mix(c_dirt, c_sand, 0.5), crust * 0.6);
                    float gap = smoothstep(0.07, 0.0, crack.y - crack.x) * crust * fD;
                    c = mix(c, c_dirt * 0.55, gap);
                    bump -= gap * 1.5;
                #elif BW_THEME == 5
                    // volcano: black ash and basalt, cooled lava in ropes, glowing cracks that pulse (more of them low down, near the lava)
                    c = mix(c_grassA, c_grassB, smoothstep(0.3, 0.7, big));
                    c = mix(c, c_grassDry, smoothstep(0.55, 0.85, mid) * 0.5);
                    float rope = sin((wp.x * 0.7 + wp.z * 0.5) * 6.0 + mid * 12.0) * 0.5 + 0.5;
                    c *= mix(1.0, 0.85 + 0.25 * rope, fD);
                    bump += rope * 0.8 * fD;
                    vec3 cr = bwVoronoi(wp.xz * 0.45 + bwFbm(wp.xz * 0.2) * 1.5 + 2.0);
                    float vein = smoothstep(0.035, 0.0, cr.y - cr.x);
                    float hotZone = smoothstep(0.74, 0.64, bwFbm(wp.xz * 0.06 + 4.0)) * 0.55 + smoothstep(0.9, 0.1, a);
                    float pulse = 0.75 + 0.25 * sin(wp.x * 0.3 + wp.z * 0.2 + cr.z * 6.0);
                    bwGlow = vein * clamp(hotZone, 0.0, 1.0) * pulse * (1.0 - smoothstep(0.25, 0.45, slope));
                    c = mix(c, vec3(0.9, 0.3, 0.05), bwGlow * 0.6);
                    bump -= vein * 1.2 * fD;
                    c *= 0.9 + 0.2 * bwNoise(wp.xz * 22.0) * fF;
                #else
                    // moon: regolith with dark maria, fine grain, little craters and stones
                    c = mix(c_grassDry, c_grassB, smoothstep(0.25, 0.75, big));
                    c = mix(c, c_dirt, smoothstep(0.6, 0.8, mid) * 0.6);
                    vec2 cell = floor(wp.xz * 0.35);
                    vec2 f = fract(wp.xz * 0.35) - 0.5;
                    float r = 0.13 + 0.18 * bwHash(cell + 7.0);
                    float d = length(f + (vec2(bwHash(cell), bwHash(cell + 3.0)) - 0.5) * 0.4);
                    float rim = (1.0 - smoothstep(r, r + 0.042, d)) * smoothstep(r - 0.05, r, d);
                    float hole = 1.0 - smoothstep(r - 0.08, r, d);
                    float used = step(0.6, bwHash(cell + 11.0)) * (1.0 - smoothstep(0.15, 0.3, slope));
                    c = mix(c, c_snow, rim * used * 0.26);
                    c = mix(c, c_rockDark, hole * used * 0.35);
                    bump += (rim - hole) * used * 1.5;
                    vec3 small = bwVoronoi(wp.xz * 1.2 + 4.0);
                    float sRim = smoothstep(0.2, 0.14, small.x) * smoothstep(0.08, 0.14, small.x) * step(0.75, small.z) * fD;
                    float sHole = smoothstep(0.12, 0.04, small.x) * step(0.75, small.z) * fD;
                    c = mix(c, c_snow, sRim * 0.35);
                    c = mix(c, c_rockDark, sHole * 0.3);
                    bump += (sRim - sHole) * 1.2;
                    vec3 peb = bwVoronoi(wp.xz * 2.6 + 1.0);
                    float stone = smoothstep(0.1 + 0.12 * peb.z, 0.05 + 0.08 * peb.z, peb.x) * step(0.75, peb.z) * fD;
                    c = mix(c, c_rock * (0.7 + 0.5 * peb.z), stone);
                    bump += stone * 1.2;
                    c *= (0.9 + fine * 0.15) * mix(1.0, 0.88 + 0.24 * bwNoise(wp.xz * 28.0), fF);
                #endif
                    // rock where it is steep: blocks with cracks and strata (projected onto the walls, not stretched down from above)
                    // A wall facing X uses its Z coordinate, and vice versa.
                    float side = abs(n.z) / (abs(n.x) + abs(n.z) + 1e-4);
                    float wall = mix(bwFbm(vec2(wp.z, wp.y * 1.6) * 0.45), bwFbm(vec2(wp.x, wp.y * 1.6) * 0.45), side);
                    float cliff = slope + (wall - 0.5) * 0.22 + (fine - 0.5) * 0.062;
                    float rocky = smoothstep(0.24, 0.32, cliff);
                    if (rocky > 0.001) {
                        vec3 va = bwVoronoi(vec2(wp.z, wp.y * 1.8) * 0.85);
                        vec3 vb = bwVoronoi(vec2(wp.x, wp.y * 1.8) * 0.85 + 4.0);
                        float pick = smoothstep(0.3, 0.7, side);
                        vec3 vr = mix(va, vb, pick);
                        float wallFine = mix(bwNoise(vec2(wp.z, wp.y) * 3.1), bwNoise(vec2(wp.x, wp.y) * 3.1), side);
                        float grain = mix(bwNoise(vec2(wp.z, wp.y) * 13.0), bwNoise(vec2(wp.x, wp.y) * 13.0), side);
                        float strata = smoothstep(0.35, 0.55, sin(wp.y * 3.2 + wall * 5.0) * 0.5 + 0.5);
                        float crack = 1.0 - smoothstep(0.02, 0.13, vr.y - vr.x);
                        float face = 1.0 - smoothstep(0.0, 0.65, vr.x);
                        float ledge = smoothstep(0.0, 0.75, n.y);
                        vec3 rock = mix(c_rockDark, c_rock, 0.13 + vr.z * 0.22 + strata * 0.28 + wallFine * 0.13 + ledge * 0.24);
                        rock *= (1.0 - crack * 0.22 * fD) * (0.94 + 0.14 * face) * mix(1.0, 0.93 + 0.14 * grain, bwFade(13.0));
                    #if BW_THEME == 0 || BW_THEME == 6
                        // moss on the ledges
                        float moss = smoothstep(0.47, 0.72, n.y + (wallFine - 0.5) * 0.36) * smoothstep(0.36, 0.52, bwNoise(wp.xz * 1.3 + wp.y));
                        rock = mix(rock, mix(c_grassA, c_grassDry, wallFine) * 0.7, moss);
                    #elif BW_THEME == 2
                        // pale bands in the red rock
                        rock = mix(rock, c_sand * 0.95, smoothstep(0.82, 0.95, strata) * 0.5);
                    #endif
                        c = mix(c, rock, rocky);
                        bump = mix(bump, strata * 0.4 + wallFine * 0.65 + face * 1.2 * fD - crack * 0.72 * fD, rocky);
                    }
                #if BW_THEME == 1
                    // snow stays on everything that is not too steep
                    c = mix(c, c_snow, (1.0 - smoothstep(0.3, 0.45, slope)) * smoothstep(0.1, 0.4, a) * 0.48);
                #endif
                    // beach, wet sand at the waterline, the sea floor below
                    float beach = 1.0 - smoothstep(0.32, 0.52 + mid * 0.36, a);
                #if BW_THEME == 3
                    beach *= 0.0;
                #endif
                #if BW_THEME == 5
                    // no sand at the lava: the rock glows where it meets it
                    beach *= 0.0;
                    bwGlow = max(bwGlow, smoothstep(0.35, 0.0, a) * 0.85);
                #endif
                    vec3 sand = c_sand * (0.93 + 0.08 * fine + 0.14 * (bwNoise(wp.xz * 14.0) - 0.5) * bwFade(14.0));
                    c = mix(c, sand, beach * (1.0 - rocky * 0.7));
                #if BW_THEME != 3
                    c = mix(c, c_wetSand, smoothstep(0.18, 0.0, a) * (1.0 - rocky * 0.5));
                    float waves = sin(wp.x * 3.1 + wp.z * 1.7 + mid * 6.0) * 0.5 + 0.5;
                    c = mix(c, c_seabed * (0.85 + 0.25 * mid + 0.12 * waves), smoothstep(-0.05, -0.9, a));
                    c *= mix(1.0, 0.72, smoothstep(-0.5, -4.0, a));
                #else
                    c *= mix(1.0, 0.12, smoothstep(-0.5, -14.0, a));
                #endif
                    // fresh soil in craters: crumbly clods, a few stones
                    float dug = smoothstep(0.04, 0.35, info.y);
                    if (dug > 0.001) {
                        vec3 clod = bwVoronoi(wp.xz * 4.5 + wp.y * 1.7);
                        float lumpy = smoothstep(0.75, 0.1, clod.x);
                        vec3 soil = c_soil * (0.62 + 0.5 * lumpy + 0.18 * clod.z);
                        soil = mix(soil, c_rock * 0.85, smoothstep(0.14, 0.07, clod.x) * step(0.82, clod.z));
                        c = mix(c, soil, dug);
                        bump = mix(bump, lumpy * 1.6, dug);
                    }
                    // hollows darker, ridges a little brighter
                    c *= vec3(info.x * info.x, info.x, 0.48 + 0.52 * info.x);
                    return c;
                }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                bwPix = length(fwidth(vBwWorld));
                float bwBump;
                vec3 bwN = normalize(vBwNormal);
                diffuseColor.rgb *= bwGround(vBwWorld, bwN, vBwInfo, bwBump);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                totalEmissiveRadiance += vec3(1.6, 0.45, 0.06) * bwGlow;`)
            .replace('#include <fog_fragment>', `#include <fog_fragment>
                #if BW_THEME == 3 && defined(USE_FOG)
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(4.0, 17.0, uWater - vBwWorld.y));
                #endif`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                {
                    // a fine bump from the patterns (like a bump map, from the screen derivatives)
                    vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
                    float bx = dFdx(bwBump), by = dFdy(bwBump);
                    vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx);
                    float det = dot(dpdx, r1);
                    vec3 grad = sign(det) * (bx * r1 + by * r2) * 0.021;
                    normal = normalize(abs(det) * normal - grad);
                }`);
    };
    material.customProgramCacheKey = () => `bw-ground4-${theme}`;
    return material;
}

/** Light of the hollows (1 = open ground, less in pits and at the foot of walls, a little more on ridges) for one point of the grid. */
function hollowLight(heights, s, ix, iz) {
    const h = heights[iz * s + ix];
    let near = 0, nearCount = 0, wide = 0, wideCount = 0;
    for (let oz = -4; oz <= 4; oz++) {
        const jz = Math.min(s - 1, Math.max(0, iz + oz));
        for (let ox = -4; ox <= 4; ox++) {
            const jx = Math.min(s - 1, Math.max(0, ix + ox));
            near += heights[jz * s + jx];
            nearCount++;
        }
    }
    for (let oz = -12; oz <= 12; oz += 3) {
        const jz = Math.min(s - 1, Math.max(0, iz + oz));
        for (let ox = -12; ox <= 12; ox += 3) {
            const jx = Math.min(s - 1, Math.max(0, ix + ox));
            wide += heights[jz * s + jx];
            wideCount++;
        }
    }
    const cavity = near / nearCount - h, cavityWide = wide / wideCount - h;
    const light = 1 - Math.max(-0.1, Math.min(0.3, cavity * 0.3)) - Math.max(-0.05, Math.min(0.14, cavityWide * 0.07));
    return Math.max(0.58, Math.min(1.1, light));
}

// ---------------------------------------------------------------- the island mesh

/** The mesh of the island; updates itself where a crater was dug (positions, normals, scorch tint). */
/**
 * The height a point is drawn at. On the moon everything below the "water" level is the void: it is drawn far deeper, so the island
 * stands on cliffs above the abyss (only the look: the server lets nothing touch ground down there).
 */
export function visualHeight(h, waterLevel, theme) {
    if (theme !== 'Moon' || h >= waterLevel - 0.2) return h;
    const below = waterLevel - 0.2 - h;
    return waterLevel - 0.2 - Math.min(38, below * 6 + below * below * 3);
}

export class TerrainMesh {
    constructor(data, theme, material) {
        this.data = data;
        this.theme = theme;
        const s = data.size;
        const positions = new Float32Array(s * s * 3);
        const colors = new Float32Array(s * s * 3).fill(1);
        for (let iz = 0; iz < s; iz++) {
            for (let ix = 0; ix < s; ix++) {
                const i = iz * s + ix;
                positions[i * 3] = ix * CELL;
                positions[i * 3 + 1] = visualHeight(data.heights[i], data.waterLevel, theme);
                positions[i * 3 + 2] = iz * CELL;
            }
        }
        const indices = new Uint32Array((s - 1) * (s - 1) * 6);
        let k = 0;
        for (let iz = 0; iz < s - 1; iz++) {
            for (let ix = 0; ix < s - 1; ix++) {
                const a = iz * s + ix, b = a + s, c = a + 1, d = b + 1;
                // alternate the diagonal for a less regular look
                if ((ix + iz) % 2 === 0) {
                    indices[k++] = a; indices[k++] = b; indices[k++] = c;
                    indices[k++] = c; indices[k++] = b; indices[k++] = d;
                } else {
                    indices[k++] = a; indices[k++] = b; indices[k++] = d;
                    indices[k++] = a; indices[k++] = d; indices[k++] = c;
                }
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('bwInfo', new THREE.BufferAttribute(new Float32Array(s * s * 2), 2));
        geometry.setAttribute('bwContact', new THREE.BufferAttribute(new Uint8Array(s * s), 1, true).setUsage(THREE.DynamicDrawUsage));
        // Interpolating this mask draws a narrow illuminated or painted rim
        // inside the walkable edge, without displacing any collidable point.
        if (isVenue(theme)) {
            const rim = new Uint8Array(s * s);
            const h = data.heights;
            for (let z = 1; z < s - 1; z++) {
                for (let x = 1; x < s - 1; x++) {
                    const i = z * s + x;
                    const low = Math.min(h[i - 1], h[i + 1], h[i - s], h[i + s]);
                    if (h[i] - low > 1) rim[i] = 255;
                }
            }
            geometry.setAttribute('bwRim', new THREE.BufferAttribute(rim, 1, true));
        }
        this.propShade = new Uint8Array(s * s);
        this.footprints = new Map();
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        this.geometry = geometry;
        this.scorch = paletteOf(theme).scorch;
        this.updateInfo(0, s - 1, 0, s - 1);

        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.receiveShadow = true;
        this.mesh.castShadow = true;
        this.mesh.name = 'terrain';
    }

    // Soft contact darkening directly on the height grid. It bends with the terrain, costs no
    // extra draw calls and fills in the small gaps between the sun shadow and a prop's base.
    shade(field, x, z, radius, strength) {
        const s = this.data.size;
        const maxX = Math.min(s - 1, Math.floor((x + radius) / CELL));
        const maxZ = Math.min(s - 1, Math.floor((z + radius) / CELL));
        for (let iz = Math.max(0, Math.ceil((z - radius) / CELL)); iz <= maxZ; iz++) {
            for (let ix = Math.max(0, Math.ceil((x - radius) / CELL)); ix <= maxX; ix++) {
                const falloff = 1 - ((ix * CELL - x) ** 2 + (iz * CELL - z) ** 2) / (radius * radius);
                const i = iz * s + ix;
                if (falloff > 0) field[i] = Math.max(field[i], strength * falloff * falloff);
            }
        }
    }

    shadeProps(layers) {
        this.propShade.fill(0);
        for (const layer of layers) {
            if (layer.water || !layer.mesh.castShadow) continue;
            for (const prop of layer.items) {
                if (prop.gone || !(prop.r >= 0.25)) continue;
                this.shade(this.propShade, prop.x, prop.z, 0.35 + prop.r * prop.s * 1.45, 122);
            }
        }
        this.shadeChanged = true;
    }

    shadeBunnies(bunnies) {
        let changed = this.shadeChanged;
        for (const b of bunnies.values()) {
            if (!b.alive) {
                if (this.footprints.delete(b)) changed = true;
                continue;
            }
            const last = this.footprints.get(b);
            if (last && last.distanceToSquared(b.position) < 0.0001) continue;
            if (last) last.copy(b.position);
            else this.footprints.set(b, b.position.clone());
            changed = true;
        }
        if (!changed) return;
        const contact = this.geometry.attributes.bwContact;
        contact.array.set(this.propShade);
        for (const { x, y, z } of this.footprints.values()) {
            const fade = THREE.MathUtils.smoothstep(y - this.data.heightAt(x, z), 0.15, 1.7);
            if (fade < 1) this.shade(contact.array, x, z, 0.86, 167 * (1 - fade));
        }
        contact.needsUpdate = true;
        this.shadeChanged = false;
    }

    /** Darkens the ground where it was dug (the deeper, the darker), with a ragged burnt edge. */
    tint(minX, maxX, minZ, maxZ) {
        const d = this.data, s = d.size;
        const colors = this.geometry.attributes.color.array;
        const white = new THREE.Color(1, 1, 1), c = new THREE.Color();
        for (let iz = Math.max(0, minZ); iz <= Math.min(s - 1, maxZ); iz++) {
            for (let ix = Math.max(0, minX); ix <= Math.min(s - 1, maxX); ix++) {
                const i = iz * s + ix;
                const dug = d.original[i] - d.heights[i];
                // the rim around the hole gets a little soot too
                let soot = Math.min(0.85, dug * 0.7);
                if (soot < 0.05) {
                    let near = 0;
                    for (let oz = -2; oz <= 2; oz++) {
                        for (let ox = -2; ox <= 2; ox++) {
                            const jx = ix + ox, jz = iz + oz;
                            if (jx < 0 || jz < 0 || jx >= s || jz >= s) continue;
                            const j = jz * s + jx;
                            if (d.original[j] - d.heights[j] > 0.1) near++;
                        }
                    }
                    soot = Math.min(0.45, near * 0.05) * (0.6 + 0.4 * noise2(ix * 1.7, iz * 1.7));
                }
                c.copy(white).lerp(this.scorch, soot);
                colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
            }
        }
        this.geometry.attributes.color.needsUpdate = true;
    }

    /** Digs a crater in the data and the mesh; returns the touched grid region. */
    crater(x, y, z, radius) {
        const r = this.data.crater(x, y, z, radius);
        const s = this.data.size;
        const pos = this.geometry.attributes.position.array;
        for (let iz = r.minZ; iz <= r.maxZ; iz++) {
            for (let ix = r.minX; ix <= r.maxX; ix++) {
                const i = iz * s + ix;
                pos[i * 3 + 1] = visualHeight(this.data.heights[i], this.data.waterLevel, this.theme);
            }
        }
        this.geometry.attributes.position.needsUpdate = true;
        this.updateNormals(r.minX - 1, r.maxX + 1, r.minZ - 1, r.maxZ + 1);
        this.tint(r.minX - 3, r.maxX + 3, r.minZ - 3, r.maxZ + 3);
        this.updateInfo(r.minX - 12, r.maxX + 12, r.minZ - 12, r.maxZ + 12);
        return r;
    }

    /** The light of the hollows and the dug depth per grid point (attribute bwInfo of the ground shader). */
    updateInfo(minX, maxX, minZ, maxZ) {
        const d = this.data, s = d.size;
        const info = this.geometry.attributes.bwInfo.array;
        for (let iz = Math.max(0, minZ); iz <= Math.min(s - 1, maxZ); iz++) {
            for (let ix = Math.max(0, minX); ix <= Math.min(s - 1, maxX); ix++) {
                const i = iz * s + ix;
                info[i * 2] = hollowLight(d.heights, s, ix, iz);
                info[i * 2 + 1] = Math.min(4, Math.max(0, d.original[i] - d.heights[i]));
            }
        }
        this.geometry.attributes.bwInfo.needsUpdate = true;
    }

    /** Recomputes the normals of a region only (central differences, the same look as the smooth normals). */
    updateNormals(minX, maxX, minZ, maxZ) {
        const s = this.data.size;
        const p = this.geometry.attributes.position.array;
        const at = i => p[i * 3 + 1];
        const n = this.geometry.attributes.normal.array;
        const v = new THREE.Vector3();
        for (let iz = Math.max(0, minZ); iz <= Math.min(s - 1, maxZ); iz++) {
            for (let ix = Math.max(0, minX); ix <= Math.min(s - 1, maxX); ix++) {
                const l = at(iz * s + Math.max(0, ix - 1)), r = at(iz * s + Math.min(s - 1, ix + 1));
                const d = at(Math.max(0, iz - 1) * s + ix), u = at(Math.min(s - 1, iz + 1) * s + ix);
                v.set(l - r, 2 * CELL, d - u).normalize();
                const i = (iz * s + ix) * 3;
                n[i] = v.x; n[i + 1] = v.y; n[i + 2] = v.z;
            }
        }
        this.geometry.attributes.normal.needsUpdate = true;
    }

    dispose() {
        this.geometry.dispose();
    }
}

// ---------------------------------------------------------------- the skirt: coast and sea floor around the map

/**
 * A large ground mesh around the map: it starts exactly at the border heights of the map (no crack), sinks to a rolling sea floor
 * (sand dunes, rock ridges). The inner square of the map is left out. Distant islands have their own mesh in horizon.js.
 */
export class SkirtMesh {
    constructor(data, theme, material) {
        const W = data.width, s = data.size;
        const reach = Math.max(140, W * 4.2);
        // the grid lines: the map lines (0.5 m) inside, then growing steps outwards
        const lines = [];
        for (let i = 0; i < s; i++) lines.push(i * CELL);
        let step = CELL, x = W;
        while (x < W + reach) {
            step = Math.min(10, step * 1.12);
            x += step;
            lines.push(x);
        }
        step = CELL;
        x = 0;
        const before = [];
        while (x > -reach) {
            step = Math.min(10, step * 1.12);
            x -= step;
            before.unshift(x);
        }
        const xs = before.concat(lines);
        const n = xs.length;
        const floor = theme === 'Moon' ? data.waterLevel - 38 : data.waterLevel - 5.5;

        const vis = h => visualHeight(h, data.waterLevel, theme);
        const borderHeight = (bx, bz) => vis(data.heightAt(Math.min(W, Math.max(0, bx)), Math.min(W, Math.max(0, bz))));
        const heightOf = (px, pz) => {
            const inside = px >= 0 && pz >= 0 && px <= W && pz <= W;
            if (inside) return vis(data.heightAt(px, pz));
            const dx = px < 0 ? -px : px > W ? px - W : 0;
            const dz = pz < 0 ? -pz : pz > W ? pz - W : 0;
            const out = Math.hypot(dx, dz);
            const edge = borderHeight(px, pz);
            const k = THREE.MathUtils.smoothstep(out, 0, theme === 'Moon' ? 10 : 22);
            const ground = floor + (fbm2(px * 0.03, pz * 0.03) - 0.5) * 3 + (noise2(px * 0.15, pz * 0.15) - 0.5) * 0.6;
            return edge * (1 - k) + ground * k;
        };

        const positions = new Float32Array(n * n * 3);
        for (let j = 0; j < n; j++) {
            for (let i = 0; i < n; i++) {
                const o = (j * n + i) * 3;
                positions[o] = xs[i];
                positions[o + 1] = heightOf(xs[i], xs[j]);
                positions[o + 2] = xs[j];
            }
        }
        // the cells of the map itself are left out (the island mesh covers them)
        const first = before.length, last = before.length + s - 1;
        const indices = [];
        for (let j = 0; j < n - 1; j++) {
            for (let i = 0; i < n - 1; i++) {
                if (i >= first && i < last && j >= first && j < last) continue;
                const a = j * n + i, b = a + n, c = a + 1, d = b + 1;
                indices.push(a, b, c, c, b, d);
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * n * 3).fill(1), 3));
        const info = new Float32Array(n * n * 2);
        for (let i = 0; i < n * n; i++) info[i * 2] = 1;
        geometry.setAttribute('bwInfo', new THREE.BufferAttribute(info, 2));
        geometry.setAttribute('bwContact', new THREE.BufferAttribute(new Uint8Array(n * n), 1, true));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        this.geometry = geometry;
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.receiveShadow = true;
        this.mesh.name = 'skirt';
        this.heightOf = heightOf;
        this.reach = reach;
    }

    dispose() {
        this.geometry.dispose();
    }
}
