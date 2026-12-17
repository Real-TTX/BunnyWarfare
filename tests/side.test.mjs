import test from 'node:test';
import assert from 'node:assert/strict';
import { OnlineGame } from '../src/BunnyWarfare.Module/wwwroot/js/game/side/remote.js';
import { SideGame } from '../src/BunnyWarfare.Module/wwwroot/js/game/side/game.js';
import { project, fieldScale, gestureFocus } from '../src/BunnyWarfare.Module/wwwroot/js/game/side/camera.js';
import { makeLand, MAPS } from '../src/BunnyWarfare.Module/wwwroot/js/game/side/land.js';

function duel({ map = 'meadow', count = 2, bots = [], size = 2, seed = 1 } = {}) {
    const teams = Array.from({ length: count }, (_, i) => ({ name: `Team ${i + 1}`, bot: bots.includes(i) }));
    return new SideGame({ land: makeLand(map), teams, seconds: 30, size, seed });
}

function fire(game, kind) {
    game.select(kind);
    game.charge();
    game.update(1);
    const endpoint = game.preview().at(-1);
    game.release();
    game.update(8);
    return endpoint;
}

test('All eight rabbits start on dry, solid ground across all islands', () => {
    for (const { id } of MAPS) {
        const { bunnies, land } = duel({ map: id, count: 4 });
        assert.equal(new Set(bunnies.map(b => b.x)).size, 8);
        for (const b of bunnies) {
            assert.ok(b.y < land.water && land.solid(b.x, b.y));
            assert.ok(!land.solid(b.x, b.y - 1));
        }
    }
});

test('A turn starts with a human, cycles through the team and times out while charging', () => {
    const g = duel({ count: 3, bots: [0] });
    assert.equal(g.active.team, 1);
    const first = g.active;
    g.update(29.5);
    g.charge();
    g.update(1.5);
    assert.equal(g.active.team, 2);
    assert.equal(g.shots.length, 0);
    assert.equal(g.charging, false);
    g.skip();
    g.update(1);
    assert.equal(g.active.team, 0);
    g.skip();
    g.charge();
    g.select('beet');
    assert.equal(g.phase, 'aim');
    assert.equal(g.charging, false);
    assert.equal(g.weapon, 'carrot');
    g.update(10);
    assert.equal(g.active.team, first.team);
    assert.notEqual(g.active.id, first.id);
});

test('Movement, steering and jumps consume stamina and match at different frame rates', () => {
    const run = rate => {
        const g = duel();
        const y = g.active.y;
        g.jump();
        for (let i = 0; i < rate / 2; i++) g.update(1 / rate, { move: 1, tilt: 1 });
        assert.ok(!g.active.grounded && g.active.y < y && g.active.x > 128);
        assert.ok(g.stamina < 0.85 && g.angle > 34);
        g.update(1);
        assert.ok(g.active.grounded);
        return g.active;
    };
    assert.deepEqual(run(30), run(144));
});

test('Releasing movement stops the bunny, angle taps work and have limits', () => {
    const g = duel();
    g.update(0.1, { move: 1 });
    const { x } = g.active;
    g.update(0.5);
    assert.equal(g.active.x, x);
    const angle = g.angle;
    g.adjust(1);
    assert.equal(g.angle, angle + 1);
    g.adjust(300);
    assert.equal(g.angle, 85);
    g.adjust(-300);
    assert.equal(g.angle, -80);
    g.skip();
    g.adjust(3);
    assert.equal(g.angle, -80);
});

test('Cancelling restores the preview, full charge fires only once', () => {
    const g = duel();
    g.aim(g.active.x - 100, g.active.y - 119);
    assert.equal(g.active.facing, -1);
    assert.equal(g.angle, 45);
    const before = g.preview();
    g.charge();
    g.update(0.25);
    g.cancel();
    g.release();
    assert.deepEqual(g.preview(), before);
    g.charge();
    g.update(1.65);
    g.release();
    assert.equal(g.phase, 'flight');
    assert.equal(g.events.filter(e => e.type === 'launch').length, 1);
});

test('The preview agrees with the first carrot impact and never modifies terrain', () => {
    const g = duel();
    const before = g.land.mask.slice();
    const aim = g.preview();
    assert.ok(aim.length > 10);
    assert.deepEqual(before, g.land.mask);
    const end = fire(g, 'carrot');
    const hit = g.events.find(e => e.type === 'blast');
    assert.deepEqual(end, { x: hit.x, y: hit.y });
    assert.ok(!g.land.solid(hit.x, hit.y + hit.r / 2));
    assert.ok(g.land.solid(hit.x, hit.y + hit.r + 1));
    assert.equal(g.turn, 2);
});

test('The beet bounces, the cabbage splits and the drill opens a tunnel', () => {
    for (const kind of ['beet', 'cabbage', 'drill']) {
        const g = duel();
        const end = fire(g, kind);
        const blasts = g.events.filter(e => e.type === 'blast');
        const [hit] = blasts;
        assert.equal(hit.kind, kind);
        if (kind === 'beet') assert.notEqual(hit.x, end.x);
        if (kind === 'cabbage') assert.ok(blasts.some(e => e.kind === 'leaf'));
        if (kind === 'drill') {
            assert.ok(g.land.revision > 1);
            assert.ok(!g.land.solid(end.x, end.y));
            assert.ok(Math.hypot(hit.x - end.x, hit.y - end.y) > hit.r);
        }
        assert.equal(g.turn, 2);
    }
});

