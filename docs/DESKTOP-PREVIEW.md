# Overstappen naar de Windows-app

Gebruik **Updates → Bijwerken en herstarten** in je oude Universe. Wacht tot lopende opdrachten, Studio-verbindingen en leerrondes klaar zijn. Houd je oorspronkelijke tabblad open. Verstuur of bewaar geselecteerde bijlagen eerst. Een oude versie kan de selectie verliezen bij het verversen. Gebruik één tabblad voor de overstap.

Je hoeft geen nieuwe map te kiezen. De desktopapp opent de bestaande gesprekken, kennis, projecten en modellen op dezelfde pc. Bij de eerste start maakt Universe een gecontroleerde kopie van de profielbestanden in %LOCALAPPDATA%\AgentUniverse\desktop-backup-v1. Grote projectmappen, media en modellen blijven op hun huidige plek. Voor de eerste start zijn internet, Node.js 24+ en npm nodig.

**Volgende keer** dubbelklik je op Start Universe.cmd in dezelfde map. De losse probeerversie Agent Universe Preview heeft een ander profiel. Gebruik die niet voor je bestaande werk.

## App of browser kiezen

| Ik wil | Zo werkt het |
| --- | --- |
| De Windows-app | Start **Start Universe.cmd** nadat de overstap is afgerond. |
| De browser op deze pc | Sluit de app volledig en open **Localhost - Niet actueel → Start browser.cmd**. |
| Terug naar de app | Rond het werk af, bewaar concepten en sluit de lokale server voordat je de app opent. |

Beide gebruiken dezelfde lokale projecten, modellen en opgeslagen kennis. Het browservenster heeft eigen tijdelijke gegevens zoals concepten. Start één versie tegelijk. Een doorlopende leerronde moet je eerst stoppen om de updateknop vrij te geven.

### Oude browserversies

De [laatste versie vóór de desktopapp](https://github.com/NotSvenover/Agent-Universe-Public/tree/v0.50.32) en [eerste versie](https://github.com/NotSvenover/Agent-Universe-Public/tree/v0.1.0) staan als historische momentopnamen op GitHub. Ze krijgen geen nieuwe functies of reparaties. Gebruik voor historische versies een apart Windows-profiel met testgegevens. Een andere uitpakmap alleen is onvoldoende om je gewone gegevens te scheiden.

## Controle

- Controleer je chats en open een project. Kijk onder AI-netwerk → Koppelingen of je accounts beschikbaar zijn. Meld alleen opnieuw aan als een dienst daarom vraagt.
- Controleer bij Brein het aantal herinneringen. Lopende leerrondes kunnen dit aantal verhogen.
- Onder AI-netwerk → Team beperkt Eco automatisch het aantal adviseurs bij eenvoudige vragen in Slim. Kies Aan om ook grotere opdrachten te beperken of Uit voor de gewone teamkeuze.
- Bij een update vanuit het oorspronkelijke tabblad kan de app concepten en voorkeuren overnemen. Een losse ZIP of een andere browser kan de tijdelijke gegevens uit dat tabblad niet lezen.

## Als de overstap niet lukt

Houd het oude tabblad open. Laat de oorspronkelijke installatie en de map AgentUniverse in je Windows-profiel staan. Bij een onderbroken download probeer je Start Universe.cmd opnieuw. Voor terugkeer naar de browser sluit je de desktopapp eerst volledig en gebruik je de [aparte browserstarters](https://github.com/NotSvenover/Agent-Universe-Public/tree/codex/localhost-archive/Localhost%20-%20Niet%20actueel). De installer levert de map mee. Bij een broncode-installatie plaats je deze map naast universe.cjs. Open nooit twee installaties tegelijk met dezelfde gegevens.

## Voor ontwikkelaars

Voer in een aparte checkout npm ci --ignore-scripts uit en daarna node node_modules/electron/install.js. Met node src/core/desktop-build.cjs bouw je de geïsoleerde preview. De gewone app gebruikt Start Universe.cmd en de bestaande installatiemap. De preview is geen migratieprogramma.
