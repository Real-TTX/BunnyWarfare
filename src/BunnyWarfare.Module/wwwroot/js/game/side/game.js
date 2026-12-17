// Local, deterministic rules for the side-view island. Positions use canvas pixels and
// a rabbit's position is the point where its feet touch the ground.
const STEP = 1 / 120;
const DEG = Math.PI / 180;
const WALK = 109;
const CHARGE_TIME = 1.65;
const NAMES = ['Klopfer', 'Flocke', 'Möhrchen', 'Bommel', 'Schnuffel', 'Zottel', 'Lotte', 'Hops'];
const SPAWNS = [128, 1312, 520, 920, 305, 1135, 675, 765];
const ATTACKS = {
    carrot:  { radius: 83, damage: 55, kick: 307 },
    beet:    { radius: 98, damage: 66, kick: 355 },
    cabbage: { radius: 57, damage: 33, kick: 201 },
    leaf:    { radius: 39, damage: 19, kick: 110 },
    drill:   { radius: 77, damage: 49, kick: 245 },
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const pitch = angle => clamp(angle, -80, 85);
const ready = bunny => bunny.hp > 0;
const position = b => ({ id: b.id, team: b.team, x: b.x, y: b.y - 19 });

// The same ballistic preview runs against local terrain or the server's crater history.
export class Trajectory {
    get inOrbit() { return this.land.id === 'station'; }
    get gravity() { return this.inOrbit ? 270 : 540; }

    projectile(angle, power, direction, kind) {
        const vx = Math.cos(angle * DEG) * direction;
        const vy = -Math.sin(angle * DEG);
        const speed = 140 + 815 * power;
        return {
            kind, age: 0, bounces: 0,
            x: this.active.x + 13 * vx, y: this.active.y - 19 + 13 * vy,
            vx: speed * vx, vy: speed * vy,
        };
    }

    // Both the preview and the bots use exactly the same collision checks as a live shot.
    trace(shot) {
        shot.age += STEP;
        shot.vx += STEP * this.wind * 11;
        shot.vy += STEP * this.gravity;
        const steps = Math.max(1, Math.ceil(Math.hypot(shot.vx, shot.vy) * STEP / 2));
        for (let i = 0; i < steps; i++) {
            shot.x += shot.vx * STEP / steps;
            shot.y += shot.vy * STEP / steps;
            const { x, y } = shot;
            if (x < 0 || x >= this.land.width || shot.age > 6) return 'miss';
            if (y >= this.land.water) return 'water';
            if (this.land.solid(x, y)) return 'land';
            for (const b of this.bunnies) {
                if (!ready(b) || (b === this.active && shot.age < 0.12 && shot.kind !== 'leaf')) continue;
                if ((b.x - x) ** 2 + (b.y - 19 - y) ** 2 <= 18 ** 2) return 'bunny';
            }
        }
        return null;
    }

    preview() {
        if (this.phase !== 'aim') return [];
        const shot = this.projectile(this.angle, this.power, this.active.facing, this.weapon);
        const points = [];
        let last = { x: shot.x, y: shot.y };
        for (;;) {
            const hit = this.trace(shot);
            if (hit || (shot.x - last.x) ** 2 + (shot.y - last.y) ** 2 >= 14 ** 2) {
                last = { x: shot.x, y: shot.y };
                points.push(last);
            }
            if (hit) return points;
        }
    }
}

export class SideGame extends Trajectory {
    constructor({ land, teams, size = 2, seconds = 45, seed = Date.now() }) {
        super();
        this.land = land;
        this.teams = teams.map(t => ({ ...t, hp: size * 100 }));
        this.seconds = seconds;
        this.seed = seed >>> 0;
        this.events = [];
        this.shots = [];
        this.bunnies = [];
        for (let i = 0; i < teams.length * size; ++i) {
            const x = SPAWNS[i];
            this.bunnies.push({
                id: i + 1, name: NAMES[i], team: i % teams.length,
                x, y: land.surface(x), vx: 0, vy: 0, facing: x < land.width / 2 ? 1 : -1,
                hp: 100, grounded: true,
            });
        }
        this.turn = 0;
        this.winner = null;
        this.accumulator = 0;
        this.last = teams.map(() => 0);
        const human = teams.findIndex(t => !t.bot);
        this.beginTurn(human < 0 ? 0 : human);
    }

    random() {
        this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
        return this.seed / 4294967296;
    }

    beginTurn(team) {
        const own = this.bunnies.filter(b => b.team === team && ready(b));
        const b = own.find(b => b.id > this.last[team]) ?? own[0];
        this.last[team] = b.id;
        this.active = b;
        this.turn++;
        this.phase = 'aim';
        this.remaining = this.seconds;
        this.stamina = 1;
        this.wind = this.inOrbit ? 0 : Math.round(this.random() * 100 - 50) / 10;
        this.angle = this.inOrbit ? 40 : 34;
        this.power = this.savedPower = this.inOrbit ? .36 : .6;
        this.weapon = 'carrot';
        this.charging = false;
        this.plan = null;
        this.events.push({ type: 'turn', ...position(b) });
    }

    endTurn() {
        const alive = this.teams.filter(t => t.hp > 0);
        if (alive.length <= 1) {
            this.phase = 'over';
            this.winner = alive.length ? this.teams.indexOf(alive[0]) : null;
            this.events.push({ type: 'over', winner: this.winner });
            return;
        }
        let next = this.active.team;
        do next = (next + 1) % this.teams.length;
        while (this.teams[next].hp <= 0);
        this.beginTurn(next);
    }

    get human() {
        return this.phase === 'aim' && !this.teams[this.active.team].bot;
    }

    aim(x, y) {
        if (!this.human || !Number.isFinite(x + y)) return;
        const b = this.active;
        const dx = x - b.x;
        if (dx) b.facing = Math.sign(dx);
        this.angle = pitch(Math.atan2(b.y - 19 - y, Math.abs(dx)) / DEG);
    }

    adjust(degrees) {
        if (this.human && Number.isFinite(degrees)) this.angle = pitch(this.angle + degrees);
    }

    jump() {
        const b = this.active;
        if (!this.human || this.charging || !b.grounded || this.stamina < 0.15) return;
        b.vy = -425;
        b.grounded = false;
        this.stamina -= 0.15;
        this.events.push({ type: 'jump', ...position(b) });
    }

    select(kind) {
        if (this.human && !this.charging && Object.hasOwn(ATTACKS, kind) && kind !== 'leaf') this.weapon = kind;
    }

    charge() {
        if (!this.human || this.charging) return;
        this.savedPower = this.power;
        this.power = 0;
        this.charging = true;
    }

    release() {
        if (this.human && this.charging) this.launch();
    }

    cancel() {
        if (!this.human || !this.charging) return;
        this.charging = false;
        this.power = this.savedPower;
    }

    skip() {
        if (this.human) this.settle();
    }

    settle() {
        this.charging = false;
        this.phase = 'settle';
        this.pause = 0.68;
    }

    update(dt, { move = 0, tilt = 0 } = {}) {
        if (!Number.isFinite(dt) || dt < 0) return;
        this.accumulator += dt;
        while (this.accumulator + 1e-10 >= STEP && this.phase !== 'over') {
            this.accumulator -= STEP;
            this.step(clamp(move, -1, 1), clamp(tilt, -1, 1));
        }
    }

    step(move, tilt) {
        const b = this.active;
        // Keep the walk speed until the next tick so the renderer can animate the stride.
        if (b.grounded) b.vx = 0;
        if (this.phase === 'aim') {
            this.remaining = Math.max(0, this.remaining - STEP);
            if (this.remaining < 1e-8) {
                this.settle();
            } else if (this.human) {
                this.angle = pitch(this.angle + tilt * 53 * STEP);
                if (this.charging) {
                    this.power = Math.min(1, this.power + STEP / CHARGE_TIME);
                    if (this.power > 1 - 1e-8) this.launch();
                } else if (this.stamina > 0 && move) {
                    b.facing = Math.sign(move);
                    b.vx = move * WALK;
                    this.stamina = Math.max(0, this.stamina - Math.abs(move) * STEP / 2.4);
                } else if (!b.grounded) {
                    b.vx *= 0.98;
                }
            } else {
                this.botStep();
            }
        }

        for (const bunny of this.bunnies) if (ready(bunny)) this.moveBunny(bunny);
        if (this.phase === 'aim' && !ready(b)) this.settle();
        if (this.phase === 'flight') {
            // Fragments are added to the same array and begin flying next tick.
            for (let i = this.shots.length - 1; i >= 0; i--) {
                if (this.moveShot(this.shots[i])) this.shots.splice(i, 1);
            }
            if (!this.shots.length) this.settle();
        }
        if (this.phase === 'settle') {
            this.pause -= STEP;
            if (this.pause <= 0 && this.bunnies.every(bunny => !ready(bunny) || bunny.grounded)) this.endTurn();
        }
    }

    damage(b, value) {
        const amount = Math.min(value, b.hp);
        if (!amount) return;
        b.hp -= amount;
        this.teams[b.team].hp -= amount;
        this.events.push({ type: 'damage', ...position(b), amount });
    }

    moveBunny(b) {
        const land = this.land;
        const dx = b.vx * STEP;
        const steps = Math.ceil(Math.abs(dx));
        for (let i = 0; i < steps; i++) {
            const x = b.x + dx / steps;
            // Follow gentle slopes. Higher ledges require a jump.
            let y = b.y;
            if (b.grounded) {
                while (y > b.y - 4 && land.solid(x, y - 1)) y--;
                while (y < b.y + 4 && !land.solid(x, y)) y++;
            }
            if (land.solid(x, y - 1) || land.solid(x, y - 15) || land.solid(x, y - 30)) {
                b.vx = 0;
                break;
            }
            b.x = x;
            b.y = y;
        }
        if (b.x < 0 || b.x >= land.width || b.y >= land.water) {
            this.events.push({ type: 'splash', ...position(b), y: land.water });
            this.damage(b, b.hp);
            return;
        }
        if (b.grounded && land.solid(b.x, b.y)) return;
        b.grounded = false;
        b.vy += STEP * (this.inOrbit ? 450 : 900);
        const dy = b.vy * STEP;
        const count = Math.ceil(Math.abs(dy));
        for (let i = 0; i < count; i++) {
            const y = b.y + dy / count;
            if (dy < 0 && land.solid(b.x, y - 30)) {
                b.vy = 0;
                break;
            }
            if (dy >= 0 && land.solid(b.x, y)) {
                b.y = Math.floor(y);
                b.grounded = true;
                if (b.vy > 575) this.damage(b, Math.ceil((b.vy - 575) / 6));
                b.vx = b.vy = 0;
                break;
            }
            b.y = y;
        }
    }

    launch() {
        this.phase = 'flight';
        this.charging = false;
        const shot = this.projectile(this.angle, this.power, this.active.facing, this.weapon);
        this.shots.push(shot);
        this.events.push({ type: 'launch', kind: shot.kind, x: shot.x, y: shot.y });
    }

    moveShot(s) {
        if (s.tunnel != null) {
            s.x += s.vx * STEP;
            s.y += s.vy * STEP;
            s.tunnel += STEP;
            if (s.tunnel >= 0.44 || s.y >= this.land.water) {
                this.blast(s);
                return true;
            }
            if (s.tunnel >= s.nextCut) {
                this.land.carve(s.x, s.y, 15);
                s.nextCut += 0.045;
            }
            return false;
        }
        const x = s.x, y = s.y;
        const hit = this.trace(s);
        if (hit === 'miss') return true;
        if (hit === 'water') {
            this.events.push({ type: 'splash', x: s.x, y: this.land.water });
            return true;
        }
        if (s.kind === 'beet' && hit !== 'bunny' && s.age < 2.8) {
            if (hit === 'land') {
                s.x = x;
                s.y = y;
                if (++s.bounces > 6) {
                    s.vx = s.vy = 0;
                } else if (this.land.solid(x + Math.sign(s.vx) * 5, y)) {
                    s.vx *= -0.5;
                    s.vy *= 0.7;
                } else {
                    s.vx *= 0.61;
                    s.vy *= -0.56;
                }
            }
            return false;
        }
        if (s.kind === 'drill' && hit === 'land') {
            const scale = 200 / Math.hypot(s.vx, s.vy);
            s.vx *= scale;
            s.vy *= scale;
            s.tunnel = s.nextCut = 0;
            return false;
        }
        if (!hit && s.kind !== 'beet') return false;
        this.blast(s);
        if (s.kind === 'cabbage') {
            for (let j = -2; j <= 2; j++) {
                this.shots.push({ kind: 'leaf', x: s.x, y: s.y, age: 0,
                    vx: j * 88, vy: -192 - this.random() * 77 });
            }
        }
        return true;
    }

    blast({ x, y, kind }) {
        const { radius: r, damage, kick } = ATTACKS[kind];
        this.land.carve(x, y, r);
        this.events.push({ type: 'blast', x, y, r, kind });
        for (const b of this.bunnies) {
            if (!ready(b)) continue;
            const dx = b.x - x;
            const distance = Math.hypot(dx, b.y - 19 - y);
            const weight = clamp(1 - (distance - 19) / r, 0, 1);
            if (!weight) continue;
            this.damage(b, Math.ceil(weight * damage));
            const force = kick * Math.sqrt(weight);
            // A clean hit should usually leave a rabbit on its starting island. A
            // rabbit that moved near the shore can still be swept into the sea.
            b.vx += (Math.sign(dx) || this.active.facing) * force * 0.35;
            b.vy = -force * 0.76;
            b.grounded = false;
        }
    }

    botStep() {
        const b = this.active;
        const elapsed = this.seconds - this.remaining;
        if (elapsed < 0.65 || !b.grounded) return;
        if (!this.plan) this.plan = this.botPlan();
        b.facing = this.plan.facing;
        this.weapon = this.plan.weapon;
        this.angle += (this.plan.angle - this.angle) * 0.07;
        if (elapsed < 1.5) return;
        this.charging = true;
        this.power = Math.min(this.plan.power, (elapsed - 1.5) / CHARGE_TIME);
        if (this.power >= this.plan.power) this.launch();
    }

    botPlan() {
        const b = this.active;
        let best = Infinity, plan;
        const targets = this.bunnies.filter(t => ready(t) && t.team !== b.team);
        for (const t of targets) {
            const priority = this.random() * 38;
            // Try low and high arcs, rejecting shots that would hit the nearby ground.
            for (let time = 0.3; time <= 3.8; time += 0.18) {
                const vx = (t.x - b.x) / time - this.wind * 11 * time / 2;
                const vy = (t.y - b.y) / time - this.gravity * time / 2;
                const angle = pitch(Math.atan2(-vy, Math.abs(vx)) / DEG);
                const power = clamp((Math.hypot(vx, vy) - 140) / 815, 0.03, 1);
                const facing = Math.sign(vx) || 1;
                const shot = this.projectile(angle, power, facing, 'carrot');
                let hit;
                do hit = this.trace(shot);
                while (!hit);
                const range = Math.hypot(shot.x - t.x, shot.y - t.y + 19);
                const self = Math.hypot(shot.x - b.x, shot.y - b.y + 19);
                const score = range + priority + Math.max(0, 112 - self) * 4 +
                    (hit === 'miss' || hit === 'water' ? 350 : 0) + this.random() * 15;
                if (score >= best) continue;
                best = score;
                plan = { facing, angle, power, dig: hit === 'land' && range > 75 };
            }
        }
        const roll = this.random();
        plan.weapon = plan.dig ? 'drill' : roll < 0.19 ? 'cabbage' : roll < 0.35 ? 'beet' : 'carrot';
        plan.angle = pitch(plan.angle + (this.random() - 0.5) * 4);
        plan.power = clamp(plan.power + (this.random() - 0.5) * 0.045, 0.03, 1);
        return plan;
    }
}
