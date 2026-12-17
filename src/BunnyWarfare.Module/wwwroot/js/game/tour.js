// The tour uses private matches with fixed rules. Only the star record is device-local.
// The server (or the offline game) still determines the winner, turn and all profile rewards.
// Progress is indexed by stage. Always append to keep earned stars on the same maps.
const stages = [
    { theme: 'Meadow', mapName: 'Möhrchen-Atoll', name: 'Der erste Sprung', bots: 1, level: 'Easy', size: 1, hp: 40, time: 90, crates: 0, par: 5,
        hint: 'Ein Hase gegen einen. Auf dem kleinen Atoll reicht schon ein guter Treffer. Nimm dir Zeit für die Flugbahn.' },
    { theme: 'Desert', mapName: 'Dünenduell', name: 'Staub auf den Pfoten', bots: 1, level: 'Easy', size: 2, hp: 55, time: 60, crates: 1, par: 9,
        hint: 'Zwei Hasen, kaum Deckung. Nutze die Sekunden nach deinem Zug, um hinter einer Düne zu verschwinden.' },
    { theme: 'Autumn', mapName: 'Kürbishof', name: 'Erntezeit', bots: 2, level: 'Easy', size: 2, hp: 60, time: 60, crates: 3, par: 15,
        hint: 'Zwei andere Teams sind hinter der Ernte her. Sammle die Kisten ein, bevor dir jemand zuvorkommt.' },
    { theme: 'Snow', mapName: 'Frostbau', name: 'Eiskalter Gegenwind', bots: 1, level: 'Normal', size: 2, hp: 75, time: 45, crates: 2, par: 11,
        hint: 'Über den Gipfeln dreht der Wind. Achte auf den Pfeil und die Flugbahn oder probier die windfeste Rübe.' },
    { theme: 'Moon', mapName: 'Mondkrater', name: 'Schwerelos', bots: 2, level: 'Normal', size: 1, hp: 80, time: 45, crates: 0, par: 8,
        hint: 'Hier fliegt die Möhre besonders weit. Halte die Kraft niedrig, sonst landet sie in der nächsten Umlaufbahn.' },
    { theme: 'Jungle', mapName: 'Tempeldschungel', name: 'Im Schatten des Tempels', bots: 2, level: 'Normal', size: 3, hp: 80, time: 40, crates: 3, par: 24,
        hint: 'Zwischen den Bäumen verliert man leicht den Überblick. Such dir aus der Vogelperspektive einen guten Platz.' },
    { theme: 'Volcano', mapName: 'Lavaduell', name: 'Am Kraterrand', bots: 1, level: 'Hard', size: 2, hp: 100, time: 35, crates: 1, par: 12,
        hint: 'Dein Rivale ist treffsicher. Bleib weg vom Rand und nutze die Lava zu deinem Vorteil.' },
    { theme: 'City', mapName: 'Neonviertel', name: 'Über den Dächern', bots: 2, level: 'Normal', size: 2, hp: 85, time: 45, crates: 2, par: 17,
        hint: 'Schau in der Vogelperspektive nach den Stegen. Ein Treffer neben dem Gegner kann ihn vom Dach auf die Straße schleudern.' },
    { theme: 'Canyon', mapName: 'Rotsteinschlucht', name: 'Duell am Abgrund', bots: 1, level: 'Hard', size: 3, hp: 100, time: 40, crates: 2, par: 17,
        hint: 'Nutze die Terrassen als Deckung. Beachte den Wind, wenn du über die Schlucht schießt.' },
    { theme: 'Foundry', mapName: 'Stahlwerk', name: 'Am Hochofen', bots: 2, level: 'Hard', size: 2, hp: 100, time: 35, crates: 2, par: 21,
        hint: 'Auf den schmalen Stegen reicht ein kleiner Krater. Spreng deinen Gegnern den Boden unter den Pfoten weg.' },
    { theme: 'Castle', mapName: 'Burg Zottelstein', name: 'Sturm auf die Zinnen', bots: 2, level: 'Hard', size: 2, hp: 100, time: 40, crates: 3, par: 22,
        hint: 'Über die Rampen kommst du vom Hof auf die Mauer. Schieß von oben und zieh dich nach dem Schuss hinter die Zinnen zurück.' },
    { theme: 'Fleet', mapName: 'Korsarenduell', name: 'Klar zum Entern', bots: 1, level: 'Hard', size: 3, hp: 100, time: 35, crates: 1, par: 16,
        hint: 'Zwei Planken verbinden die Schiffe. Achte beim Schuss über die Reling auf den Wind oder rolle eine Rübe über das Deck.' },
    { theme: 'Station', mapName: 'Raumstation Nova', name: 'Finale im Orbit', bots: 2, level: 'Hard', size: 2, hp: 100, time: 35, crates: 2, par: 19,
        hint: 'Hier gibt es keinen Wind und nur halb so viel Schwerkraft. Schieß mit wenig Kraft und halte Abstand zum Rand der Module.' },
];

export const stageCount = stages.length;
export const totalStars = stageCount * 3;

/** On custom servers prefer the original map, then the same theme, then another playable map. */
export function itinerary(worlds, maxTeams) {
    if (!worlds.length) return [];
    return stages.map((stage, index) => {
        const { mapName, theme, size, hp, time, crates, par, level } = stage;
        const world = worlds.find(w => w.name === mapName && w.theme === theme) ??
            worlds.find(w => w.theme === theme) ?? worlds[index % worlds.length];
        const bots = Math.min(stage.bots, maxTeams - 1);
        const name = world.theme === theme ? stage.name : bots === 1 ? 'Duell' : 'Teamgefecht';
        const limit = Math.ceil(par * (bots + 1) / (stage.bots + 1));
        const title = `Etappe ${index + 1} · ${world.name}`;
        return {
            worldId: world.id, bots, level,
            tour: {
                title, index, name, world, limit,
                hint: world.name === mapName && world.theme === theme && stage.bots === bots ? stage.hint : world.description,
                goals: ['Gewinne die Partie', `Sieg bis Zug ${limit * 2}`, `Sieg bis Zug ${limit}`],
                rules: { name: `Welttour · ${name}`, worldId: world.id, maxTeams: bots + 1, bunniesPerTeam: size,
                    bunnyHealth: hp, turnSeconds: time, isPublic: false, crateRate: crates },
            },
        };
    });
}

const inMemory = new Map();

export function tourProgress(key) {
    let best = inMemory.get(key);
    if (!best) {
        try { best = JSON.parse(localStorage.getItem(key)); } catch { /* storage disabled */ }
    }
    const stars = stages.map((_, i) => [1, 2, 3].includes(best?.[i]) ? best[i] : 0);
    const first = stars.indexOf(0);
    return { stars, total: stars.reduce((a, b) => a + b, 0), current: first < 0 ? stages.length - 1 : first, complete: first < 0 };
}

export function finishStage(key, tour, won, turn) {
    const { index, limit, title, goals } = tour;
    const stars = !won ? 0 : turn > 0 && turn <= limit ? 3 : turn > 0 && turn <= limit * 2 ? 2 : 1;
    const progress = tourProgress(key);
    let temporary = false;
    if (stars > progress.stars[index]) {
        progress.stars[index] = stars;
        try {
            localStorage.setItem(key, JSON.stringify(progress.stars));
            inMemory.delete(key);
        } catch {
            inMemory.set(key, progress.stars);
            temporary = true;
        }
    }
    return { title, goals, stars, temporary, next: won && index < stages.length - 1 };
}
