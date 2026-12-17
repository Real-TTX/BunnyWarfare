import { el, icon } from '../ui.js';
import { portrait } from '../avatars.js';

// Rewards, placements and unlocks all come from the server. An "over" frame
// can precede both the room notification and the completion of the DB write.
export function onlineResult(dialog, game, room, player, previousLevel) {
    dialog.classList.add('side-recap');
    const pending = room.status !== 'over' || room.settling;
    const final = !pending && room.rewarded;
    const mine = room.teams.find(t => t.playerId === player.id);
    const summary = el('div', 'side-summary');
    summary.setAttribute('role', 'status');
    if (pending) {
        summary.append(icon('clock'), 'Die Ergebnisse werden berechnet …');
    } else if (!final) {
        summary.append(icon('info'), 'Diese Runde zählt nicht für XP oder Rangliste.');
    } else if (mine) {
        const levelUp = mine.level > previousLevel;
        summary.classList.add('earned');
        summary.append(
            icon('sparkles'),
            el('strong', null, '+' + mine.xp + ' XP'),
            el('b', null, (levelUp ? 'Aufstieg auf Level ' : 'Level ') + mine.level),
        );
        if (mine.rank > 0) summary.append(el('span', 'side-rank', [icon('trophy'), 'Gesamtrang ' + mine.rank]));
        else if (mine.isGuest) summary.append(el('span', 'side-rank', 'Gast · ohne Rang'));
        if (mine.unlocks?.length) {
            summary.append(el('div', 'side-unlocks', [
                el('b', null, 'Neu im Kleiderschrank'),
                ...mine.unlocks.map(name => el('span', null, name)),
            ]));
        }
    }
    if (summary.childElementCount) dialog.append(summary);

    const board = el('div', 'side-board side-stats');
    board.append(el('div', null, [
        el('span', null, '#'), el('span', null, 'Team'), el('span', null, 'K.O.'),
        el('span', null, 'Schaden'), el('span', null, 'XP'), el('span', 'side-round-wins', 'Siege'),
    ]));
    const sorted = [...room.teams];
    if (final) sorted.sort((a, b) => a.placement - b.placement);
    for (const team of sorted) {
        const role = team.substitute ? 'Ersatzbot' : team.bot ? 'Bot' : team.surrendered ? 'Aufgegeben' :
            team === mine ? 'Du' : team.isGuest ? 'Gast' : '';
        const status = [role, (game.teams[team.index]?.hp ?? 0) + ' LP'];
        if (final && team.level > 0 && !team.bot) status.push('Level ' + team.level);
        const row = el('div', team.index === game.winner ? 'best' : '', [
            el('strong', null, final && team.placement > 0 ? team.placement : '–'),
            el('div', 'side-identity', [
                portrait(team, { size: 37 }),
                el('div', null, [el('b', null, team.name), el('small', null, status.filter(Boolean).join(' · '))]),
            ]),
            el('span', null, final ? team.kills : '–'),
            el('span', null, final ? team.damage : '–'),
            el('span', null, final && !team.bot ? '+' + team.xp : '–'),
            el('span', 'side-round-wins', team.wins),
        ]);
        row.style.setProperty('--team', team.color);
        board.append(row);
    }
    dialog.append(board);
    return !pending;
}
