// A ring of distant, unplayable scenery. Baked vertex colours and a single merged mesh
// keep the whole panorama to one draw call, outside the island's shadow map.
import * as THREE from 'three';
import { merge, paint, seeded } from './util.js';

// Shore, rock in shadow / sunlight, summit, radius of the top plateau.
const biomes = {
    Meadow: ['#ddfafa', '#487299', '#79b9af', '#9cce6c', 0.54],
    Autumn: ['#ffecca', '#795b71', '#c18876', '#e4a857', 0.48],
    Jungle: ['#a4f3d9', '#245760', '#47957e', '#79be43', 0.42],
    Desert: ['#fee4a8', '#b35d4c', '#ea9153', '#ffcd80', 0.66],
    Snow: ['#b2f3ff', '#496f9d', '#a8d7e9', '#fffaff', 0.07],
    Volcano: ['#ffa043', '#302741', '#6b4158', '#eb5736', 0.23],
};

function outcrop(parts, random, theme, x, z, r, h) {
    const [shore, shadow, sun, top, radius] = biomes[theme] ?? biomes.Meadow;
    const plateau = radius * random.range(0.7, 1.1);
    const shoulder = theme === 'Snow' ? 0.49 : theme === 'Volcano' ? 0.28 : 0.8;
    const rings = [
        [1.1, -0.035], [1.09, 0.006], [1.0, 0.009],
        [plateau + (1 - plateau) * shoulder, h * 0.43],
        [plateau + 0.085, h * 0.88], [plateau, h], [0, h],
    ].map(([rad, y]) => new THREE.Vector2(rad * r, y));
    const rock = new THREE.LatheGeometry(rings, 11);
    const p = rock.attributes.position;
    const phase = random() * Math.PI * 2;
    for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), pz = p.getZ(i), y = p.getY(i);
        const a = Math.atan2(pz, px);
        const width = 1 + 0.15 * Math.sin(3 * a + phase) + 0.09 * Math.cos(5 * a + phase);
        const dy = y * 0.12 * Math.sin(4 * a + phase) * Math.min(1, Math.hypot(px, pz) / r);
        p.setXYZ(i, px * width + x, y + dy, pz * width + z);
    }
    rock.computeVertexNormals();
    parts.push(paint(rock, (px, y, pz, nx, ny, nz) => {
        if (y < 0.008) return shore;
        if (y >= h * (theme === 'Snow' ? 0.64 : 0.96)) return top;
        if (theme === 'Desert' && y < h * 0.38) return '#df8657';
        return nx + ny - nz > 0.48 ? sun : shadow;
    }));

    if (r < 0.12 || !['Meadow', 'Autumn', 'Jungle'].includes(theme)) return;
    for (let i = 0; i < 7; i++) {
        const a = random() * Math.PI * 2;
        const d = random() * r * plateau * 0.86;
        const height = random.range(0.04, 0.105);
        const crown = theme === 'Jungle'
            ? new THREE.IcosahedronGeometry(height * 0.65, 0)
            : new THREE.ConeGeometry(height * 0.34, height, 6);
        crown.translate(x + Math.cos(a) * d, h + 0.22 * height, z + Math.sin(a) * d);
        parts.push(paint(crown, theme === 'Autumn' ? random.pick(['#a54239', '#ce7730']) : random.pick(['#357775', '#4b9563'])));
    }
}

export function horizon(data, theme, seed) {
    const parts = [];
    const random = seeded(seed);
    // Scale with the island and keep the scenery clear of even the widest normal camera orbit.
    const span = Math.max(42, data.width);
    const count = theme === 'Moon' ? 34 : 12;
    for (let i = 0; i < count; i++) {
        const angle = (i + random.range(-0.25, 0.25)) * Math.PI * 2 / count;
        const dist = random.range(1.95, 2.45);
        const x = Math.cos(angle) * dist, z = Math.sin(angle) * dist;
        if (theme === 'Moon') {
            const asteroid = new THREE.DodecahedronGeometry(random.range(0.012, 0.085), 0);
            asteroid.scale(random.range(0.6, 1.5), 1, random.range(0.6, 1.4));
            asteroid.rotateX(angle);
            asteroid.translate(x, random.range(-0.62, 0.34), z);
            parts.push(paint(asteroid, (px, y, pz, nx, ny) => ny - nx > 0.5 ? '#928dc5' : '#433b72'));
            continue;
        }
        const r = random.range(0.14, 0.39);
        const h = random.range(0.09, 0.28) * (theme === 'Meadow' || theme === 'Autumn' ? 0.78 : 1.3);
        outcrop(parts, random, theme, x, z, r, h);
        // Twin peaks and small skerries break up the silhouette.
        for (const side of [-1, 1]) {
            const offset = side * r * random.range(0.8, 1.55);
            outcrop(parts, random, theme, x - Math.sin(angle) * offset, z + Math.cos(angle) * offset,
                r * random.range(0.32, 0.69), h * random.range(0.2, 0.72));
        }
    }
    const mesh = new THREE.Mesh(merge(parts), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    mesh.name = 'horizon';
    mesh.position.set(data.width / 2, data.waterLevel, data.width / 2);
    mesh.scale.setScalar(span);
    return mesh;
}
