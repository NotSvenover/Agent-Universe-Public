# Bijdragen aan Agent Universe

Een korte beschrijving van wat je probeerde en waar het misging helpt al. Lees eerst onze [gedragscode](CODE_OF_CONDUCT.md).

## Een probleem melden

Zoek in de [bestaande meldingen](https://github.com/NotSvenover/Agent-Universe-Public/issues). Kies bij een nieuwe melding het [passende sjabloon](https://github.com/NotSvenover/Agent-Universe-Public/issues/new/choose). Vermeld bij een fout de versie en de kleinste reeks stappen die de fout oplevert. Gebruik verzonnen voorbeeldgegevens.

Houd het lokale Universe-adres, API-sleutels, aanmeldcodes, persoonlijke paden, gesprekken en projecten buiten de melding. Voor kwetsbaarheden geldt de [veiligheidsprocedure](SECURITY.md). Lees bij problemen met de bediening ook de [toegankelijkheidsverklaring](ACCESSIBILITY.md).

## Een wijziging maken

1. Gebruik je eigen fork van de openbare repository. Werk met Git voor Windows en Node.js 24 of hoger. Volg de [installatiehandleiding](../README.md) voor een aparte testmap.
2. Begin op de actuele `development`-branch. Maak voor iedere onafhankelijke wijziging een aparte branch vanaf hetzelfde startpunt. Bouw alleen voort op een andere wijziging als je die echt nodig hebt.
3. Gebruik een lege gegevensmap voor handmatig testen. Onderstaande PowerShell-opdrachten gelden alleen in het huidige venster. Universe opent zonder jouw bestaande gespreksgeschiedenis. Gekoppelde systeemaccounts kunnen nog beschikbaar zijn, dus gebruik testaccounts of lokale testmodellen.

   ```powershell
   $env:UNIVERSE_DATA = Join-Path $env:TEMP ("agent-universe-" + [guid]::NewGuid())
   node universe.cjs
   ```

4. Test elke wijziging afzonderlijk. Draai vanuit de repository `npm test` en controleer met `git diff --check development...HEAD` of de commits schoon zijn. Test visuele wijzigingen met een smal en breed venster, met het toetsenbord en met verminderde beweging. In de [wegwijzer](WEGWIJZER.md) staan de mappen en opmaakopdrachten.
5. Open een pull request naar `development` en vermeld welke stappen je echt getest hebt. Controleer de diff ook op persoonlijke gegevens, modelbestanden, synchronisatiegegevens en automatisch gegenereerde uitvoer.

De beheerder voegt wijzigingen met aparte mergecommits samen op `development`. Na een gezamenlijke test gaat de versie naar `main`. Publiceer geen persoonlijke synchronisatiebranches.
