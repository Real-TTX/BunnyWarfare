// The decoration of an island: plants, rocks and props per theme as instanced meshes, placed with a seeded random (the same in every browser),
// away from the water, steep slopes and the start spots of the bunnies. Craters remove what stood in the blast and set the rest onto the new ground.
import * as THREE from 'three';
import * as M from './models.js';
import * as B from './buildings.js';
import * as F from './fixtures.js';
import { isVenue } from './surfaces.js';
import { seeded, windify, noise2, fbm2 } from './util.js';
import { findLandmarks, findVolcano, findPonds } from './landmarks.js';
import { lavaMaterial, waterfallMaterial } from './water.js';

const GRID = 4;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/** One kind of decoration: an InstancedMesh with its items and a spatial grid for the craters. */
class DecoLayer {
    constructor(geometry, material, items, { shadow = true, water = false, name = 'deco' } = {}) {
        this.items = items;
        this.water = water;
        this.mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
        this.mesh.name = name;
        this.mesh.castShadow = shadow;
        this.mesh.receiveShadow = true;
        this.mesh.count = items.length;
        this.grid = new Map();
        const color = new THREE.Color();
        items.forEach((item, i) => {
            this.write(i);
            if (item.tint) this.mesh.setColorAt(i, color.set(item.tint));
            const key = `${Math.floor(item.x / GRID)},${Math.floor(item.z / GRID)}`;
            if (!this.grid.has(key)) this.grid.set(key, []);
            this.grid.get(key).push(i);
        });
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        this.mesh.computeBoundingSphere();
    }

    write(i) {
        const it = this.items[i];
        if (it.gone) {
            this.mesh.setMatrixAt(i, hidden);
            return;
        }
        e.set(it.tx ?? 0, it.rot, it.tz ?? 0);
        q.setFromEuler(e);
        sc.set(it.s * (it.sx ?? 1), it.s * (it.sy ?? 1), it.s * (it.sz ?? 1));
        v.set(it.x, it.y, it.z);
        m4.compose(v, q, sc);
        this.mesh.setMatrixAt(i, m4);
    }

    /** Removes what is inside the blast, puts what stands at its rim onto the new ground. */
    crater(x, z, radius, data) {
        const reach = radius * 1.9 + 2;
        let changed = false;
        for (let gz = Math.floor((z - reach) / GRID); gz <= Math.floor((z + reach) / GRID); gz++) {
            for (let gx = Math.floor((x - reach) / GRID); gx <= Math.floor((x + reach) / GRID); gx++) {
                const list = this.grid.get(`${gx},${gz}`);
                if (!list) continue;
                for (const i of list) {
                    const it = this.items[i];
                    if (it.gone) continue;
                    const d = Math.hypot(it.x - x, it.z - z);
                    if (d < radius + (it.r ?? 0.2) * it.s * 0.6) {
                        it.gone = true;
                    } else if (d < reach && !this.water) {
                        const ground = data.heightAt(it.x, it.z) + (it.dy ?? 0);
                        if (ground < it.y - 0.01) {
                            it.y = ground;
                            // fallen into the sea or tilted a lot: gone
                            if (ground < data.waterLevel + (it.wet ? -0.4 : 0.05)) it.gone = true;
                            else { it.tx = (it.tx ?? 0) + (Math.random() - 0.5) * 0.25; it.tz = (it.tz ?? 0) + (Math.random() - 0.5) * 0.25; }
                        }
                    }
                    this.write(i);
                    changed = true;
                }
            }
        }
        if (changed) this.mesh.instanceMatrix.needsUpdate = true;
    }

    dispose() {
        this.mesh.geometry.dispose();
        this.mesh.dispose?.();
    }
}

/** Finds spots on the island that fit a rule. */
class Scatter {
    constructor(data, bunnies, random) {
        this.data = data;
        this.bunnies = bunnies;
        this.random = random;
        this.taken = []; // big things keep apart from each other
    }

    sample(margin = 1) {
        const w = this.data.width;
        const x = margin + this.random() * (w - 2 * margin), z = margin + this.random() * (w - 2 * margin);
        const y = this.data.heightAt(x, z);
        return { x, z, y, a: y - this.data.waterLevel, slope: this.data.slopeAt(x, z) };
    }

    nearBunny(x, z, distance) {
        return this.bunnies.some(b => (b.x - x) ** 2 + (b.z - z) ** 2 < distance * distance);
    }

    free(x, z, distance) {
        return !this.taken.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < (distance + t.r) ** 2);
    }

    /** count items where accept(p) is true; big = keeps the others away (radius r). */
    place(count, accept, { tries = 12, bunnyGap = 1.6, big = 0 } = {}) {
        const out = [];
        for (let t = 0; t < count * tries && out.length < count; t++) {
            const p = this.sample();
            if (!accept(p)) continue;
            if (bunnyGap > 0 && this.nearBunny(p.x, p.z, bunnyGap)) continue;
            if (big > 0) {
                if (!this.free(p.x, p.z, big)) continue;
                this.taken.push({ x: p.x, z: p.z, r: big });
            }
            out.push(p);
        }
        return out;
    }

    /** Groups of items around a few centres (flowers, carrot patches, reeds). */
    clusters(centres, perCluster, spread, accept, bunnyGap = 1.2) {
        const out = [];
        for (const c of centres) {
            for (let i = 0; i < perCluster; i++) {
                const a = this.random() * Math.PI * 2, r = Math.sqrt(this.random()) * spread;
                const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
                if (!this.data.inside(x, z)) continue;
                const y = this.data.heightAt(x, z);
                const p = { x, z, y, a: y - this.data.waterLevel, slope: this.data.slopeAt(x, z) };
                if (!accept(p) || this.nearBunny(x, z, bunnyGap)) continue;
                out.push(p);
            }
        }
        return out;
    }
}

const item = (p, random, s, extra = {}) => ({ x: p.x, y: p.y + (extra.dy ?? 0), z: p.z, rot: random() * Math.PI * 2, s, ...extra });

function meadowGrass(uniforms) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    material.onBeforeCompile = shader => {
        // grassTuft points both sides towards the sky. Three normally flips the back side
        // down, leaving half of each clump almost black when viewed from above.
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
            #include <normal_fragment_begin>
            normal *= faceDirection;`);
    };
    return windify(material, uniforms, 0.55);
}

function canopy(uniforms) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    material.onBeforeCompile = shader => {
        // Soft transmitted light along the leaf edges, particularly where crowns overlap.
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
            #include <emissivemap_fragment>
            float fringe = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
            totalEmissiveRadiance += (diffuseColor.rgb * 0.45 + vec3(0.034, 0.045, 0.014)) * fringe * fringe;`);
    };
    return windify(material, uniforms, 0.016);
}

// Decorations have no gameplay collision. Keep the active bunny visible through a nearby
// tree or roof by cutting out just the foreground pixels around it. Screen-space stippling
// feathers the edge while keeping opaque depth, batching and shadows intact.
function revealBunny(material, focus) {
    const compile = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => `${key}-reveal`;
    material.onBeforeCompile = (shader, renderer) => {
        compile?.(shader, renderer);
        shader.uniforms.uBunnyFocus = focus;
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec4 uBunnyFocus;')
            .replace('#include <clipping_planes_fragment>', `
                #include <clipping_planes_fragment>
                if (uBunnyFocus.w > 0.0) {
                    vec3 target = (viewMatrix * uBunnyFocus).xyz;
                    if (target.z < -0.1 && vViewPosition.z < -target.z + 0.12) {
                        vec2 delta = target.xy - vViewPosition.xy * (target.z / vViewPosition.z);
                        delta.y *= 0.85;
                        float radius = max(1.0, -target.z * 0.036);
                        float mask = smoothstep(0.82, 1.49, length(delta) / radius);
                        float threshold = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
                        if (mask < threshold) discard;
                    }
                }`);
    };
}

