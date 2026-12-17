// Renderer, light, sky and fog of a theme, and the camera that follows the action. The island itself (ground, water, plants) is built by World.
import * as THREE from 'three';
import { Sky, skyOf } from './world/sky.js';
import { disposeTree } from './world/util.js';

const THEMES = {
    Castle: { sun: 0xffedc3, sunIntensity: 3.08, hemiSky: 0xc3ebff, hemiGround: 0xccac94, hemiIntensity: 1.65, exposure: 1.04 },
    Station: { sun: 0xd1e8ff, sunIntensity: 2.7, hemiSky: 0xc1bdff, hemiGround: 0xff90dd, hemiIntensity: 1.26, exposure: 1.03 },
    Fleet: { sun: 0xffe6b2, sunIntensity: 3.25, hemiSky: 0xcdeaff, hemiGround: 0xffae72, hemiIntensity: 1.65, exposure: 1.03 },
    City: { sun: 0xffc7ba, sunIntensity: 2.45, hemiSky: 0xb7caff, hemiGround: 0xad78dd, hemiIntensity: 1.65, exposure: 1.06 },
    Foundry: { sun: 0xffddbe, sunIntensity: 2.6, hemiSky: 0xd8eaff, hemiGround: 0xff6830, hemiIntensity: 1.63, exposure: 1.08 },
    Canyon: { sun: 0xffebc0, sunIntensity: 3.1, hemiSky: 0xc3ebff, hemiGround: 0xffb287, hemiIntensity: 1.62, exposure: 1.02 },
    Meadow: { sun: 0xffefd0, sunIntensity: 3.1, hemiSky: 0xbeeaff, hemiGround: 0xe2c8a9, hemiIntensity: 1.55, exposure: 1.02 },
    Snow: { sun: 0xffefdf, sunIntensity: 2.35, hemiSky: 0xbadfff, hemiGround: 0xc3deff, hemiIntensity: 1.7, exposure: 0.94 },
    Desert: { sun: 0xffdfae, sunIntensity: 3.05, hemiSky: 0xc5ddff, hemiGround: 0xffc48d, hemiIntensity: 1.6, exposure: 1.02 },
    Moon: { sun: 0xffedda, sunIntensity: 2.9, hemiSky: 0xa59eff, hemiGround: 0x797ad9, hemiIntensity: 1.0, exposure: 1.05 },
    Autumn: { sun: 0xffd59a, sunIntensity: 3.3, hemiSky: 0xd7e3ff, hemiGround: 0xffbf94, hemiIntensity: 1.65, exposure: 1.05 },
    Volcano: { sun: 0xffb381, sunIntensity: 3.35, hemiSky: 0xc2c3ff, hemiGround: 0xff9380, hemiIntensity: 1.65, exposure: 1.12 },
    Jungle: { sun: 0xffefc6, sunIntensity: 3.1, hemiSky: 0xc1f4ff, hemiGround: 0xa5dcc6, hemiIntensity: 1.7, exposure: 1.02 },
};

/** The look of a theme: sky colours (for fog, water reflection), light. */
export function themeOf(name) {
    const sky = skyOf(name);
    const light = THEMES[name] ?? THEMES.Meadow;
    const space = name === 'Moon' || name === 'Station';
    return { ...light, sky: new THREE.Color(sky.horizon).getHex(), fog: new THREE.Color(sky.fog).getHex(), stars: space, water: space ? null : true };
}

/** The renderer and the parts of the scene around an island: sky, lights, fog. */
export class Stage {
    constructor(container) {
        this.container = container;
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        container.appendChild(this.renderer.domElement);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
        this.rig = new CameraRig(this.camera);
        this.world = null; // the group of the current island (built per match)
        this.water = null; // set by World (the mesh of the sea, or null)
        this.sky = null;
        this.sun = null;
        this.sunDirection = new THREE.Vector3(0.45, 0.8, -0.4).normalize();

        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        this.renderer.setSize(w, h);
        this.camera.aspect = w / h;
        // the HUD covers the bottom of the screen in a match: the picture is moved up so the bunny and its aim stay in the free part
        if (this.centerShift) this.camera.setViewOffset(w, h, 0, h * this.centerShift, w, h);
        else this.camera.clearViewOffset();
        this.camera.updateProjectionMatrix();
    }

    /** Moves the centre of the picture up by a share of the height (0 = centred). */
    setCenterShift(share) {
        this.centerShift = share;
        this.resize();
    }

