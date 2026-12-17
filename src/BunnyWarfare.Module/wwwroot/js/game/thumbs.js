// The standard maps ship with screenshots. Custom or modified islands are photographed once in a small hidden stage (ground, sea, sky, plants,
// houses, a few bunnies from /api/showcase), photographed from a 3/4 angle and kept as a WebP data URL – in memory and in localStorage
// (keyed by the world and a hash of its height map, so an island changed in the administration gets a new picture).
// One shot after the other, so the menu stays responsive; until a shot is ready, the flat map (maps.js) stands in.
//
//   worldShot(worldId) → Promise<string>        the URL of the screenshot
//   shotElement(worldId, className?) → element  a box with the flat map that turns into the screenshot when it is ready
import * as THREE from 'three';
import { isVenue } from './world/surfaces.js';
import { Stage } from './scene.js';
import { World } from './world.js';
import { activeParticles, setActiveParticles } from './effects.js';
import { api, worldTerrain } from './api.js';
import { mapCanvas } from './maps.js';

const VERSION = 'v3';
// These photographs come from render() below. The terrain is the key, since a custom
// server can rename any island, replace it, or use a completely different set of ids.
const bundled = new Set([
    'Castle-1lrsalv', 'Station-flv7w', 'Fleet-1u29x6m',
    'City-1y0vm3h', 'Foundry-e77vpu', 'Canyon-118ngaw',
    'Autumn-9jfd0y', 'Desert-14ahean', 'Desert-w049hr', 'Jungle-u0kao6',
    'Meadow-1oinlc3', 'Meadow-1wo4jif', 'Moon-1vtrdiv', 'Moon-dhshhx',
    'Snow-1qhpjc8', 'Snow-sfnh79', 'Volcano-7opydj', 'Volcano-paqoau',
]);
const WIDTH = 832, HEIGHT = 468;
const memory = new Map();   // key → Promise<string>
let stage = null;
let queue = Promise.resolve();

function hashOf(text) {
    let h = 2166136261;
    const step = Math.max(1, Math.floor(text.length / 4096));
    for (let i = 0; i < text.length; i += step) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return ((h ^ text.length) >>> 0).toString(36);
}

function hiddenStage() {
    if (stage) return stage;
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = `position:fixed;left:-${WIDTH * 2}px;top:0;width:${WIDTH}px;height:${HEIGHT}px;pointer-events:none;overflow:hidden`;
    document.body.append(box);
    stage = new Stage(box);
    stage.renderer.setPixelRatio(1);
    stage.renderer.setSize(WIDTH, HEIGHT);
    stage.camera.aspect = WIDTH / HEIGHT;
    stage.camera.updateProjectionMatrix();
    return stage;
}

/** Builds the island, takes the picture, takes the island down again. */
function render(dto) {
    const s = hiddenStage();
    const before = activeParticles();
    const world = new World(s, { world: dto.world, teams: dto.teams ?? [], bunnies: dto.bunnies ?? [] });
    setActiveParticles(before); // the bunnies of the menu and the match keep their dust
    try {
        for (const b of world.bunnies.values()) {
            b.showLabel(false);
            b.labelHidden = true;
            b.attachFx({ emit() {} });
            b.play?.(['wave', 'cheer', 'idle'][b.id % 3]);
        }
        const w = world.width;
        const rig = s.rig;
        rig.yaw = Math.PI * 0.78 + (dto.world.size % 7) * 0.12;
        const arena = isVenue(dto.world.theme);
        rig.pitch = arena ? 0.61 : 0.54;
        rig.distance = Math.max(20, w * (arena ? .94 : .76));
        // Show the four towers, the six spokes or both broadsides.
        if (dto.world.theme === 'Castle') Object.assign(rig, { yaw: Math.PI - .56, pitch: .63, distance: w * 1.18 });
        if (dto.world.theme === 'Station') Object.assign(rig, { yaw: Math.PI - .24, pitch: .66, distance: w * 1.01 });
        if (dto.world.theme === 'Fleet') Object.assign(rig, { yaw: Math.PI + .47, pitch: .59, distance: w * 1.11 });
        rig.maxDistance = 200;
        const level = dto.world.waterLevel;
        const height = dto.world.theme === 'Castle' ? .19 : .5;
        rig.focus(new THREE.Vector3(w / 2, level + (arena ? (world.data.top - level) * height : 1.45), w / 2), true);
        // let the plants, the water and the bunnies settle into a pose
        for (let i = 0; i < 8; i++) {
            world.update(1 / 30, 4 + i / 30);
            rig.update(1 / 30); // no line-of-sight lift: the focus is the middle of the island at sea level, not a bunny
        }
        s.render();
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        canvas.getContext('2d').drawImage(s.renderer.domElement, 0, 0, WIDTH, HEIGHT);
        return canvas.toDataURL('image/webp', 0.89);
    } finally {
        world.dispose();
    }
}

/** The screenshot of a world (cached in memory and in localStorage). */
export function worldShot(worldId) {
    const id = String(worldId);
    return worldTerrain(worldId).then(terrain => {
        const scene = `${terrain.theme}-${hashOf(terrain.heights)}`;
        if (bundled.has(scene)) return `img/islands/${scene}.webp`;
        const key = `bw-shot-${VERSION}-${id}-${scene}`;
        if (memory.has(key)) return memory.get(key);
        try {
            const stored = localStorage.getItem(key);
            if (stored) return stored;
        } catch {
            // no storage: render every time
        }
        // one after the other; each waits for a free moment of the page
        const work = queue.then(() => new Promise(resolve => setTimeout(resolve, 30))).then(async () => {
            const dto = await api.get(`/showcase?worldId=${encodeURIComponent(worldId)}`);
            const url = render(dto);
            try {
                // old pictures of this world go
                for (let i = localStorage.length - 1; i >= 0; i--) {
                    const k = localStorage.key(i);
                    if (k?.startsWith(`bw-shot-`) && k.split('-')[3] === id && k !== key) localStorage.removeItem(k);
                }
                localStorage.setItem(key, url);
            } catch {
                // full: the memory cache still helps
            }
            return url;
        });
        queue = work.catch(() => {});
        memory.set(key, work);
        work.catch(() => memory.delete(key));
        return work;
    });
}

/** A box with the flat map that becomes the screenshot when it is ready (the class is for the layout). */
export function shotElement(worldId, className = 'shot') {
    const box = document.createElement('div');
    box.className = `${className} is-loading`;
    if (worldId === null || worldId === undefined) return box;
    const map = mapCanvas(worldId);
    map.className = 'shot-map';
    box.append(map);
    worldShot(worldId).then(url => {
        const img = new Image();
        img.alt = '';
        img.decoding = 'async';
        img.onload = () => {
            box.classList.remove('is-loading');
            map.replaceWith(img);
        };
        img.onerror = () => box.classList.remove('is-loading');
        img.src = url;
    }).catch(() => box.classList.remove('is-loading'));
    return box;
}