export class Vegetation {
    constructor(data, theme, bunnies, uniforms, seed) {
        this.data = data;
        this.theme = theme;
        this.group = new THREE.Group();
        this.group.name = 'vegetation';
        this.layers = [];
        this.materials = [];
        this.clearings = []; // where props stand flat on the ground no grass grows through them
        const random = seeded(seed);
        const scatter = new Scatter(data, bunnies ?? [], random);

        // the materials: solid (flat shaded), soft (smooth, swaying), glowing
        const solid = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
        const smooth = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
        const grass = this.material(meadowGrass(uniforms));
        const plants = this.material(windify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), uniforms, 0.22));
        const leaves = this.material(canopy(uniforms));
        // flat things on the ground (footprints, crater floors): drawn just above it
        const decal = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        this.mats = { solid, smooth, grass, plants, leaves, decal };
        this.uniforms = uniforms;
        this.chimneys = []; // where smoke rises (houses, the volcano): read by Life
        this.caveRoofs = [];

        // how much land there is decides how much grows on it
        let land = 0;
        const s = data.size;
        for (let i = 0; i < data.heights.length; i++) if (data.heights[i] > data.waterLevel + 0.3) land++;
        const area = land * 0.25; // m²
        this.area = area;
        const n = k => Math.max(1, Math.round(area * k));

        const dry = p => p.a > 0.45 && p.slope < 0.75;
        const flat = p => p.a > 0.5 && p.slope < 0.45;
        const shore = p => p.a > -0.15 && p.a < 0.35 && p.slope < 0.5;
        const centres = (count, accept) => scatter.place(count, accept, { bunnyGap: 0 });

        if (isVenue(theme)) {
            this.arena(scatter, random, n);
            this.reveal();
            return;
        }

        // the landmarks of the server (caves, the temple terrace) keep the decoration out; a house takes the best flat spot first
        this.landmarks = findLandmarks(data);
        for (const l of this.landmarks) {
            const r = l.kind === 'cave' ? l.length / 2 + 0.6 : l.size / 2 + 0.8;
            scatter.taken.push({ x: l.x, z: l.z, r });
            this.clearings.push({ x: l.x, z: l.z, r: r - 0.4 });
        }
        if (theme === 'Volcano') this.volcanoTop(random);
        this.house(scatter, random, theme);

        switch (theme) {
            case 'Snow': this.snow(scatter, random, n, dry, flat, shore, centres); break;
            case 'Desert': this.desert(scatter, random, n, dry, flat, shore, centres); break;
            case 'Moon': this.moon(scatter, random, n, dry, flat, centres); break;
            case 'Autumn': this.autumn(scatter, random, n, dry, flat, shore, centres); break;
            case 'Volcano': this.volcano(scatter, random, n, dry, flat, centres); break;
            case 'Jungle': this.jungle(scatter, random, n, dry, flat, shore, centres); break;
            default: this.meadow(scatter, random, n, dry, flat, shore, centres); break;
        }
        this.caves(random);
        for (const l of this.landmarks) if (l.kind === 'temple') this.temple(scatter, random, l);
        this.reveal();
    }

    reveal() {
        const { grass, decal } = this.mats;
        this.focus = { value: new THREE.Vector4(0, 0, 0, 0) };
        for (const mat of this.materials) {
            if (mat !== grass && mat !== decal) revealBunny(mat, this.focus);
        }
    }

    arena(scatter, random, n) {
        const { solid, smooth, plants } = this.mats;
        const w = this.data.width;
        const add = (name, geometry, spots, mat = solid) => this.add(geometry, mat, spots, { name });
        const at = (x, z, rot = 0, s = 1) => {
            const y = this.data.heightAt(x, z);
            if (y <= this.data.waterLevel || scatter.nearBunny(x, z, 1.5) || this.data.slopeAt(x, z) > .5) return null;
            return { x, y, z, rot, s, r: .48 };
        };

        if (this.theme === 'Castle' || this.theme === 'Fleet') {
            const castle = this.theme === 'Castle';
            const scale = Math.min(1.3, w / 51.5);
            const cloth = this.material(windify(new THREE.MeshStandardMaterial({
                vertexColors: true, side: THREE.DoubleSide, roughness: .86,
            }), this.uniforms, castle ? .006 : .001));
            const cannon = [], casks = [];
            for (const west of [true, false]) {
                const colour = west ? '#e92547' : '#1260dd';
                const turn = west ? 0 : Math.PI;
                const point = (x,z,rot = 0,s = 1) => at((west ? x : 1 - x) * w, (west ? z : 1 - z) * w, turn + rot, scale * s);
                if (castle) {
                    const banners = [.17,.83].map(z => point(.125,z,.18) ?? point(.215,z,.18));
                    add('standard', F.standard(colour), banners.filter(Boolean), cloth);
                    for (const z of [.32,.68]) {
                        cannon.push(point(.193,z,0,.92));
                        casks.push(point(.149,z),point(.149,z + .021),point(.265,z));
                    }
                } else {
                    // Spawn selection already excludes the raised mast bases. Keep the rig
                    // centred on the base even when a bunny is standing beside it.
                    const masts = [];
                    for (const u of [.5,.83]) {
                        const x = w * (west ? .27 : .73), z = w * (west ? u : 1 - u);
                        const y = this.data.heightAt(x,z);
                        if (y > this.data.waterLevel && this.data.slopeAt(x,z) < .5) {
                            masts.push({ x,y,z,rot: turn + .16, s: scale * (u === .5 ? 1 : .6), r: .4 });
                        }
                    }
                    add('rigging', F.rigging(colour), masts, cloth);
                    for (const u of [.282,.56,.815]) cannon.push(point(.392,u),point(.148,u,Math.PI));
                    for (const u of [.386,.68,.899]) casks.push(point(.187,u),point(.187,u + .02),point(.206,u + .01));
                }
            }
            add('broadside', F.cannon(), cannon.filter(Boolean));
            add('barrels', F.cask(), casks.filter(Boolean));
            if (castle) {
                this.grassLayers(scatter, random, n, p => {
                    const dx = Math.abs(p.x / w - .5), dz = Math.abs(p.z / w - .5);
                    return p.a > .2 && p.slope < .25 && Math.max(dx,dz) < .265 && Math.min(dx,dz) > .052
                        && Math.max(Math.abs(dx - .105),Math.abs(dz - .105)) > .043;
                }, [['#39632d','#92bc40','#ffdc6b',.36]], .53);
            }
            return;
        }
        if (this.theme === 'Station') {
            const dishes = [], beacons = [];
            for (let i = 0; i < 6; i++) {
                const angle = Math.PI * i / 3, x = Math.cos(angle), z = Math.sin(angle);
                const pod = (r,t,s) => at(w * (.5 + x * r - z * t),w * (.5 + z * r + x * t), -angle - .48, s);
                dishes.push(pod(.434,0,Math.min(w / 27,2)));
                for (const side of [-1,1]) beacons.push(pod(.384,side * .085,1));
            }
            const lights = beacons.filter(Boolean);
            add('receivers', M.antenna(), dishes.filter(Boolean), smooth);
            add('beacons', F.beacon(),lights);
            const glow = this.material(new THREE.MeshStandardMaterial({ color: 0xc3f9ff, emissive: 0x00dfff, emissiveIntensity: 2 }));
            add('runway',new THREE.CylinderGeometry(.28,.28,.45,10).translate(0,.88,0),lights.map(it => ({...it})),glow);
            return;
        }
        if (this.theme === 'City') {
            const fans = [], relays = [];
            for (let row = 0; row < 4; row++) {
                for (let col = 0; col < 4; col++) {
                    const x = (col + .5) * w / 4, z = (row + .5) * w / 4;
                    const dx = (row % 2 ? -1 : 1) * w * .051;
                    const dz = (col % 2 ? -1 : 1) * w * .051;
                    const housing = at(x + dx, z + dz, col * Math.PI / 2, Math.min(1.15, w / 49));
                    if (housing) fans.push(housing);
                    const antenna = at(x - dx * 1.27, z - dz * 1.27, row * Math.PI / 2);
                    if (antenna && (row + col) % 3) relays.push(antenna);
                }
            }
            add('fans', F.airHandler(), fans);
            add('aerials', F.relay(), relays);
        } else if (this.theme === 'Foundry') {
            const racks = [], drums = [];
            // Locate the staggered steel stacks by height, also for custom seeds.
            for (const side of [-1, 1]) for (const end of [-1, 1]) for (const alongX of [true, false]) {
                let peak = null;
                for (let i = 16; i <= 22; i++) {
                    const a = w * (.5 + end * i / 100), b = w * (.5 + side * .375);
                    const p = alongX ? at(a, b) : at(b, a, Math.PI / 2);
                    if (p && (!peak || p.y > peak.y || (p.y === peak.y && i <= 19))) peak = p;
                }
                if (peak) racks.push({ ...peak, s: Math.min(1.56, w / 33) });
                for (const i of [.369,.391]) {
                    const a = w * (.5 + end * i), b = w * (.5 + side * .398);
                    const p = alongX ? at(a, b) : at(b, a);
                    if (p) drums.push(p);
                }
            }
            add('pipes', F.pipeRack(), racks);
            add('drums', F.drum(), drums);
        } else {
            const posts = [];
            for (const z of [.25, .75]) for (const side of [-1, 1]) for (const end of [-1, 1]) {
                const p = at(w * (.5 + .058 * Math.sin(z * Math.PI * 2) + end * .071), w * (z + side * .024));
                if (p) posts.push(p);
            }
            add('crossing', F.crossingPost(), posts);
            const dry = p => p.a > .4 && p.slope < .48 && Math.abs(p.x / w - .5 - .058 * Math.sin(p.z / w * 2 * Math.PI)) > .083;
            const spots = (area, r, min, max) => scatter.place(n(1 / area), dry, { bunnyGap: r + .9, big: r })
                .map(p => item(p, random, random.range(min, max), { r, dy: -.06 }));
            add('sandstone', M.sandstone(615), spots(76, .86, .51, 1.27));
            add('cactus', M.saguaro(31), spots(68, .68, .59, 1.18), smooth);
            add('pear', M.pricklyPear(8), spots(58, .54, .62, 1.14), smooth);
            add('rocks', M.rock(91, ['#c56133', '#81312e']), spots(23, .42, .3, 1.14));
            add('skull', M.cattleSkull(), spots(355, .59, .87, 1.15), smooth);
            add('brush', M.dryBush(37), spots(14, .3, .52, .94), plants);
            this.grassLayers(scatter, random, n, dry, [['#894433', '#c18832', '#ffd862', .34]], .6);
        }
    }

    material(m) {
        this.materials.push(m);
        return m;
    }

    add(geometry, material, items, options) {
        if (items.length === 0) {
            geometry.dispose();
            return null;
        }
        if (options?.clear) for (const it of items) this.clearings.push({ x: it.x, z: it.z, r: (it.r ?? 0.3) * it.s + 0.15 });
        const layer = new DecoLayer(geometry, material, items, options);
        this.layers.push(layer);
        this.group.add(layer.mesh);
        return layer;
    }

    /** Thousands of tufts, in two looks (lush and dry), tinted in patches. */
    grassLayers(scatter, random, n, accept, looks, density) {
        const count = Math.min(12000, n(density));
        const spots = scatter.place(count, p => accept(p) && !this.clearings.some(c => (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < c.r * c.r), { tries: 6, bunnyGap: 0.45 });
        const half = Math.ceil(spots.length / looks.length);
        looks.forEach((look, k) => {
            const items = spots.slice(k * half, (k + 1) * half).map(p => {
                const patch = fbm2(p.x * 0.08, p.z * 0.08);
                const t = 0.82 + patch * 0.36;
                const tint = new THREE.Color(t, t * (0.96 + noise2(p.x, p.z) * 0.08), t * 0.92);
                return item(p, random, 0.45 + random() * 0.45, { tint, r: 0.1, dy: -0.02 });
            });
            this.add(M.grassTuft(look[0], look[1], look[2], 7, look[3] ?? 0.42, 11 + k), this.mats.grass, items, { shadow: false, name: 'grass' });
        });
    }

    /** Rock outcrops half sunk into the steep slopes (they break up the bare walls). */
    cliffRocks(scatter, random, n, geometry, density = 1 / 28) {
        const spots = scatter.place(n(density), p => p.a > 0.15 && p.slope > 0.8, { tries: 50, bunnyGap: 1.1, big: 0.45 });
        this.add(geometry, this.mats.solid, spots.map(p => {
            const s = 0.7 + random() * 0.8;
            return item(p, random, s, { r: 0.8, dy: -0.32 * s, tx: (random() - 0.5) * 0.4, tz: (random() - 0.5) * 0.4 });
        }), { name: 'cliffrock' });
    }

    /** A few trails of footprints over flat ground. */
    trails(random, count, color, length = 22) {
        const d = this.data;
        const prints = [];
        for (let t = 0; t < count * 30 && prints.length < count * length; t++) {
            let x = 2 + random() * (d.width - 4), z = 2 + random() * (d.width - 4);
            if (d.heightAt(x, z) < d.waterLevel + 0.5 || d.slopeAt(x, z) > 0.35) continue;
            let heading = random() * Math.PI * 2;
            for (let i = 0; i < length; i++) {
                heading += (random() - 0.5) * 0.35;
                x += Math.sin(heading) * 0.34;
                z += Math.cos(heading) * 0.34;
                if (!d.inside(x, z) || d.slopeAt(x, z) > 0.4) break;
                const y = d.heightAt(x, z);
                if (y < d.waterLevel + 0.3) break;
                const side = i % 2 ? 1 : -1;
                prints.push({ x: x + Math.cos(heading) * 0.09 * side, y: y + 0.02, z: z - Math.sin(heading) * 0.09 * side, rot: heading, s: 0.9 + random() * 0.2, r: 0.05 });
            }
        }
        this.add(M.footprint(color), this.mats.decal, prints, { shadow: false, name: 'prints' });
    }

    meadow(scatter, random, n, dry, flat, shore, centres) {
        const { solid, smooth, plants, leaves } = this.mats;
        // a windmill on a hill (first: it needs the most room), its sails turn in the wind
        const mill = scatter.place(1, p => p.a > 1.2 && p.slope < 0.35, { big: 1.9, bunnyGap: 4, tries: 400 })
            .map(p => item(p, random, 1, { r: 0.9, dy: -0.1 }));
        const tower = this.add(M.windmillTower(), solid, mill, { name: 'windmill', clear: true });
        if (tower) {
            const it = mill[0];
            this.sails = new THREE.Mesh(M.windmillSails(), solid);
            this.sails.castShadow = true;
            this.sails.position.copy(M.WINDMILL_HUB).applyAxisAngle(new THREE.Vector3(0, 1, 0), it.rot).multiplyScalar(it.s).add(new THREE.Vector3(it.x, it.y, it.z));
            this.sails.rotation.set(0, it.rot, 0, 'YXZ');
            this.sails.scale.setScalar(it.s);
            this.sailsOf = it;
            this.group.add(this.sails);
        }
        // trees (they keep the most room)
        const treeSpots = scatter.place(n(1 / 20), p => dry(p) && p.slope < 0.55, { big: 2.2, bunnyGap: 2.4 });
        const oaks = [M.oak(1), M.oak(2, undefined, '#d6303a')], birch = M.birch(3);
        const oakItems = [[], []], birchItems = [];
        treeSpots.forEach(p => {
            const it = item(p, random, 0.8 + random() * 0.45, { r: 1.2, dy: -0.05 });
            if (random() < 0.3) birchItems.push(it); else oakItems[random() < 0.5 ? 0 : 1].push(it);
        });
        oakItems.forEach((items, k) => this.add(oaks[k], leaves, items, { name: 'oak' }));
        this.add(birch, leaves, birchItems, { name: 'birch' });
        // leaves on the ground under the trees that stand on the flat, ferns at their feet
        this.add(M.fallenLeaves(9), plants, treeSpots.filter(p => p.slope < 0.3).map(p => item(p, random, 0.8 + random() * 0.4, { r: 0.1, dy: 0.0 })), { shadow: false, name: 'leaves' });
        const fernSpots = [];
        for (const t of treeSpots) {
            for (let i = 0; i < 2; i++) {
                const a = random() * Math.PI * 2, d = 0.9 + random() * 0.6;
                const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
                if (!this.data.inside(x, z) || scatter.nearBunny(x, z, 1.0)) continue;
                const y = this.data.heightAt(x, z);
                if (y > this.data.waterLevel + 0.4 && this.data.slopeAt(x, z) < 0.7) fernSpots.push({ x, y, z });
            }
        }
        this.add(M.fern(12), plants, fernSpots.map(p => item(p, random, 0.7 + random() * 0.5, { r: 0.1, dy: -0.02 })), { shadow: false, name: 'ferns' });

        const bushes = scatter.place(n(1 / 16), dry, { big: 0.8 });
        this.add(M.bush(4), smooth, bushes.filter((_, i) => i % 2 === 0).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.6, dy: -0.05 })), { name: 'bush' });
        this.add(M.bush(5, ['#4f9a33', '#5fae3c', '#6dbb45'], null), smooth, bushes.filter((_, i) => i % 2 === 1).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.6, dy: -0.05 })), { name: 'bush2' });

        const rocks = scatter.place(n(1 / 45), p => p.a > -0.3, { big: 0.6 });
        this.add(M.rock(6, ['#8a8276', '#6f685e'], true), solid, rocks.map(p => item(p, random, 0.6 + random() * 1.2, { r: 0.5, dy: -0.12, tx: (random() - 0.5) * 0.3 })), { name: 'rock' });
        this.cliffRocks(scatter, random, n, M.cliffRock(13, ['#9a9286', '#625a50'], { moss: '#5f9a3a' }));
        this.add(M.pebbles(14), solid, scatter.place(n(1 / 22), p => p.a > -0.2 && p.slope < 0.8, { tries: 3, bunnyGap: 0.5 }).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.2, dy: -0.01 })), { shadow: false, name: 'pebbles' });

        // stumps, fallen logs, a stone wall, bunny burrows, signposts
        this.add(M.stump(15), solid, scatter.place(Math.max(2, Math.round(this.area / 260)), p => dry(p) && p.slope < 0.45, { big: 0.6, bunnyGap: 1.6, tries: 80 }).map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.35, dy: -0.04 })), { name: 'stump', clear: true });
        this.add(M.log(16), solid, scatter.place(Math.max(2, Math.round(this.area / 380)), p => dry(p) && p.slope < 0.38, { big: 1.1, bunnyGap: 2, tries: 120 }).map(p => item(p, random, 0.9 + random() * 0.3, { r: 0.9, dy: -0.06 })), { name: 'log', clear: true });
        this.add(M.stoneWall(17), solid, scatter.place(Math.max(2, Math.round(this.area / 330)), p => dry(p) && p.slope < 0.38, { big: 1.3, bunnyGap: 2.2, tries: 120 }).map(p => item(p, random, 1, { r: 1.0, dy: -0.16 })), { name: 'wall', clear: true });
        this.add(M.burrow(), solid, scatter.place(Math.max(2, Math.round(this.area / 300)), p => dry(p) && p.slope < 0.42, { big: 0.7, bunnyGap: 1.8, tries: 100 }).map(p => item(p, random, 0.9 + random() * 0.3, { r: 0.45, dy: -0.03 })), { name: 'burrow', clear: true });
        this.add(M.signpost(), solid, scatter.place(2, p => dry(p) && p.slope < 0.5, { big: 0.6, bunnyGap: 2.2, tries: 60 }).map(p => item(p, random, 1, { r: 0.4, dy: -0.05 })), { name: 'sign', clear: true });
        const puffs = scatter.clusters(centres(Math.max(3, Math.round(this.area / 200)), dry), 6, 1.4, dry);
        this.add(M.dandelions(18), plants, puffs.map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.05 })), { shadow: false, name: 'dandelions' });

        // carrot patches: rows of carrots in a few fields
        const fields = centres(Math.max(2, Math.round(this.area / 260)), flat);
        const carrots = [];
        for (const f of fields) {
            const angle = random() * Math.PI;
            for (let row = -2; row <= 2; row++) {
                for (let col = -3; col <= 3; col++) {
                    if (random() < 0.15) continue;
                    const lx = col * 0.45 + (random() - 0.5) * 0.12, lz = row * 0.55 + (random() - 0.5) * 0.12;
                    const x = f.x + Math.cos(angle) * lx - Math.sin(angle) * lz, z = f.z + Math.sin(angle) * lx + Math.cos(angle) * lz;
                    if (!this.data.inside(x, z) || scatter.nearBunny(x, z, 0.9)) continue;
                    const y = this.data.heightAt(x, z);
                    if (y < this.data.waterLevel + 0.4 || this.data.slopeAt(x, z) > 0.6) continue;
                    carrots.push({ x, y: y - 0.02, z, rot: random() * Math.PI * 2, s: 0.85 + random() * 0.4, r: 0.15, dy: -0.02 });
                }
            }
        }
        this.add(M.carrot(7), plants, carrots, { name: 'carrots' });

        // a fence along one carrot field, and haystacks
        const fenceItems = fields.slice(0, 2).map(f => {
            const x = f.x + 2.0, z = f.z;
            return { x, y: this.data.heightAt(x, z) - 0.03, z, rot: Math.PI / 2 + random() * 0.4, s: 1, r: 1, dy: -0.03 };
        }).filter(it => it.y > this.data.waterLevel + 0.4);
        this.add(M.fence(), solid, fenceItems, { name: 'fence' });
        const hay = scatter.place(Math.max(1, Math.round(this.area / 500)), flat, { big: 1.2, bunnyGap: 2 });
        this.add(M.haystack(), solid, hay.map(p => item(p, random, 0.9 + random() * 0.4, { r: 0.7, dy: -0.05 })), { name: 'hay' });

        // flowers in meadows of their own colour
        const flowerColours = [['#f25a7a', '#ffd23a'], ['#ffe14a', '#e07a1c'], ['#ffffff', '#ffd23a'], ['#9b7cf0', '#fff3b0'], ['#ff8f3a', '#7a3a10']];
        flowerColours.forEach(([petal, centre], k) => {
            const spots = scatter.clusters(centres(Math.max(2, Math.round(this.area / 180)), dry), 14, 1.6, dry);
            this.add(M.flower(petal, centre, k === 2 ? 8 : 6), plants, spots.map(p => item(p, random, 0.7 + random() * 0.6, { r: 0.05 })), { shadow: false, name: 'flowers' });
        });
        this.add(M.clover(), plants, scatter.place(n(1 / 6), dry, { tries: 3, bunnyGap: 0.6 }).map(p => item(p, random, 0.9 + random() * 0.5, { r: 0.1, dy: -0.01 })), { shadow: false, name: 'clover' });
        const caps = ['#d63a2e', '#b8743a'];
        caps.forEach((cap, k) => {
            const spots = scatter.clusters(centres(3, p => dry(p) && p.slope < 0.5), 5, 0.7, dry);
            this.add(M.mushroom(cap), smooth, spots.map(p => item(p, random, 0.7 + random() * 0.8, { r: 0.08, dy: -0.01 })), { name: 'mushrooms' + k });
        });

        // the shore: reeds, lily pads on the water
        const reedSpots = scatter.clusters(centres(Math.max(3, Math.round(this.area / 160)), shore), 6, 1.4, shore);
        this.add(M.reeds(8), plants, reedSpots.map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.2, wet: true, dy: -0.05 })), { shadow: false, name: 'reeds' });
        this.lilies(scatter, random);

        this.grassLayers(scatter, random, n, p => p.a > 0.35 && p.slope < 0.78, [
            ['#479c42', '#8dc941', '#dbe95e', 0.38],
            ['#519841', '#93ce4c', '#d9f279', 0.43],
            ['#649e34', '#a8cf4e', '#e6e08a', 0.34],
        ], 12);
    }

    lilies(scatter, random) {
        const d = this.data;
        const spots = [];
        for (let t = 0; t < 1400 && spots.length < 40; t++) {
            const x = random() * d.width, z = random() * d.width;
            const depth = d.waterLevel - d.heightAt(x, z);
            if (depth < 0.3 || depth > 1.4) continue;
            spots.push({ x, y: d.waterLevel + 0.03, z, rot: random() * Math.PI * 2, s: 0.7 + random() * 0.6, r: 0.25 });
        }
        this.add(M.lilyPad(false), this.mats.smooth, spots.filter((_, i) => i % 4 !== 0), { shadow: false, water: true, name: 'lilies' });
        this.add(M.lilyPad(true), this.mats.smooth, spots.filter((_, i) => i % 4 === 0), { shadow: false, water: true, name: 'lilies2' });
    }

    snow(scatter, random, n, dry, flat, shore, centres) {
        const { solid, smooth, leaves } = this.mats;
        const trees = scatter.place(n(1 / 15), p => dry(p) && p.slope < 0.7, { big: 1.5, bunnyGap: 2.4 });
        const pines = [M.pine(21, true), M.pine(22, true)];
        pines.forEach((g, k) => this.add(g, leaves, trees.filter((_, i) => i % 2 === k).map(p => item(p, random, 0.75 + random() * 0.65, { r: 1.0, dy: -0.05 })), { name: 'pine' }));
        const rocks = scatter.place(n(1 / 40), p => p.a > -0.3, { big: 0.6 });
        this.add(M.rock(23, ['#6f7b88', '#4f5966'], false, true), solid, rocks.map(p => item(p, random, 0.6 + random() * 1.3, { r: 0.5, dy: -0.12, tx: (random() - 0.5) * 0.3 })), { name: 'rock' });
        const crystals = scatter.clusters(centres(Math.max(3, Math.round(this.area / 220)), dry), 3, 1.2, dry);
        const ice = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.85, emissive: 0x3a7a9a, emissiveIntensity: 0.35 }));
        this.add(M.iceCrystals(24), ice, crystals.map(p => item(p, random, 0.7 + random() * 0.8, { r: 0.25, dy: -0.05 })), { name: 'ice' });
        const men = scatter.place(Math.max(1, Math.round(this.area / 600)), flat, { big: 1.0, bunnyGap: 2.5 });
        this.add(M.snowman(), smooth, men.map(p => item(p, random, 0.85 + random() * 0.3, { r: 0.5, dy: -0.08 })), { name: 'snowman' });
        // icicles where it is steep (hanging over the cliffs)
        const steep = scatter.place(n(1 / 70), p => p.a > 0.8 && p.slope > 1.1, { tries: 30, bunnyGap: 0 });
        this.add(M.icicles(25), ice, steep.map(p => {
            const e = 0.6;
            const gx = this.data.heightAt(p.x + e, p.z) - this.data.heightAt(p.x - e, p.z);
            const gz = this.data.heightAt(p.x, p.z + e) - this.data.heightAt(p.x, p.z - e);
            return { x: p.x, y: p.y + 0.1, z: p.z, rot: Math.atan2(gx, gz), s: 0.8 + random() * 0.5, r: 0.3 };
        }), { name: 'icicles' });
        // ice floes drift on the sea around the island
        const floes = [];
        for (let t = 0; t < 3000 && floes.length < 26; t++) {
            const x = random() * this.data.width, z = random() * this.data.width;
            const depth = this.data.waterLevel - this.data.heightAt(x, z);
            if (depth < 0.8) continue;
            floes.push({ x, y: this.data.waterLevel - 0.05, z, rot: random() * Math.PI * 2, s: 0.5 + random() * 1.3, sy: 1, r: 1, tx: (random() - 0.5) * 0.06 });
        }
        this.add(M.iceFloe(27), solid, floes, { shadow: false, water: true, name: 'floes' });
        // penguins stand on some of the floes (the top of a floe is 0.11 m above its middle)
        this.add(M.penguin(), smooth, floes.filter((f, i) => i % 4 === 0 && f.s > 0.8).map(f => ({ x: f.x, y: f.y + 0.1 * f.s, z: f.z, rot: random() * Math.PI * 2, s: 0.9 + random() * 0.3, r: 0.2 })), { water: true, name: 'penguins' });
        this.add(M.bush(26, ['#e8f0f6', '#d5e2ec', '#f4f8fb'], null, '#ffffff'), smooth, scatter.place(n(1 / 40), dry, { big: 0.5 }).map(p => item(p, random, 0.6 + random() * 0.5, { r: 0.5, dy: -0.1 })), { name: 'snowbush' });
        this.cliffRocks(scatter, random, n, M.cliffRock(28, ['#7f8b98', '#4a535e'], { snow: true }), 1 / 45);
        this.add(M.snowDrift(29), smooth, scatter.place(n(1 / 45), p => flat(p) && p.slope < 0.35, { big: 0.6, bunnyGap: 1.4, tries: 60 }).map(p => item(p, random, 0.8 + random() * 0.8, { r: 0.6, dy: -0.06, sx: 1.4 })), { shadow: false, name: 'drifts', clear: true });
        this.add(M.twigs(30), this.mats.plants, scatter.place(n(1 / 35), dry, { tries: 4, bunnyGap: 0.8 }).map(p => item(p, random, 0.7 + random() * 0.6, { r: 0.1, dy: -0.03 })), { shadow: false, name: 'twigs' });
        this.add(M.pebbles(38, ['#7f8b98', '#5f6a76', '#9aa6b2']), solid, scatter.place(n(1 / 40), p => p.a > -0.2 && p.slope < 0.8, { tries: 3, bunnyGap: 0.5 }).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.2, dy: -0.02 })), { shadow: false, name: 'pebbles' });
        this.add(M.igloo(), smooth, scatter.place(1, p => p.a > 0.5 && p.slope < 0.6, { big: 1.0, bunnyGap: 2.6, tries: 900 }).map(p => item(p, random, 0.85, { r: 1.2, dy: -0.25 })), { name: 'igloo', clear: true });
        this.trails(random, 4, '#b4c8da');
        this.grassLayers(scatter, random, n, p => p.a > 0.3 && p.slope < 0.5, [
            ['#8d8a6a', '#b9b48a', '#e8e6d0', 0.32],
            ['#7f93a3', '#a9bccb', '#e6f0f7', 0.28],
        ], 4);
    }

    desert(scatter, random, n, dry, flat, shore, centres) {
        const { solid, smooth, plants, leaves } = this.mats;
        const cactusSpots = scatter.place(n(1 / 20), p => dry(p) && p.slope < 0.6, { big: 1.0, bunnyGap: 2.2 });
        const saguaros = [M.saguaro(31), M.saguaro(32)];
        const sag = [[], []], barrels = [], pears = [];
        cactusSpots.forEach(p => {
            const r = random();
            const it = item(p, random, 0.75 + random() * 0.6, { r: 0.4, dy: -0.05 });
            if (r < 0.45) sag[r < 0.22 ? 0 : 1].push(it); else if (r < 0.75) barrels.push(it); else pears.push(it);
        });
        saguaros.forEach((g, k) => this.add(g, smooth, sag[k], { name: 'saguaro' }));
        this.add(M.barrelCactus(), smooth, barrels, { name: 'barrel' });
        this.add(M.pricklyPear(33), smooth, pears, { name: 'pear' });
        // palms where there is water close by
        const palms = scatter.place(Math.max(4, Math.round(this.area / 90)), p => p.a > 0.2 && p.a < 1.6 && p.slope < 0.5, { big: 1.4, bunnyGap: 2.2, tries: 40 });
        this.add(M.palm(34), leaves, palms.map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.6, dy: -0.05 })), { name: 'palm' });
        const stones = scatter.place(n(1 / 50), p => p.a > -0.2, { big: 1.0 });
        this.add(M.sandstone(35), solid, stones.filter((_, i) => i % 2 === 0).map(p => item(p, random, 0.6 + random() * 1.1, { r: 0.7, dy: -0.15 })), { name: 'sandstone' });
        this.add(M.rock(36, ['#b8693d', '#8a4a2a']), solid, stones.filter((_, i) => i % 2 === 1).map(p => item(p, random, 0.5 + random() * 1.1, { r: 0.5, dy: -0.12 })), { name: 'rock' });
        const archSpot = scatter.place(1, p => p.a > 0.8 && p.slope < 0.25, { big: 2.5, bunnyGap: 3.5, tries: 200 });
        this.add(M.arch(), solid, archSpot.map(p => item(p, random, 1.0, { r: 2.0, dy: -0.2 })), { name: 'arch' });
        this.add(M.dryBush(37), plants, scatter.place(n(1 / 10), dry, { bunnyGap: 0.8 }).map(p => item(p, random, 0.45 + random() * 0.45, { r: 0.3 })), { shadow: false, name: 'drybush' });
        this.add(M.bones(), smooth, scatter.place(Math.max(1, Math.round(this.area / 350)), flat, { big: 0.5 }).map(p => item(p, random, 0.9 + random() * 0.4, { r: 0.3 })), { name: 'bones' });
        this.cliffRocks(scatter, random, n, M.cliffRock(39, ['#c27a45', '#8a4a2a']));
        this.add(M.pebbles(40, ['#c28a55', '#a86a3c', '#d9a96e']), solid, scatter.place(n(1 / 30), p => p.a > -0.2 && p.slope < 0.8, { tries: 3, bunnyGap: 0.5 }).map(p => item(p, random, 0.8 + random() * 0.7, { r: 0.2, dy: -0.02 })), { shadow: false, name: 'pebbles' });
        this.add(M.cattleSkull(), smooth, scatter.place(Math.max(2, Math.round(this.area / 300)), flat, { big: 0.5, bunnyGap: 1.6, tries: 80 }).map(p => item(p, random, 0.9 + random() * 0.4, { r: 0.3, dy: -0.03, tx: (random() - 0.5) * 0.3 })), { name: 'skulls', clear: true });
        this.add(M.pots(41), smooth, scatter.place(Math.max(1, Math.round(this.area / 450)), flat, { big: 0.7, bunnyGap: 2, tries: 100 }).map(p => item(p, random, 0.9 + random() * 0.3, { r: 0.4, dy: -0.02 })), { name: 'pots', clear: true });
        this.add(M.deadTree(42), solid, scatter.place(Math.max(2, Math.round(this.area / 320)), p => dry(p) && p.slope < 0.5, { big: 1.4, bunnyGap: 2.4, tries: 120 }).map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.6, dy: -0.05 })), { name: 'deadtree', clear: true });
        this.trails(random, 2, '#c99c62', 18);
        this.grassLayers(scatter, random, n, p => p.a > 0.25 && p.a < 2.5 && p.slope < 0.5, [
            ['#8a7a3e', '#b9a35a', '#e8d58a', 0.36],
        ], 2.5);
    }

    moon(scatter, random, n, dry, flat, centres) {
        const { solid } = this.mats;
        const boulders = scatter.place(n(1 / 30), p => p.slope < 1.0, { big: 0.7 });
        this.add(M.rock(41, ['#6c6d76', '#4a4b53']), solid, boulders.map(p => item(p, random, 0.5 + random() * 1.5, { r: 0.5, dy: -0.15, tx: (random() - 0.5) * 0.4 })), { name: 'boulder' });
        this.add(M.rock(42, ['#8a8b93', '#5e5f68']), solid, scatter.place(n(1 / 6), p => p.slope < 1.0, { tries: 3, bunnyGap: 0.6 }).map(p => item(p, random, 0.12 + random() * 0.22, { r: 0.1, dy: -0.03 })), { shadow: false, name: 'pebbles' });
        const glow = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, flatShading: true, emissive: 0x6a5cff, emissiveIntensity: 0.55, transparent: true, opacity: 0.92 }));
        const crystals = scatter.clusters(centres(Math.max(4, Math.round(this.area / 160)), dry), 3, 1.4, dry);
        this.add(M.moonCrystals(43), glow, crystals.map(p => item(p, random, 0.6 + random() * 0.9, { r: 0.3, dy: -0.05 })), { name: 'crystals' });
        this.crystalSpots = crystals;
        const big = p => p.a > 0.6 && p.slope < 0.3;
        this.add(M.lander(), solid, scatter.place(1, big, { big: 2.2, bunnyGap: 3.5, tries: 200 }).map(p => item(p, random, 1, { r: 1.2, dy: -0.02 })), { name: 'lander' });
        this.add(M.antenna(), solid, scatter.place(2, big, { big: 1.0, bunnyGap: 2.5, tries: 200 }).map(p => item(p, random, 0.9 + random() * 0.3, { r: 0.6 })), { name: 'antenna' });
        this.add(M.flag(), this.mats.smooth, scatter.place(1, big, { big: 0.8, bunnyGap: 2.5, tries: 200 }).map(p => item(p, random, 1, { r: 0.3, dy: -0.05 })), { name: 'flag' });
        this.add(M.rover(), solid, scatter.place(1, big, { big: 1.2, bunnyGap: 3, tries: 400 }).map(p => item(p, random, 1, { r: 0.8, dy: -0.02 })), { name: 'rover', clear: true });
        this.cliffRocks(scatter, random, n, M.cliffRock(44, ['#7c7d86', '#4a4b53']));
        this.add(M.craterRim(45), solid, scatter.place(n(1 / 90), p => p.a > 0.3 && p.slope < 0.2, { big: 1.0, bunnyGap: 1.8, tries: 60 }).map(p => item(p, random, 0.6 + random() * 0.8, { r: 0.9, dy: -0.05, sy: 0.8 + random() * 0.5 })), { shadow: false, name: 'craters' });
        this.trails(random, 3, '#5a5a63', 26);
    }

    // ---------------------------------------------------------------- houses, caves, the temple

    /** One house per island (the type of the theme) on the flattest open spot; its chimney smokes. */
    house(scatter, random, theme) {
        const kinds = {
            Meadow: ['farmhouse', B.farmhouse], Autumn: ['cottage', B.cottage], Snow: ['cabin', B.logCabin], Desert: ['adobe', B.adobe],
            Moon: ['dome', B.moonDome], Volcano: ['hut', B.obsidianHut],
        };
        const kind = kinds[theme];
        if (!kind) return;
        const d = this.data;
        // flat in a circle around (the size of the house): it must not hang over a slope
        const reach = { hut: 1.1, dome: 1.4 }[kind[0]] ?? 1.6;
        const level = p => {
            if (p.a < 0.6 || p.slope > 0.3) return false;
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                const h = d.heightAt(p.x + Math.cos(a) * reach, p.z + Math.sin(a) * reach);
                if (Math.abs(h - p.y) > 0.5 || h < d.waterLevel + 0.4) return false;
            }
            return true;
        };
        const spots = scatter.place(1, level, { big: reach + 0.8, bunnyGap: 3.0, tries: 3000 });
        const items = spots.map(p => {
            // the door looks towards the middle of the island, roughly
            const rot = Math.atan2(d.width / 2 - p.x, d.width / 2 - p.z) + (random() - 0.5) * 0.8;
            return { x: p.x, y: p.y - 0.12, z: p.z, rot, s: 1, r: 1.5, dy: -0.12 };
        });
        const layer = this.add(kind[1](), this.mats.solid, items, { name: 'house', clear: true });
        if (layer && B.CHIMNEYS[kind[0]]) {
            const it = items[0];
            const local = B.CHIMNEYS[kind[0]].clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), it.rot);
            this.chimneys.push({ x: it.x + local.x, y: it.y + local.y, z: it.z + local.z, item: it, size: 1 });
        }
        if (layer && theme === 'Autumn') {
            // jack-o'-lanterns at the door
            const it = items[0];
            const lanterns = [-0.55, 0.85].map(side => {
                const x = it.x + Math.sin(it.rot) * 1.25 + Math.cos(it.rot) * side, z = it.z + Math.cos(it.rot) * 1.25 - Math.sin(it.rot) * side;
                return { x, y: d.heightAt(x, z) - 0.02, z, rot: it.rot + (random() - 0.5) * 0.6, s: 1, r: 0.25 };
            });
            const glow = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xff7a1a, emissiveIntensity: 0.25 }));
            this.add(B.jackOLantern(), glow, lanterns, { name: 'lanterns' });
        }
    }

    /** The cave mouths: a rock frame at the mouth, a roof over the inner part, glowing things inside. */
    caves(random) {
        const caves = this.landmarks.filter(l => l.kind === 'cave');
        if (caves.length === 0) return;
        const theme = this.theme;
        const items = caves.map(l => ({ x: l.mouthX, y: l.floor, z: l.mouthZ, rot: l.yaw, s: 1, r: 1.2 }));
        this.add(B.caveFrame(theme, l0Width(caves)), this.mats.solid, items.map(it => ({ ...it })), { name: 'caveframe' });
        this.roofMaterial = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, transparent: true, opacity: 1 }));
        const roofs = this.add(B.caveRoof(theme, l0Width(caves), Math.max(2.5, caves[0].length - 0.8)), this.roofMaterial, items.map(it => ({ ...it, r: 1.6 })), { name: 'caveroof' });
        if (roofs) this.caveRoofs = caves;
        const glow = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: theme === 'Volcano' ? 0xff5a10 : 0x3ad6ff, emissiveIntensity: 0.9 }));
        this.add(B.caveGlow(theme), glow, items.map(it => ({ ...it, r: 0.3 })), { shadow: false, name: 'caveglow' });
        function l0Width(list) {
            return Math.max(2.2, list[0].width + 0.4);
        }
    }

    /** The ruins around the temple terrace of the jungle: pillars at the rim, broken walls, the idol at the back, paving in the floor. */
    temple(scatter, random, l) {
        const d = this.data;
        const half = l.size / 2;
        const at = (lx, lz, extra = {}) => ({ x: l.x + lx, y: l.floor - 0.02, z: l.z + lz, rot: 0, s: 1, r: 0.4, ...extra });
        const ok = it => !scatter.nearBunny(it.x, it.z, 1.0);
        const pillars = [];
        for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [-1, 0], [1, 0]]) pillars.push(at(px * (half - 0.4), pz * (half - 0.4), { rot: random() }));
        this.add(B.templePillar(201), this.mats.solid, pillars.filter((_, i) => i % 2 === 0).filter(ok), { name: 'pillars' });
        this.add(B.templePillar(202), this.mats.solid, pillars.filter((_, i) => i % 2 === 1).filter(ok), { name: 'pillars2' });
        this.add(B.templeWall(203), this.mats.solid, [at(-half * 0.45, -half + 0.2), at(half + 0.0, half * 0.35, { rot: Math.PI / 2 })].filter(ok), { name: 'templewall' });
        this.add(B.templeStatue(), this.mats.solid, [at(0, -half + 0.9)].filter(ok), { name: 'idol', clear: true });
        const tiles = [];
        for (let i = 0; i < 7; i++) tiles.push(at((random() - 0.5) * (l.size - 2.5), (random() - 0.5) * (l.size - 2.5), { rot: random() * Math.PI, s: 0.8 + random() * 0.3, y: l.floor + 0.01 }));
        this.add(B.paving(204), this.mats.decal, tiles, { shadow: false, name: 'paving' });
        // the jungle creeps back: ferns and big leaves at the rim of the terrace
        const rim = [];
        for (let i = 0; i < 22; i++) {
            const a = random() * Math.PI * 2, r = half + 0.2 + random() * 1.0;
            const x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r;
            if (!d.inside(x, z) || scatter.nearBunny(x, z, 0.9)) continue;
            rim.push({ x, y: d.heightAt(x, z) - 0.02, z, rot: random() * Math.PI * 2, s: 0.7 + random() * 0.5, r: 0.1 });
        }
        this.add(M.fern(205), this.mats.plants, rim, { shadow: false, name: 'templeferns' });
    }

    /** The caldera of the volcano: a pool of lava in it, and smoke above. */
    volcanoTop() {
        const v = findVolcano(this.data);
        if (!v) return;
        this.volcanoInfo = v;
        const pool = new THREE.Mesh(new THREE.CircleGeometry(v.radius, 28).rotateX(-Math.PI / 2), lavaMaterial(this.uniforms, true));
        pool.position.set(v.x, v.surface, v.z);
        pool.name = 'caldera';
        this.pool = pool;
        this.group.add(pool);
        this.chimneys.push({ x: v.x, y: v.floor + 0.6, z: v.z, item: null, size: 3.2 });
    }

    /** The waterfall of the jungle: a ledge of rocks at the pond and the falling water in front of it. */
    waterfall(scatter, random) {
        const pond = findPonds(this.data);
        if (!pond || pond.shore.length === 0) return;
        const d = this.data;
        // the shore point that lies highest around (rocks fit best there) and keeps away from the bunnies
        let best = null, bestScore = -Infinity;
        for (let i = 0; i < pond.shore.length; i += 2) {
            const p = pond.shore[i];
            if (scatter.nearBunny(p.x, p.z, 2.5)) continue;
            const away = Math.atan2(p.x - pond.x, p.z - pond.z);
            const behind = d.heightAt(p.x + Math.sin(away) * 1.5, p.z + Math.cos(away) * 1.5);
            const score = behind - p.y + random() * 0.2;
            if (score > bestScore) { bestScore = score; best = { ...p, away }; }
        }
        if (!best) return;
        const rot = best.away + Math.PI; // the front of the ledge looks at the pond
        const base = { x: best.x + Math.sin(best.away) * 0.7, z: best.z + Math.cos(best.away) * 0.7 };
        const y = d.heightAt(base.x, base.z) - 0.1;
        this.add(B.waterfallRocks(this.theme), this.mats.solid, [{ x: base.x, y, z: base.z, rot, s: 1, r: 1.3 }], { name: 'falls' });
        scatter.taken.push({ x: base.x, z: base.z, r: 1.6 });
        // the water: a ribbon from the top of the ledge down into the pond
        const height = y + 2.0 - d.waterLevel;
        const ribbon = new THREE.PlaneGeometry(0.9, height, 1, 12);
        const p = ribbon.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const t = (p.getY(i) + height / 2) / height; // 0 bottom, 1 top
            p.setZ(i, 0.15 + Math.pow(1 - t, 1.6) * 0.75);
        }
        ribbon.translate(0, height / 2, 0);
        const fall = new THREE.Mesh(ribbon, waterfallMaterial(this.uniforms));
        fall.position.set(base.x, d.waterLevel, base.z);
        fall.rotation.y = rot;
        fall.name = 'waterfall';
        this.falls = fall;
        this.fallsBase = { x: base.x + Math.sin(rot) * 0.95, z: base.z + Math.cos(rot) * 0.95 };
        this.group.add(fall);
    }

    // ---------------------------------------------------------------- the newer themes

    autumn(scatter, random, n, dry, flat, shore, centres) {
        const { solid, smooth, plants, leaves } = this.mats;
        const palettes = [['#e8742a', '#f29a3a', '#d65a1e', '#f2b84a'], ['#c8321e', '#e0502a', '#a8281a', '#f07a3a'], ['#f2c43a', '#e8a82a', '#ffd95a', '#d6902a']];
        const treeSpots = scatter.place(n(1 / 18), p => dry(p) && p.slope < 0.6, { big: 2.0, bunnyGap: 2.4 });
        const groups = [[], [], [], []];
        treeSpots.forEach(p => groups[random() < 0.15 ? 3 : Math.floor(random() * 3)].push(item(p, random, 0.8 + random() * 0.45, { r: 1.1, dy: -0.05 })));
        palettes.forEach((pal, k) => this.add(B.autumnTree(300 + k, pal), leaves, groups[k], { name: 'autumntree' }));
        this.add(M.pine(304, false), leaves, groups[3], { name: 'pine' });
        // a carpet of leaves: under every tree and in drifts across the meadow
        this.add(M.fallenLeaves(305), plants, treeSpots.map(p => item(p, random, 1.0 + random() * 0.5, { r: 0.1 })), { shadow: false, name: 'leaves' });
        this.add(M.fallenLeaves(306), plants, scatter.place(n(1 / 9), p => p.a > 0.3 && p.slope < 0.6, { tries: 3, bunnyGap: 0.5 }).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.1 })), { shadow: false, name: 'leaves2' });
        const bushes = scatter.place(n(1 / 22), dry, { big: 0.8 });
        this.add(M.bush(307, ['#b8421e', '#d6602a', '#8a3a1a'], '#3a1a4a', '#f2a04a'), smooth, bushes.map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.6, dy: -0.05 })), { name: 'bush' });
        // pumpkin fields with a scarecrow
        const fields = centres(Math.max(2, Math.round(this.area / 280)), flat);
        const pumpkins = [];
        fields.forEach(f => {
            for (let i = 0; i < 16; i++) {
                const a = random() * Math.PI * 2, r = Math.sqrt(random()) * 2.0;
                const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
                if (!this.data.inside(x, z) || scatter.nearBunny(x, z, 0.9)) continue;
                const y = this.data.heightAt(x, z);
                if (y < this.data.waterLevel + 0.4 || this.data.slopeAt(x, z) > 0.55) continue;
                pumpkins.push({ x, y: y - 0.03, z, rot: random() * Math.PI * 2, s: 0.8 + random() * 0.6, r: 0.25 });
            }
        });
        this.add(B.pumpkin(308), smooth, pumpkins.filter((_, i) => i % 2 === 0), { name: 'pumpkins' });
        this.add(B.pumpkin(309), smooth, pumpkins.filter((_, i) => i % 2 === 1), { name: 'pumpkins2' });
        this.add(B.scarecrow(), solid, fields.slice(0, 2).filter(f => !scatter.nearBunny(f.x, f.z, 1.5)).map(f => item(f, random, 1, { r: 0.5, dy: -0.05 })), { name: 'scarecrow', clear: true });
        this.add(M.fence(), solid, fields.slice(0, 2).map(f => {
            const x = f.x - 2.4, z = f.z;
            return { x, y: this.data.heightAt(x, z) - 0.03, z, rot: Math.PI / 2 + random() * 0.4, s: 1, r: 1, dy: -0.03 };
        }).filter(it => it.y > this.data.waterLevel + 0.4), { name: 'fence' });
        this.add(M.haystack(), solid, scatter.place(Math.max(2, Math.round(this.area / 400)), flat, { big: 1.2, bunnyGap: 2 }).map(p => item(p, random, 0.9 + random() * 0.4, { r: 0.7, dy: -0.05 })), { name: 'hay' });
        this.add(B.toadstools(310), smooth, scatter.clusters(centres(Math.max(3, Math.round(this.area / 200)), dry), 3, 1.0, dry).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.15 })), { name: 'toadstools' });
        this.add(M.stump(311), solid, scatter.place(Math.max(2, Math.round(this.area / 260)), p => dry(p) && p.slope < 0.45, { big: 0.6, bunnyGap: 1.6, tries: 80 }).map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.35, dy: -0.04 })), { name: 'stump', clear: true });
        this.add(M.log(312), solid, scatter.place(Math.max(2, Math.round(this.area / 380)), p => dry(p) && p.slope < 0.38, { big: 1.1, bunnyGap: 2, tries: 120 }).map(p => item(p, random, 0.9 + random() * 0.3, { r: 0.9, dy: -0.06 })), { name: 'log', clear: true });
        this.add(M.rock(313, ['#8f857a', '#5a5048'], true), solid, scatter.place(n(1 / 50), p => p.a > -0.3, { big: 0.6 }).map(p => item(p, random, 0.6 + random() * 1.1, { r: 0.5, dy: -0.12 })), { name: 'rock' });
        this.cliffRocks(scatter, random, n, M.cliffRock(314, ['#8f857a', '#5a5048'], { moss: '#b8742a' }));
        this.add(M.pebbles(315, ['#8f857a', '#6f665c', '#a89a86']), solid, scatter.place(n(1 / 26), p => p.a > -0.2 && p.slope < 0.8, { tries: 3, bunnyGap: 0.5 }).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.2, dy: -0.01 })), { shadow: false, name: 'pebbles' });
        const reedSpots = scatter.clusters(centres(Math.max(2, Math.round(this.area / 200)), shore), 6, 1.4, shore);
        this.add(M.reeds(316), plants, reedSpots.map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.2, wet: true, dy: -0.05 })), { shadow: false, name: 'reeds' });
        this.lilies(scatter, random);
        this.grassLayers(scatter, random, n, p => p.a > 0.35 && p.slope < 0.78, [
            ['#987c23', '#c8a83a', '#ffd368', 0.4],
            ['#965421', '#d9872d', '#ffbc49', 0.36],
            ['#7c9022', '#b0b33b', '#e4e071', 0.42],
        ], 12);
    }

    volcano(scatter, random, n, dry, flat, centres) {
        const { solid, smooth, plants } = this.mats;
        const glow = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xff4a10, emissiveIntensity: 0.5 }));
        const glass = this.material(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.35, flatShading: true }));
        this.add(B.charredTree(320), solid, scatter.place(n(1 / 45), p => dry(p) && p.slope < 0.6, { big: 1.2, bunnyGap: 2.2 }).map(p => item(p, random, 0.8 + random() * 0.5, { r: 0.5, dy: -0.05 })), { name: 'charred' });
        this.add(B.basalt(321), solid, scatter.place(n(1 / 70), p => p.a > 0.2 && p.slope < 0.9, { big: 1.0, bunnyGap: 1.8, tries: 30 }).map(p => item(p, random, 0.7 + random() * 0.7, { r: 0.6, dy: -0.1 })), { name: 'basalt' });
        this.add(B.obsidian(322), glass, scatter.place(n(1 / 40), p => p.a > -0.2, { big: 0.6 }).map(p => item(p, random, 0.4 + random() * 1.0, { r: 0.4, dy: -0.08, tx: (random() - 0.5) * 0.4 })), { name: 'obsidian' });
        this.add(M.rock(323, ['#3a3540', '#1e1b24']), solid, scatter.place(n(1 / 35), p => p.a > -0.3, { big: 0.6 }).map(p => item(p, random, 0.5 + random() * 1.3, { r: 0.5, dy: -0.12 })), { name: 'rock' });
        this.cliffRocks(scatter, random, n, M.cliffRock(324, ['#3a3540', '#16131a']));
        this.add(M.pebbles(325, ['#2a2630', '#3a3540', '#5a3a2a']), solid, scatter.place(n(1 / 14), p => p.a > -0.2 && p.slope < 0.9, { tries: 3, bunnyGap: 0.5 }).map(p => item(p, random, 0.8 + random() * 0.7, { r: 0.2, dy: -0.01 })), { shadow: false, name: 'pebbles' });
        this.add(M.bones(), smooth, scatter.place(Math.max(1, Math.round(this.area / 400)), flat, { big: 0.5 }).map(p => item(p, random, 0.9 + random() * 0.4, { r: 0.3 })), { name: 'bones' });
        this.add(M.cattleSkull(), smooth, scatter.place(Math.max(1, Math.round(this.area / 500)), flat, { big: 0.5, bunnyGap: 1.6, tries: 80 }).map(p => item(p, random, 0.9, { r: 0.3, dy: -0.03 })), { name: 'skulls', clear: true });
        // hardy grey grass in the ash and the odd fire flower
        this.add(M.dryBush(326), plants, scatter.place(n(1 / 24), dry, { bunnyGap: 0.8 }).map(p => item(p, random, 0.4 + random() * 0.4, { r: 0.3, tint: '#7a6a5a' })), { shadow: false, name: 'drybush' });
        const fire = scatter.clusters(centres(Math.max(3, Math.round(this.area / 220)), dry), 5, 1.2, dry);
        this.add(M.flower('#ff5a1a', '#ffd23a', 5), glow, fire.map(p => item(p, random, 0.6 + random() * 0.5, { r: 0.05 })), { shadow: false, name: 'fireflowers' });
        this.trails(random, 2, '#121016', 18);
        this.grassLayers(scatter, random, n, p => p.a > 0.4 && p.slope < 0.5, [
            ['#3a3430', '#6a5e52', '#a89a86', 0.3],
        ], 2);
    }

    jungle(scatter, random, n, dry, flat, shore, centres) {
        const { solid, smooth, plants, leaves } = this.mats;
        this.waterfall(scatter, random);
        const trees = scatter.place(n(1 / 14), p => dry(p) && p.slope < 0.7, { big: 1.9, bunnyGap: 2.4 });
        const tall = [[], []], palms = [];
        trees.forEach(p => {
            const it = item(p, random, 0.8 + random() * 0.4, { r: 1.2, dy: -0.05 });
            if (random() < 0.3) palms.push(it); else tall[random() < 0.5 ? 0 : 1].push(it);
        });
        tall.forEach((items, k) => this.add(B.jungleTree(330 + k), leaves, items, { name: 'jungletree' }));
        this.add(M.palm(332), leaves, palms, { name: 'palm' });
        this.add(B.bamboo(333), plants, scatter.place(n(1 / 70), p => dry(p) && p.slope < 0.5, { big: 0.9, bunnyGap: 1.8 }).map(p => item(p, random, 0.8 + random() * 0.4, { r: 0.5 })), { name: 'bamboo' });
        this.add(B.bigLeaf(334), plants, scatter.place(n(1 / 10), p => dry(p) && p.slope < 0.8, { bunnyGap: 0.9 }).map(p => item(p, random, 0.8 + random() * 0.7, { r: 0.4, dy: -0.03 })), { shadow: false, name: 'bigleaf' });
        this.add(M.fern(335), plants, scatter.place(n(1 / 9), p => p.a > 0.3 && p.slope < 0.85, { tries: 3, bunnyGap: 0.7 }).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.1, dy: -0.02 })), { shadow: false, name: 'ferns' });
        this.add(M.bush(336, ['#2f7f2a', '#3a8f30', '#1f6a24'], '#f25a7a', '#7fd05a'), smooth, scatter.place(n(1 / 18), dry, { big: 0.7 }).map(p => item(p, random, 0.8 + random() * 0.6, { r: 0.6, dy: -0.05 })), { name: 'bush' });
        const tropical = [['#ff3a6a', '#ffd23a'], ['#ff8a1a', '#7a1a1a'], ['#b04aff', '#ffffff'], ['#ffd23a', '#e0501a']];
        tropical.forEach(([petal, centre], k) => {
            const spots = scatter.clusters(centres(Math.max(2, Math.round(this.area / 220)), dry), 8, 1.3, dry);
            this.add(M.flower(petal, centre, 5 + k), plants, spots.map(p => item(p, random, 0.9 + random() * 0.7, { r: 0.05 })), { shadow: false, name: 'flowers' });
        });
        this.add(M.mushroom('#e0602a'), smooth, scatter.clusters(centres(3, dry), 5, 0.7, dry).map(p => item(p, random, 0.7 + random() * 0.8, { r: 0.08 })), { name: 'mushrooms' });
        this.add(M.rock(337, ['#7d8a72', '#48523f'], true), solid, scatter.place(n(1 / 45), p => p.a > -0.3, { big: 0.6 }).map(p => item(p, random, 0.6 + random() * 1.2, { r: 0.5, dy: -0.12 })), { name: 'rock' });
        this.cliffRocks(scatter, random, n, M.cliffRock(338, ['#7d8a72', '#48523f'], { moss: '#3f8a2c' }), 1 / 34);
        this.add(M.log(339), solid, scatter.place(Math.max(2, Math.round(this.area / 350)), p => dry(p) && p.slope < 0.38, { big: 1.1, bunnyGap: 2, tries: 120 }).map(p => item(p, random, 0.9 + random() * 0.3, { r: 0.9, dy: -0.06 })), { name: 'log', clear: true });
        const reedSpots = scatter.clusters(centres(Math.max(3, Math.round(this.area / 160)), shore), 7, 1.4, shore);
        this.add(M.reeds(340), plants, reedSpots.map(p => item(p, random, 0.9 + random() * 0.5, { r: 0.2, wet: true, dy: -0.05 })), { shadow: false, name: 'reeds' });
        this.lilies(scatter, random);
        this.grassLayers(scatter, random, n, p => p.a > 0.3 && p.slope < 0.85, [
            ['#23804e', '#48af44', '#94d85a', 0.43],
            ['#209353', '#56bf40', '#b8e86a', 0.48],
        ], 10);
    }

    crater(x, z, radius) {
        for (const layer of this.layers) layer.crater(x, z, radius, this.data);
        if (this.falls && Math.hypot(this.falls.position.x - x, this.falls.position.z - z) < radius + 1) this.falls.visible = false;
        if (this.sails) {
            const it = this.sailsOf;
            if (it.gone) this.sails.visible = false;
            else this.sails.position.y = it.y + M.WINDMILL_HUB.y * it.s; // the tower may have sunk onto a crater rim
        }
    }

    /** What moves: the sails of the windmill (faster with more wind). */
    update(dt, wind, bunnies, active) {
        const p = active?.alive && active.position;
        if (p) this.focus.value.set(p.x, p.y + 0.84, p.z, 1);
        else this.focus.value.w = 0;
        if (this.sails?.visible) this.sails.rotation.z -= dt * (0.5 + Math.min(2.5, wind.length() * 0.5));
        // the roof of a cave fades while a bunny is inside (so it can still be seen and aimed with)
        if (this.roofMaterial && this.caveRoofs.length) {
            let inside = false;
            if (bunnies) {
                for (const b of bunnies) {
                    if (b.alive === false) continue;
                    for (const l of this.caveRoofs) {
                        const dx = b.position.x - l.x, dz = b.position.z - l.z;
                        if (Math.abs(dx * l.ax + dz * l.az) < l.length / 2 + 0.4 && Math.abs(dx * l.az - dz * l.ax) < l.width / 2 + 0.6) inside = true;
                    }
                }
            }
            const goal = inside ? 0.25 : 1;
            const m = this.roofMaterial;
            m.opacity += (goal - m.opacity) * (1 - Math.exp(-dt * 6));
            m.depthWrite = m.opacity > 0.95;
        }
    }

    dispose() {
        this.sails?.geometry.dispose();
        this.pool?.geometry.dispose();
        this.pool?.material.dispose();
        this.falls?.geometry.dispose();
        this.falls?.material.dispose();
        for (const layer of this.layers) layer.dispose();
        for (const m of this.materials) m.dispose();
    }
}
