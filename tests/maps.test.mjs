import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeLand, MAPS } from '../src/BunnyWarfare.Module/wwwroot/js/game/side/land.js';
import { SideGame } from '../src/BunnyWarfare.Module/wwwroot/js/game/side/game.js';

// The server uses these same fixtures in SideMapTests.cs.
const masks = {
    castle: ['ba5c85fb9507a61406fcb38f13106f13356a7767eb05af2ede3dd204d961e6da',
        '3b24704c132e81c30371c0e8c00f85f3cef70e9777c15deb9e730e3b7e13f2e9'],
    station: ['34e3871c464271a8a4905c6be9090e59000fc1eeb09ec7e92221665c4cea8df5',
        'ffca244b9ae5188cbbb9df72d7f15f8cb389ec01e9d6e6f2ba1e57deaf62959d'],
    fleet: ['a16556e940ae7e370f3d63296e4bd3fee475ac45836a83b49030ed2da22fc646',
        'eed7fd6bc57e53cdd29ff25100eeecc510b3d3d621de4a755fed98d2c35639f8'],
    city: ['a3890943f7f106eb74ac23118f15fa4c6f9670e9ed51ef8afc95c34331104f44',
        '8ff5a9f6e9b11641189ac454fd63c1895d44055d1aeb8ce4dcb5c272c235b90f'],
    mine: ['1b2d1d4d424ec80573dd690c053b6f26fa5091463d59e2082bfaa003b00b5a27',
        '48630cba4d7d37086d8c95aea5ddfecc43bbd8a594d6b608bfdc2e4393b83fae'],
    factory: ['378543bc2fb68fd5b2df6e3da0ea80c2d3e64c1fd2af127ca48ad1d6a5b13ba5',
        'a52abf51be9916401512fe81c6e325a6dd200315f7e3d9284b8a69c50f6ec14e'],
};
const routes = {
    castle: [[165, 219], [220, 269], [352, 418], [425, 481], [546, 609], [614, 667]],
    station: [[205, 275], [346, 450], [568, 657]],
    fleet: [[198, 224], [401, 469], [572, 656], [610, 657]],
    city: [[201, 260], [378, 455], [570, 640]],
    mine: [[238, 275], [395, 484], [548, 603]],
    factory: [[193, 247], [368, 431], [576, 642]],
};
const digest = land => createHash('sha256').update(land.mask).digest('hex');
const results = { city: [25, 2], mine: [25, 0], factory: [16, 0], castle: [22, 1], station: [12, 1], fleet: [18, 1] };

for (const [id, [before, after]] of Object.entries(masks)) {
    test(id + ' has an independent, destructible mask identical to the server', () => {
        assert.equal(MAPS.filter(m => m.id === id).length, 1);
        const land = makeLand(id);
        assert.equal(digest(land), before);
        for (const cut of [[133.25, 403, 83], [304, 439.75, 58], [720, 423.5, 65], [521, 515.125, 43], [686.25, 635.75, 90]]) {
            land.carve(...cut);
        }
        assert.equal(digest(land), after);
        assert.equal(digest(makeLand(id)), before);
        for (let x = 0; x < land.width; x++) {
            let y = 0;
            while (y < land.water && !land.solid(x, y)) y++;
            assert.equal(land.surface(x), y);
        }
    });

    test(id + ' lets rabbits jump between spawn platforms in both directions', () => {
        const land = makeLand(id);
        for (const [left, right] of routes[id]) {
            for (const dir of [-1, 1]) {
                const game = new SideGame({ land, teams: [{}, {}], size: 1 });
                const b = game.active;
                b.x = dir === 1 ? left : right;
                b.y = land.surface(b.x);
                game.jump();
                game.update(.91, { move: dir });
                game.update(id === 'station' ? 1.5 : .62);
                assert.ok(dir === 1 ? b.x > right : b.x < left);
                assert.equal(b.y, land.surface(b.x));
                assert.equal(b.hp, 100);
                assert.ok(b.grounded);
            }
        }
    });

    test(id + ' gives all eight rabbits level ground and finishes a server-equivalent bot match', () => {
        const land = makeLand(id);
        const game = new SideGame({ land, teams: Array.from({ length: 4 }, () => ({ bot: true })), size: 2, seed: 31976 });
        for (const { x, y } of game.bunnies) {
            assert.ok(y < land.water);
            for (let step = -30; step <= 30; step++) {
                assert.equal(land.surface(x + step), y);
                assert.equal(land.surface(land.width - 1 - x - step), y);
            }
        }
        game.update(360);
        assert.equal(game.phase, 'over');
        assert.deepEqual([game.turn, game.winner], results[id]);
    });
}

test('Nova has no wind, a longer jump and a guide that predicts the shot in low gravity', () => {
    const game = new SideGame({ land: makeLand('station'), teams: [{}, {}], seed: 1 });
    assert.equal(game.wind, 0);
    const bunny = game.active, start = bunny.y;
    game.jump();
    game.update(.95);
    assert.ok(start - bunny.y > 190);
    game.update(1.05);
    assert.ok(bunny.grounded);
    game.charge();
    game.update(.6);
    const target = game.preview().at(-1);
    game.release();
    game.update(8);
    const blast = game.events.find(e => e.type === 'blast');
    assert.equal(blast.x, target.x);
    assert.equal(blast.y, target.y);
    assert.ok(Math.abs(blast.x - 681.1537283) < .00001);
    assert.equal(game.wind, 0);
    assert.equal(game.turn, 2);
});

test('Blowing up a crossing leaves an open drop into the moat or sea', () => {
    for (const id of ['castle', 'fleet']) {
        const land = makeLand(id);
        const deck = land.surface(720);
        assert.ok(deck < land.water);
        land.carve(720, deck, 83);
        assert.equal(land.surface(720), land.water);
        assert.ok(land.solid(520, land.surface(520)));
    }
});