test('A drowning rabbit loses its remaining HP, with a single final result', () => {
    const g = duel({ size: 1 });
    g.update(4, { move: -1 });
    g.update(4);
    assert.equal(g.phase, 'over');
    assert.equal(g.winner, 1);
    assert.equal(g.teams[0].hp, 0);
    assert.ok(g.events.some(e => e.type === 'splash'));
    assert.equal(g.events.filter(e => e.type === 'over').length, 1);
});

test('Bot matches finish on every island and team totals agree with individual HP', () => {
    for (const { id } of MAPS) for (const count of [2, 3, 4]) {
        const g = duel({ map: id, count, bots: [0, 1, 2, 3], seed: 31976 });
        g.update(300);
        assert.equal(g.phase, 'over');
        assert.ok(g.teams.filter(t => t.hp).length <= 1);
        for (const [team, { hp }] of g.teams.entries()) {
            assert.equal(hp, g.bunnies.filter(b => b.team === team).reduce((sum, b) => sum + b.hp, 0));
        }
    }
});

function remote(playerId = 41) {
    const local = duel();
    const commands = [];
    const online = { player: { id: playerId }, ready: true, input: (...args) => commands.push(args), sync: () => commands.push('Sync') };
    const state = {
        turn: 1, remaining: 30, phase: 'aim', activeId: 1, weapon: 'carrot', angle: 34, power: .6, wind: local.wind,
        bunnies: local.bunnies, shots: [], fromCut: 0, cutCount: 0, cuts: [],
    };
    const frame = { round: 1, seq: 1, state, events: [] };
    const room = { teams: [{ playerId: 41 }, { playerId: 42 }], frame, round: 1 };
    const game = new OnlineGame(local.land, room, online);
    return { game, frame, commands, local };
}

test('Remote players send changes only on their own turn and never advance the clock', () => {
    for (const id of [41, 42, 43]) {
        const { game, local, commands } = remote(id);
        assert.deepEqual(game.preview(), local.preview());
        const controls = { move: 1, tilt: -.25 };
        game.update(.1, controls);
        game.update(.2, controls);
        game.clear();
        game.charge();
        game.release();
        assert.equal(game.remaining, 30);
        assert.equal(game.shots.length, 0);
        assert.deepEqual(commands.map(c => c[1]), id === 41 ? ['axes', 'clear', 'charge', 'release'] : []);
        game.online.ready = false;
        assert.equal(game.human, false);
    }
});

test('Terrain catches up after gaps without repeating cuts or replaying an old round', () => {
    const { game, frame, commands } = remote();
    const send = (seq, fromCut, cuts, round = 1) => game.receive({
        ...frame, seq, round, state: { ...frame.state, fromCut, cuts, cutCount: fromCut + cuts.length },
    });
    const a = { x: 220, y: 540, r: 80 }, b = { x: 470, y: 560, r: 60 };
    send(2, 0, [a]);
    send(4, 2, []);
    assert.deepEqual(commands, ['Sync']);
    send(5, 0, [a, b]);
    send(3, 0, [a]);
    send(6, 2, [a], 2);
    assert.equal(game.seq, 5);
    assert.equal(game.land.revision, 2);
    assert.equal(game.land.solid(b.x, b.y), false);
});

test('The wide view fits all spawns, name tags and the waterline between the mobile controls', () => {
    const areas = [
        { left: 7, top: 146, width: 306, height: 257 },
        { left: 47, top: 61, width: 750, height: 237 },
        { left: 7, top: 64, width: 554, height: 184 },
    ];
    for (const { id } of MAPS) {
        const { bunnies, land } = duel({ map: id, count: 4 });
        for (const area of areas) {
            const { x, y, scale } = project(area, 1, bunnies[0]);
            for (const bunny of bunnies) {
                assert.ok(x + bunny.x * scale >= area.left);
                assert.ok(x + bunny.x * scale <= area.left + area.width);
                assert.ok(y + (bunny.y - 111) * scale >= area.top);
            }
            assert.ok(y + land.water * scale <= area.top + area.height);
        }
    }
});

test('Pinching and panning keep a touched point fixed, including asymmetric safe areas', () => {
    const area = { left: 41, top: 67, width: 717, height: 255 };
    const anchor = { x: 682, y: 361 };
    for (const [zoom, point] of [[1.8, { x: 324, y: 183 }], [2.4, { x: 413, y: 215 }]]) {
        const focus = gestureFocus(area, fieldScale(area) * zoom, anchor, point);
        const { x, y, scale } = project(area, zoom, focus);
        assert.ok(Math.abs((point.x - x) / scale - anchor.x) < 1e-8);
        assert.ok(Math.abs((point.y - y) / scale - anchor.y) < 1e-8);
    }
});
