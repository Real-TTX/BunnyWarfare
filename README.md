<p align="center"><img src="src/BunnyWarfare.Module/wwwroot/img/logo/title.webp" alt="BunnyWarfare" width="420" /></p>

# BunnyWarfare

Rundenbasierte **Hasenduelle in 2D und 3D**: Hasenteams werfen Karotten, Rüben und Kohlköpfe über Dächer, Brücken und Felsklippen.
Allein gegen Bots oder mit Freunden über das Netz – im Browser, als Windows-App (später auch iOS/Android) und **offline**.

BunnyWarfare ist ein Spiel von **[MatGame](https://github.com/Real-TTX/MatGame)**, dem Master der Mat-Spiele: MatGame kümmert sich um Konten, Gäste,
die Anmeldung der Apps, das Portal und die Administration; BunnyWarfare steckt als Plugin darin.

- **Klassik 2D** – In der Seitenansicht springen die Hasen über Schluchten und graben Krater und Tunnel in den Boden. Auf neun Karten treten bis zu vier Teams an. Spreng die Zugbrücke von Burg Zottelstein, spring bei halber Schwerkraft über die Raumstation Nova oder entere im Korsarenduell das gegnerische Schiff. Spiele am selben Gerät oder online, mit Freunden oder gegen Bots.
- **18 Karten in 3D** – Neben zwölf Inseln gibt es sechs Arenen. Kämpfe auf den Zinnen von Burg Zottelstein, entere beim Korsarenduell das andere Schiff oder nutze die geringe Schwerkraft auf der Raumstation Nova. Auch das Neonviertel, das Stahlwerk und die Rotsteinschlucht findest du im Schnellspiel und unter „Eigene Partie“ über den Filter „Arenen“.
- **Welttour** – 13 Etappen führen vom Möhrchen-Atoll bis zum Finale im Orbit auf der Raumstation Nova. Jeder Sieg öffnet die nächste Karte. Wer schneller gewinnt, holt bis zu drei Sterne pro Etappe. Die Bestleistung bleibt pro Spieler und Server auf diesem Gerät.
- **Schnellspiel** – Such dir eine Karte aus, dreh sie in der 3D-Vorschau und wähle Gegner und Kistenhäufigkeit. Gegen reine Bot-Teams hast du den ersten Zug.
- **Steuerung** – Spiele mit Maus und Tastatur oder per Touch. Die Flugbahn hilft beim Zielen, die Kartenansicht zeigt das ganze Spielfeld. Musik, Effekte, Auflösung und reduzierte Bewegung lassen sich im Hauptmenü einstellen.
- **Outfits** – Dreh deinen Hasen im Kleiderschrank und probiere auch gesperrte Teile an. Am jeweiligen Teil siehst du, wie du es freischaltest.
- **Online und offline:** Im Browser auf [dem öffentlichen MatGame-Server](https://games.matcloud.info/bunnywarfare/) spielen. In der App ist derselbe Server voreingestellt. Du kannst einen eigenen eintragen oder offline gegen Bots spielen, mit eigenem Fortschritt auf dem Gerät.
- **Welten mit Details:** natürliche Küsten mit Stränden und Klippen, animiertes Wasser mit Schaum, Gras im Wind, Bäume, Häuser, Höhlen, ein Dschungeltempel, Tiere, Wolken – kein sichtbarer Kartenrand; Deko wird von Explosionen zerstört.
- **Profil, Level und Kleiderschrank:** Jedes fertige Spiel bringt XP (mehr für Siege, K.O. und Schaden; wer sofort aufgibt, bekommt nichts), bis Level 30. Mit Leveln, Siegen und K.O. werden Felle, Hüte, Gesichter und Porträtrahmen frei – teils richtig wild 🔥. Gäste spielen mit, landen aber nicht in der Rangliste; aus einem Gast wird mit einem Klick ein Konto.
- **Multiplayer:** Lobby mit Einladungslink, 2–8 Teams, Bots in drei Stärken, Zuschauen, Chat, Rangliste.
- **Waffen:** Karottenwerfer (Wind), Rübengranate (springt, Zünder), Kohlkopf-Splitter (Bomblets), Löwenzahn-Flinte (Schrot), Möhrenregen (Luftschlag), aus Kisten: Goldene Riesenmöhre und Hasenloch (Teleporter).
- **Versorgungskisten:** alle paar Runden fällt eine Kiste vom Himmel – mit Munition, Leben, Panzerfell, Doppel-Wumms oder Turbo-Möhre. Waffenkisten explodieren, wenn man sie trifft.
- **Administration** in MatGame unter `/Admin` → BunnyWarfare: Übersicht, Spieler (Team, XP, Look), Spiele (beenden, löschen), Welten (mit Vorschau), Waffen, Einstellungen und der **Import** eines alten BunnyWarfare-Servers.

Stack: .NET 10 (Razor Class Library, SignalR), PostgreSQL 17 (EF Core, Schema `bunnywarfare` in der Datenbank von MatGame), three.js r187.

## Klassik 2D spielen

**Online** wählst du unter **Klassik 2D → Online spielen** oder **Mehrspieler → Klassik 2D**. Melde dich mit deinem Konto oder als Gast an. Du kannst einer öffentlichen Lobby beitreten oder eine eigene erstellen. Eine neue Lobby ist zunächst privat. Kopiere den Einladungslink, um Freunde dazuzuholen. Der Gastgeber kann Bots hinzufügen und ab zwei Teams starten. Wer später dazukommt, schaut zu. Über die Sprechblase kannst du während der Partie mit allen im Raum chatten.

Die Uhr läuft im Spielmenü weiter. Bei Verbindungsabbruch bleibt dein Platz 60 Sekunden reserviert. Du kannst denselben Link erneut öffnen. Wenn du aufgibst, bleibst du für die Revanche im Raum. Beim Verlassen scheidet dein Team aus.

**Nach einem Serverneustart** findest du deine laufenden Spiele unter **Klassik 2D → Online spielen → Deine Partien**. Der bisherige Link funktioniert ebenfalls. Verwende dasselbe Konto oder als Gast denselben Browser mit denselben Anmeldedaten. Die Uhr steht still, bis alle noch spielenden Teams wieder da sind. Ab der ersten Rückkehr wartet der Server eine Minute, bevor der Gastgeber fehlende Teams auf Wunsch durch Bots ersetzen kann. Fehlt der Gastgeber, übernimmt ein anwesender Spieler. Ohne Fortsetzung verfällt eine Partie 24 Stunden nach dem letzten aktiven Spielstand.

**Wertung** gibt es für abgeschlossene Online-Runden ab dem ersten Schuss. Siege, K. o. und Schaden bringen die gleichen XP und Freischaltungen wie in 3D. Beide Modi teilen sich die Rangliste für registrierte Spieler. Gäste sammeln XP. Eine sofortige Aufgabe vor dem ersten Wurf bleibt ungewertet. Übernimmt ein Ersatzbot, zählen für den abwesenden Spieler nur eigene Treffer und die Runde als Niederlage.

**Spielorte** sind Mühlenbucht, Abendschlucht, Polarpass und drei weitere Schauplätze mit zerstörbarem Gelände.

| Karte | Besonderheit |
| --- | --- |
| Dachgeflüster | Ziele über den Uhrturm und sprenge Löcher in die Hochhausdächer. Ein Sturz auf die Straße kostet den Hasen. |
| Kristallstollen | Zerstöre die Holzbrücken oder nutze den unteren Weg durch die Mine. |
| Gluthütte | Springe zwischen den Stahlstegen über der Schmelze und nutze den Hochofen als Deckung. |

**Lokal** wählst du im Hauptmenü **Klassik 2D** und dann eine Karte. Mit **Bot** wechselst du ein gegnerisches Team auf **Mensch**. Beim Wechsel zwischen Spielern pausiert die Uhr, bis der nächste Spieler **Zug starten** drückt. Die Revanche zählt die Siege der laufenden Serie.

| Aktion | Tastatur und Maus |
| --- | --- |
| Laufen und springen | A und D zum Laufen, W zum Springen |
| Zielen | Ins Spielfeld klicken oder ↑ und ↓ drücken. Umschalt verfeinert den Winkel. |
| Auswählen | 1 bis 4 für Karotte, Rübe, Kohlkopf und Wurzelbohrer |
| Aufladen und werfen | Leertaste halten und loslassen. Esc bricht das Aufladen ab. |
| Ansicht | V oder Mausrad zum Zoomen. Ziehen verschiebt die vergrößerte Ansicht. |
| Zug beenden, Hilfe, Pause | Tab, H, Esc |

Die Bildschirmtasten funktionieren auch per Touch. 2D läuft im Browser und in der Windows-App ohne WebGL. Lokale 2D-Partien zählen nur für die aktuelle Serie am Gerät.

## Starten

BunnyWarfare läuft in MatGame. Beide Repositories liegen nebeneinander:

```bash
git clone https://github.com/Real-TTX/MatGame.git
git clone https://github.com/Real-TTX/BunnyWarfare.git
cd BunnyWarfare
./scripts/redeploy.ps1          # baut und startet den lokalen MatGame-Stack mit allen Spielen -> http://localhost:2770/bunnywarfare/
```

Für einen lokalen Windows-Build mit eingebettetem Spiel und Offline-Modus genügt `dotnet publish src/BunnyWarfare.App -c Release -r win-x64 -o artifacts/windows`. Starte anschließend `artifacts/windows/BunnyWarfare.exe`. Die Tests laufen mit `dotnet test BunnyWarfare.slnx` und `node --test tests/tour.test.mjs tests/side.test.mjs`.

**Windows-App:** `BunnyWarfare.exe` aus dem Release [release-channel](https://github.com/Real-TTX/BunnyWarfare/releases/tag/release-channel)
(Nightly: [nightly-channel](https://github.com/Real-TTX/BunnyWarfare/releases/tag/nightly-channel)) herunterladen und starten. Sie installiert sich selbst ins Startmenü
(ohne Administrator), spielt **offline** gegen Bots und online auf dem eingestellten MatGame-Server und aktualisiert sich bei neuen Versionen.

Auf einem Server: das Image von MatGame (`ghcr.io/real-ttx/matgame:latest`, Nightly `:nightly`) – siehe MatGame. Das **erste Konto** auf einem frischen MatGame wird Administrator.

**Umzug von einem alten BunnyWarfare-Server** (vor MatGame): in MatGame unter Administration → BunnyWarfare → Import die Verbindung zur alten Datenbank eintragen
(oder beim Start `MATGAME_IMPORT_BUNNYWARFARE` setzen). Konten (mit ihren alten Passwörtern), Fortschritt, eigene Welten und Waffen und die beendeten Spiele kommen mit.

## Steuerung

| Taste | |
|---|---|
| `W` `A` `S` `D` | laufen (Ausdauer pro Zug) |
| Maus ziehen / Mausrad | Kamera drehen (= zielen) / zoomen |
| `↑` `↓` oder `R` `F` | Rohr heben / senken |
| `Leertaste` halten | Kraft laden – loslassen feuert |
| `1`–`9` | Waffe wählen; Luftschlag und Hasenloch: Ziel anklicken |
| `V` | Vogelperspektive |
| `Tab` / `Enter` | Zug beenden / Chat |

## Versionen und Branches

| Branch | Version | Wohin |
|---|---|---|
| `main` | `<major>.<minor>.<build>-<datum>` z. B. `0.1.42-20261117` | in `ghcr.io/real-ttx/matgame:latest` |
| `dev` | `nightly-<build>-<datum>` | in `ghcr.io/real-ttx/matgame:nightly` |
| lokal | `local-<datum>` | der lokale MatGame-Stack |

Major/Minor stehen in `Directory.Build.props`, die Build-Nummer kommt aus GitHub Actions (`.github/workflows/build.yml`: bauen, testen, dann MatGame Bescheid geben –
dafür braucht es das Secret `MATGAME_DISPATCH_TOKEN`). Dort steht auch der voreingestellte Server der Apps (`MatGameDefaultServer`).

## Aufbau

```
src/BunnyWarfare.Core     die Spielregeln ohne Server: Gelände, Physik, Bots, Kisten, das Spiel im Speicher, Kleiderschrank, die mitgelieferten Welten und Waffen
src/BunnyWarfare.Module   das Plugin für MatGame: API, Hub, Datenbank, Administration und die Spieler-App (wwwroot, unter /bunnywarfare/)
src/BunnyWarfare.Local    das Spiel offline in der App: dieselben Aufrufe, dasselbe Regelwerk, Profil als Datei auf dem Gerät
src/BunnyWarfare.App      die Windows-App (MatGame-Hülle mit Spieler-App und Offline-Spiel)
tests/BunnyWarfare.Tests  Simulation, Rundenlogik, Berechtigungen, Konten, das Offline-Spiel
docs/PROTOCOL.md          das Protokoll zwischen Spieler-App und Server (online und offline)
```

## Grafik und Logo

[Titelbild und Schriftzug](docs/ARTWORK.md) liegen als WebP im Spiel. Die Kartenbilder unter `img/islands` stammen aus der 3D-Vorschau. Für eigene Karten rendert das Spiel die Bilder direkt auf dem Gerät.

`node scripts/logo.js` schreibt das Logo in allen Detailstufen (Favicon, Mark, Maskable, Mono, Wortmarke hell/dunkel, Hero) nach `docs/logo` und `wwwroot/img/logo`;
`./scripts/icons.ps1` zeichnet daraus die PNG-Icons (Edge headless).

<p><img src="docs/logo/bunnywarfare-mark.svg" width="64" alt="Mark" /> <img src="docs/logo/bunnywarfare-favicon.svg" width="32" alt="Favicon" /> <img src="docs/logo/bunnywarfare-logo.svg" height="40" alt="Logo" /></p>
