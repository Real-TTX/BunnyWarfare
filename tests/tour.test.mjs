import test from 'node:test';
import assert from 'node:assert/strict';
import { itinerary, tourProgress, finishStage, totalStars } from '../src/BunnyWarfare.Module/wwwroot/js/game/tour.js';

const worlds = ['Meadow', 'Desert', 'Autumn', 'Snow', 'Moon', 'Jungle', 'Volcano', 'City', 'Canyon', 'Foundry', 'Castle', 'Fleet', 'Station']
    .map((theme, i) => ({ id: i + 10, name: 'Karte ' + i, theme }));
const route = itinerary(worlds, 6);
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, writable: true,
    value: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) },
});

test('Thirteen private stages, each with a matching biome and a legal lobby', () => {
    assert.equal(route.length, 13);
    assert.equal(totalStars, 39);
    for (const [i, entry] of route.entries()) {
        const { rules } = entry.tour;
        assert.equal(entry.worldId, worlds[i].id);
        assert.equal(rules.worldId, entry.worldId);
        assert.equal(rules.isPublic, false);
        assert.equal(rules.maxTeams, entry.bots + 1);
        assert.ok(rules.bunniesPerTeam >= 1 && rules.bunniesPerTeam <= 6);
        assert.ok(rules.turnSeconds >= 15 && rules.turnSeconds <= 120);
        assert.ok(rules.bunnyHealth >= 25 && rules.bunnyHealth <= 300);
        assert.ok(rules.crateRate >= 0 && rules.crateRate <= 3);
    }
});

test('Existing seven-stage records carry their stars into the first new arena', () => {
    store.set('veteran', JSON.stringify([1, 2, 3, 3, 2, 1, 3]));
    const progress = tourProgress('veteran');
    assert.deepEqual(progress.stars, [1, 2, 3, 3, 2, 1, 3, 0, 0, 0, 0, 0, 0]);
    assert.equal(progress.current, 7);
    assert.equal(route[progress.current].tour.world.theme, 'City');
    assert.equal(finishStage('veteran', route[7].tour, true, 1).next, true);
    assert.equal(tourProgress('veteran').current, 8);
});

test('Completed ten-stage tours keep their best scores and continue at the castle', () => {
    const earned = [3, 1, 3, 2, 1, 3, 2, 1, 1, 3];
    store.set('returning', JSON.stringify(earned));
    const progress = tourProgress('returning');
    assert.deepEqual(progress.stars, [...earned, 0, 0, 0]);
    assert.equal(progress.current, 10);
    assert.equal(progress.complete, false);
    assert.equal(route[progress.current].tour.world.theme, 'Castle');
    finishStage('returning', route[10].tour, true, 1);
    assert.deepEqual(JSON.parse(store.get('returning')), [...earned, 3, 0, 0]);
    assert.equal(tourProgress('returning').current, 11);
});

test('New stages prefer seeded maps and use the actual description on fallback servers', () => {
    const additions = ['Burg Zottelstein', 'Korsarenduell', 'Raumstation Nova']
        .map((name, i) => ({ ...worlds[i + 10], name, id: 100 + i }));
    const seeded = itinerary([...worlds, ...additions], 6).slice(10);
    assert.deepEqual(seeded.map(entry => entry.worldId), additions.map(w => w.id));
    assert.ok(seeded.every(entry => entry.tour.hint?.length > 0));
    const fallback = { ...worlds[0], description: 'Eine eigene Wiese' };
    const older = itinerary([fallback], 2).slice(10);
    assert.ok(older.every(entry => entry.tour.hint === fallback.description && entry.tour.name === 'Duell'));
});

test('Servers with fewer teams, renamed worlds or missing biomes support the full tour', () => {
    assert.deepEqual(itinerary([], 2), []);
    const limited = itinerary(worlds.slice(0, 1), 2);
    assert.equal(limited.length, route.length);
    assert.ok(limited.every(stage => stage.bots === 1 && stage.worldId === worlds[0].id));
    const named = { id: 42, name: 'Möhrchen-Atoll', theme: 'Meadow' };
    assert.equal(itinerary([...worlds, named], 6)[0].worldId, named.id);
});

test('Only victories unlock stages and personal bests survive replays', () => {
    const key = 'player1';
    const { tour } = route[0];
    const play = (won, turn) => finishStage(key, tour, won, turn);
    assert.equal(play(false, 1).stars, 0);
    assert.equal(tourProgress(key).current, 0);
    assert.equal(play(true, tour.limit * 2 + 1).stars, 1);
    assert.equal(tourProgress(key).current, 1);
    assert.equal(play(true, tour.limit * 2).stars, 2);
    assert.equal(play(true, tour.limit).stars, 3);
    assert.equal(play(false, 5).next, false);
    assert.equal(tourProgress(key).total, 3);
    assert.equal(tourProgress('player2').total, 0);
});

test('Completing the last stage ends the tour, without a non-existent next match', () => {
    for (const { tour } of route) {
        const outcome = finishStage('complete', tour, true, 1);
        assert.equal(outcome.next, tour.index < route.length - 1);
    }
    assert.equal(tourProgress('complete').total, totalStars);
    assert.equal(tourProgress('complete').complete, true);
});

test('Corrupt or disabled browser storage does not block play', () => {
    store.set('broken', 'broken');
    assert.equal(tourProgress('broken').total, 0);
    const storage = globalThis.localStorage;
    try {
        delete globalThis.localStorage;
        assert.equal(finishStage('temporary', route[0].tour, true, 3).temporary, true);
        assert.equal(tourProgress('temporary').current, 1);
    } finally {
        globalThis.localStorage = storage;
    }
});