    /** Sky, fog and lights for a theme and an island of <width> metres. Returns the group everything of the island goes into. */
    setup(themeName, width, waterLevel) {
        if (this.world) {
            this.scene.remove(this.world);
            // the shadow map of the old sun is a render target of its own
            this.world.traverse(o => { if (o.isLight) o.dispose?.(); });
            disposeTree(this.world);
            this.sky = null;
        }
        const t = themeOf(themeName);
        const style = skyOf(themeName);
        const group = new THREE.Group();
        group.name = 'island';
        this.world = group;
        this.water = null;
        this.scene.add(group);
        this.theme = themeName;
        this.renderer.toneMappingExposure = t.exposure;

        const mid = width / 2;
        const center = new THREE.Vector3(mid, waterLevel, mid);
        const reach = Math.max(140, width * 4.2);
        this.reach = reach;
        this.camera.far = Math.max(900, reach * 3);
        this.camera.updateProjectionMatrix();

        // the sun: high in the south-west, a little warmer in the desert
        const sunDirection = themeName === 'City' ? new THREE.Vector3(-0.2, 0.29, -0.75) : themeName === 'Desert' ? new THREE.Vector3(0.55, 0.62, -0.5) : t.stars ? new THREE.Vector3(-0.6, 0.55, -0.45)
            : themeName === 'Autumn' ? new THREE.Vector3(0.6, 0.45, -0.45) : themeName === 'Volcano' ? new THREE.Vector3(-0.55, 0.42, -0.5) : new THREE.Vector3(0.55, 0.65, -0.45);
        this.sunDirection = sunDirection.normalize();

        this.scene.background = new THREE.Color(style.horizon);
        // A little aerial perspective across the far side of the island, full haze at the horizon.
        this.fogNear = width * .28;
        this.fogFar = reach * (t.stars ? .78 : .88);
        this.fogCeiling = waterLevel + width * .83;
        this.scene.fog = new THREE.Fog(style.fog, this.fogNear, this.fogFar);

        this.sky = new Sky(themeName, center, Math.min(this.camera.far * 0.9, reach * 2.4), this.sunDirection, Math.round(width * 31 + waterLevel * 7));
        group.add(this.sky.group);

        const hemi = new THREE.HemisphereLight(t.hemiSky, t.hemiGround, t.hemiIntensity);
        group.add(hemi);
        const sun = new THREE.DirectionalLight(t.sun, t.sunIntensity);
        sun.position.copy(center).addScaledVector(this.sunDirection, width * 1.4);
        sun.target.position.copy(center);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        const half = width * 0.58;
        Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: width * 3.2 });
        sun.shadow.bias = -0.00028;
        sun.shadow.normalBias = 0.022;
        sun.shadow.radius = 1.5;
        group.add(sun, sun.target);
        this.sun = sun;
        // a soft fill from the other side so shadows are never black
        const fill = new THREE.DirectionalLight(t.stars ? 0x76adff : 0xb9dcff, t.stars ? 1.2 : 0.72);
        fill.position.copy(center).add(new THREE.Vector3(-this.sunDirection.x, 0.26, -this.sunDirection.z).multiplyScalar(width));
        fill.target.position.copy(center);
        group.add(fill, fill.target);
        return group;
    }

    render() {
        // In portrait, fitting the whole map can put the camera several map widths
        // above it. Keep the extra altitude out of the atmospheric haze.
        if (this.scene.fog) {
            const extra = Math.max(0, this.camera.position.y - this.fogCeiling);
            this.scene.fog.near = this.fogNear + extra;
            this.scene.fog.far = this.fogFar + extra;
        }
        this.renderer.render(this.scene, this.camera);
    }
}

/**
 * A third-person orbit camera. Yaw uses the game's convention: the camera looks along (sin yaw, 0, cos yaw), so the yaw of the camera is the yaw of the aim.
 * Pitch lifts the camera above the target; distance is the zoom. Everything moves smoothly towards its goal.
 */
export class CameraRig {
    constructor(camera) {
        this.camera = camera;
        this.yaw = 0;
        this.pitch = 0.42;
        this.distance = 10;
        this.maxDistance = 45;
        this.goal = new THREE.Vector3();
        this.target = new THREE.Vector3();
        this.shakeAmount = 0;
        this.snapNext = true;
        this.followRate = 5; // how fast the camera catches up with its goal (higher = tighter)
        this.autoDistance = 0; // a distance the game wants at least (the aim camera keeps bunny and impact in view); the zoom of the player may go further
        this.shownDistance = null;
        this.autoPitch = 0; // a pitch the game wants at least (the aim camera looks a little more from above); dragging the camera wins
        this.shownPitch = null;
        // The match can frame a long arc from one side without rotating the player's aim.
        this.aimOffset = 0;
        this.shownOffset = 0;
        // the bird's-eye view: { distance, pitch } wins over everything above while set; the wheel scales it (overrideZoom), dragging tilts it (overridePitch)
        this.override = null;
        this.overrideZoom = 1;
        this.overridePitch = null;
    }

    /** Where to look; snap = jump there at once. */
    focus(point, snap = false) {
        this.goal.copy(point);
        if (snap) this.snapNext = true;
    }

