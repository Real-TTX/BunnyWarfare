// The server owns the simulation. Only the aiming guide and the movement between
// two consecutive positions are computed here, never a hit, a turn or a score.
import { Trajectory } from './game.js';

function interpolate(previous, next) {
    if (!previous || Math.hypot(previous.x - next.x, previous.y - next.y) > 85) return { ...next };
    return Object.assign(previous, next, { x: previous.x, y: previous.y, target: next });
}

export class OnlineGame extends Trajectory {
    constructor(land, room, online) {
        super();
        this.land = land;
        this.online = online;
        this.initialRoom = room;
        this.round = room.round;
        this.teams = room.teams.map(t => ({ ...t }));
        this.mine = this.teams.findIndex(t => !t.substitute && t.playerId === online.player.id);
        this.events = [];
        this.shots = [];
        this.bunnies = [];
        this.seq = -1;
        this.move = this.tilt = this.aimWait = 0;
        this.receive(room.frame);
    }

    receive({ round, seq, state, events }) {
        if (round !== this.round || seq <= this.seq) return;
        const { bunnies, shots, cuts, cutCount, fromCut, activeId, ...values } = state;
        // A full Sync may overlap recent frames. Replay only missing edits.
        if (fromCut > this.land.revision || fromCut + cuts.length !== cutCount) {
            this.online.sync();
            return;
        }
        for (const { x, y, r } of cuts.slice(this.land.revision - fromCut)) this.land.carve(x, y, r);
        this.seq = seq;
        if (values.turn !== this.turn || values.phase !== 'aim') {
            this.move = this.tilt = 0;
            this.target = null;
        }
        Object.assign(this, values);
        this.bunnies = bunnies.map((b, i) => interpolate(this.bunnies[i], b));
        this.active = this.bunnies.find(b => b.id === activeId);
        for (const t of this.teams) t.hp = 0;
        for (const b of this.bunnies) this.teams[b.team].hp += b.hp;
        this.shots = shots.map((s, i) => interpolate(this.shots.length === shots.length &&
            this.shots[i]?.kind === s.kind ? this.shots[i] : null, s));
        this.blendTime = .05;
        this.events.push(...events);
        if (this.events.length > 100) this.events.splice(0, this.events.length - 100);
    }

    get human() {
        const { pending, ready, rejoining } = this.online;
        const room = this.online.room ?? this.initialRoom;
        return this.phase === 'aim' && this.active.team === this.mine && ready && !rejoining && !pending &&
            room.round === this.round && !room.paused &&
            !this.teams[this.mine]?.surrendered && !this.teams[this.mine]?.substitute;
    }

    send(action, a = 0, b = 0, weapon = '') {
        if (this.human) this.online.input(this.turn, action, a, b, weapon);
    }

    aim(x, y) {
        if (!this.human) return;
        this.target = { x, y };
        if (this.aimWait <= 0) this.flushAim();
    }

    flushAim() {
        if (!this.target) return;
        this.send('aim', this.target.x, this.target.y);
        this.aimWait = .055;
        this.target = null;
    }

    adjust(degrees) { this.send('adjust', degrees); }
    jump() { this.send('jump'); }
    select(kind) { this.send('select', 0, 0, kind); }
    charge() { this.flushAim(); this.send('charge'); }
    release() { this.flushAim(); this.send('release'); }
    cancel() { this.send('cancel'); }
    skip() { this.send('skip'); }

    clear() {
        this.target = null;
        this.move = this.tilt = 0;
        this.send('clear');
    }

    update(dt, { move, tilt }) {
        if (this.blendTime > 0) {
            const amount = Math.min(1, dt / this.blendTime);
            for (const obj of [...this.bunnies, ...this.shots]) {
                if (!obj.target) continue;
                obj.x += (obj.target.x - obj.x) * amount;
                obj.y += (obj.target.y - obj.y) * amount;
            }
            this.blendTime -= dt;
        }
        if (!this.human) return;
        this.aimWait -= dt;
        if (this.aimWait <= 0) this.flushAim();
        if (move !== this.move || tilt !== this.tilt) {
            this.send('axes', move, tilt);
            this.move = move;
            this.tilt = tilt;
        }
    }
}
