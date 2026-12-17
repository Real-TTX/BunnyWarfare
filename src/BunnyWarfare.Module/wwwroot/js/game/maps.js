// Top-down maps for the cards and lobby. Each theme shades playable heights and hazards separately.
import { worldTerrain, worlds } from './api.js';

const PALETTES = {
    Meadow: { deep: [22, 74, 128], shallow: [64, 170, 200], beach: [232, 210, 150], low: [110, 180, 72], high: [56, 120, 48], peak: [138, 128, 112] },
    Snow: { deep: [30, 66, 98], shallow: [96, 156, 186], beach: [196, 206, 214], low: [226, 234, 242], high: [242, 247, 252], peak: [255, 255, 255] },
    Desert: { deep: [18, 92, 120], shallow: [70, 196, 196], beach: [240, 220, 160], low: [232, 190, 122], high: [204, 146, 84], peak: [168, 112, 70] },
    Moon: { deep: [10, 10, 22], shallow: [22, 22, 40], beach: [96, 96, 104], low: [132, 132, 140], high: [170, 170, 178], peak: [206, 206, 212] },
    Autumn: { deep: [26, 74, 110], shallow: [80, 170, 170], beach: [226, 204, 148], low: [200, 150, 60], high: [190, 90, 40], peak: [140, 128, 112] },
    Volcano: { deep: [150, 40, 10], shallow: [255, 120, 30], beach: [40, 36, 42], low: [64, 56, 62], high: [44, 38, 46], peak: [120, 60, 40] },
    Jungle: { deep: [16, 90, 90], shallow: [70, 200, 160], beach: [232, 214, 160], low: [70, 150, 50], high: [40, 110, 40], peak: [118, 130, 104] },
    City: { deep: [25, 27, 55], shallow: [83, 68, 127], beach: [247, 126, 128], low: [82, 100, 177], high: [90, 181, 218], peak: [224, 249, 253] },
    Foundry: { deep: [252, 114, 22], shallow: [255, 215, 72], beach: [245, 163, 62], low: [46, 49, 64], high: [82, 107, 120], peak: [179, 197, 197] },
    Canyon: { deep: [71, 33, 42], shallow: [136, 59, 49], beach: [173, 71, 42], low: [205, 91, 52], high: [236, 147, 80], peak: [255, 221, 155] },
    Castle: { deep: [21, 79, 105], shallow: [58, 158, 163], beach: [195, 188, 141], low: [135, 174, 87], high: [173, 165, 154], peak: [238, 224, 191] },
    Station: { deep: [11, 12, 39], shallow: [62, 53, 117], beach: [50, 191, 224], low: [65, 103, 158], high: [104, 207, 240], peak: [230, 251, 255] },
    Fleet: { deep: [13, 69, 117], shallow: [25, 173, 193], beach: [111, 58, 41], low: [143, 80, 46], high: [208, 144, 71], peak: [255, 216, 139] },
};

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function decode(base64) {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    return new Float32Array(bytes.buffer);
}

/** Draws a terrain dto ({ size, heights, waterLevel, theme }) onto a canvas (any size; drawn at the canvas' pixel size). */
export function drawMap(canvas, terrain) {
    const heights = terrain._decoded ?? (terrain._decoded = decode(terrain.heights));
    const size = terrain.size;
    const p = PALETTES[terrain.theme] ?? PALETTES.Meadow;
    let top = 1;
    for (const h of heights) top = Math.max(top, h - terrain.waterLevel);
    const image = new ImageData(size, size);
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            const i = z * size + x;
            const h = heights[i] - terrain.waterLevel;
            let c;
            if (h < 0) {
                c = mix(p.shallow, p.deep, Math.min(1, -h / 3));
            } else {
                const t = Math.min(1, h / top);
                c = h < 0.35 ? p.beach : t < 0.5 ? mix(p.low, p.high, t / 0.5) : mix(p.high, p.peak, (t - 0.5) / 0.5);
                // light from the north-west
                const hx = heights[z * size + Math.min(size - 1, x + 1)] - heights[z * size + Math.max(0, x - 1)];
                const hz = heights[Math.min(size - 1, z + 1) * size + x] - heights[Math.max(0, z - 1) * size + x];
                const shade = Math.max(0.6, Math.min(1.25, 1 - (hx + hz) * 0.35));
                c = [c[0] * shade, c[1] * shade, c[2] * shade];
            }
            image.data[i * 4] = c[0];
            image.data[i * 4 + 1] = c[1];
            image.data[i * 4 + 2] = c[2];
            image.data[i * 4 + 3] = 255;
        }
    }
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    off.getContext('2d').putImageData(image, 0, 0);
    const rect = canvas.getBoundingClientRect();
    const px = Math.max(96, Math.round((rect.width || 160) * Math.min(2, devicePixelRatio || 1)));
    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, px, px);
}

/** A canvas that fills itself with the map of a world (by id), quietly empty when it fails. */
export function mapCanvas(worldId) {
    const canvas = document.createElement('canvas');
    if (worldId !== null && worldId !== undefined) {
        worldTerrain(worldId).then(t => requestAnimationFrame(() => drawMap(canvas, t))).catch(() => {});
    }
    return canvas;
}

/** The same by the name of a world (open matches and the lobby only know the name). */
export function mapCanvasByName(worldName) {
    const canvas = document.createElement('canvas');
    worlds()
        .then(list => list.find(w => w.name === worldName))
        .then(w => (w ? worldTerrain(w.id) : null))
        .then(t => t && requestAnimationFrame(() => drawMap(canvas, t)))
        .catch(() => {});
    return canvas;
}
