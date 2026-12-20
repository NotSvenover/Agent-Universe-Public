# Agent Universe Preview voor Windows

Deze proefversie heeft een eigen venster en een leeg profiel in %LOCALAPPDATA%/AgentUniversePreview. De hoofdversie, chats, projecten en leerrondes blijven apart. Gebruik alleen testprojecten. Externe diensten en lokale modellen kunnen wel hetzelfde account en tegoed gebruiken.

Via AI-netwerk → Team kies je Eco. Automatisch beperkt advies bij eenvoudige vragen in Slim. Aan beperkt ook bij grotere opdrachten het aantal adviseurs. Uit behoudt de gewone teamkeuze. Expliciete teamverzoeken gaan voor. De teller meet tekens in de prompts van het team, geen facturering.

## Zelf bouwen vanuit deze branch op Windows x64

Met Node.js, npm en Git in de projectmap

    npm.cmd ci --prefix desktop-build --ignore-scripts
    node desktop-build/node_modules/electron/install.js
    node src/desktop/build.cjs

Het installatiebestand staat onder desktop-build/out-stage-*. Het is niet digitaal ondertekend. De uitgepakte app ondersteunt --smoke-test met een tijdelijk profiel. Migratie en automatische installatie van nieuwe desktopversies zijn nog niet inbegrepen.