    rotate(dx, dy) {
        this.yaw -= dx * 0.0055;
        if (this.override) {
            this.overridePitch = Math.min(1.45, Math.max(0.8, (this.overridePitch ?? this.override.pitch) + dy * 0.004));
            return;
        }
        if (dy !== 0) {
            this.pitch = Math.min(1.35, Math.max(0.05, (this.shownPitch ?? this.pitch) + dy * 0.004));
            this.manualPitch = true;
        }
    }

    /** The zoom of the player: starts from what is shown and from then on wins over the aim camera (until the game resets manualZoom). */
    zoom(delta) {
        if (this.override) {
            this.overrideZoom = Math.min(1.7, Math.max(0.3, (this.overrideZoom ?? 1) * (1 + delta * 0.0012)));
            return;
        }
        // A pinch can produce several deltas per render. Accumulate them on the goal,
        // otherwise the smoothed camera loses most of the movement between frames.
        const from = this.manualZoom ? this.distance : this.shownDistance ?? this.distance;
        this.distance = Math.min(this.maxDistance, Math.max(3.5, from * (1 + delta * 0.0012)));
        this.manualZoom = true;
    }

    shake(amount) {
        if (document.documentElement.classList.contains('reduce-motion')) return;
        this.shakeAmount = Math.min(1.2, this.shakeAmount + amount);
    }

    get forward() {
        return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    }

    get right() {
        return new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    }

    update(dt, heightAt, player) {
        if (this.snapNext) {
            this.target.copy(this.goal);
            this.snapNext = false;
            this.lift = null; // a jump to a new place takes the full lift at once
            this.shownDistance = null; // ... and the distance and pitch it should have
            this.shownPitch = null;
        } else {
            this.target.lerp(this.goal, 1 - Math.exp(-dt * this.followRate));
        }
        const wanted = this.override ? this.override.distance : Math.min(this.maxDistance, this.manualZoom ? this.distance : Math.max(this.distance, this.autoDistance));
        this.shownDistance = this.shownDistance == null ? wanted : this.shownDistance + (wanted - this.shownDistance) * (1 - Math.exp(-dt * 3));
        const distance = this.shownDistance;
        const wantedPitch = this.override ? this.override.pitch : this.manualPitch ? this.pitch : Math.max(this.pitch, this.autoPitch);
        this.shownPitch = this.shownPitch == null ? wantedPitch : this.shownPitch + (wantedPitch - this.shownPitch) * (1 - Math.exp(-dt * 3));
        const pitch = this.shownPitch;
        this.shownOffset += (this.aimOffset - this.shownOffset) * (1 - Math.exp(-dt * 5));
        const viewYaw = this.yaw + this.shownOffset;
        const back = new THREE.Vector3(Math.sin(viewYaw), 0, Math.cos(viewYaw)).multiplyScalar(-distance * Math.cos(pitch));
        const pos = this.target.clone().add(back);
        pos.y += distance * Math.sin(pitch);
        // never below the ground, and never behind a hill: sample the line of sight and lift the camera (smoothly) until it is free
        // (not in the bird's-eye view: it looks at the middle of the island at sea level, hills in front of that point are no reason to climb)
        if (heightAt && !this.override) {
            let lift = Math.max(0, heightAt(pos.x, pos.z) + 0.8 - pos.y);
            for (let i = 1; i <= 14; i++) {
                const t = i / 14;
                const x = this.target.x + (pos.x - this.target.x) * t;
                const z = this.target.z + (pos.z - this.target.z) * t;
                const y = this.target.y + (pos.y - this.target.y) * t;
                const need = heightAt(x, z) + 0.7 - y;
                if (need > 0) lift = Math.max(lift, need / t);
            }
            // The arc is framed several metres ahead. A rampart behind the
            // player can clear that ray while still hiding the character.
            if (player) {
                const steps = Math.min(180, Math.ceil(Math.hypot(pos.x - player.x, pos.z - player.z) / .12));
                for (let i = 1; i < steps; i++) {
                    const t = i / steps;
                    const x = player.x + (pos.x - player.x) * t;
                    const z = player.z + (pos.z - player.z) * t;
                    const y = player.y + .42 + (pos.y - player.y - .42) * t;
                    const need = heightAt(x, z) + .29 - y;
                    // Bound the lift near sheer walls to keep the weapon usable.
                    if (need > 0) lift = Math.max(lift, Math.min(distance, need / t));
                }
            }
            this.lift = this.lift == null ? lift : this.lift + (lift - this.lift) * (lift > this.lift ? 1 - Math.exp(-dt * 12) : 1 - Math.exp(-dt * 2.5));
            pos.y += Math.max(this.lift, heightAt(pos.x, pos.z) + 0.8 - pos.y);
        }
        if (this.shakeAmount > 0.001) {
            const s = this.shakeAmount * 0.35;
            pos.x += (Math.random() - 0.5) * s;
            pos.y += (Math.random() - 0.5) * s;
            pos.z += (Math.random() - 0.5) * s;
            this.shakeAmount *= Math.exp(-dt * 6);
        }
        this.camera.position.copy(pos);
        this.camera.lookAt(this.target);
    }
}
