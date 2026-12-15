# Agent Universe

Windows met Node.js 24 of hoger. Open de map en start 'Start Universe.cmd'. Voor optionele lokale modellen en Copilot voer je in providers eerst npm ci uit. Installeer de gewenste modellen apart en meld je op elk apparaat aan bij de gebruikte diensten. Gebruik alleen een apparaat waarop dit is toegestaan.

Projecten, chats, lokale modellen, verbruiksgegevens en accounts blijven op de oorspronkelijke computer. Clone Clipverse apart om die studio te gebruiken. Gebruik op een gedeeld apparaat geen permanente aanmelding.
De visuele breinweergave gebruikt afgeronde coördinaten van de FreeSurfer fsaverage5 pial-oppervlakken uit Nilearn (https://github.com/nilearn/nilearn/tree/main/nilearn/datasets/data/fsaverage5). De verbindingen illustreren agentactiviteit.

## Lokaal gesprek
Klik op Gesprek in de bovenbalk om ook tijdens een lopende missie lokaal advies te krijgen. Dit losse gesprek kan geen bestanden wijzigen. Bij sluiten verdwijnt de gesprekstekst. Met Praat wordt één vraag opgenomen en beantwoord. Spraakherkenning kan via de browserdienst lopen. De optionele beltoon signaleert fouten of pauzes in een open venster en belt geen telefoonnummer.

Hybride gebruikt voor korte tekstvragen bij voorkeur lokale modellen. Kies Codex voor antwoorden met toegang tot bestanden en internet. Bij de reservegrens blijven gewone tekstvragen tot 4200 tekens beschikbaar via lokale modellen. Bewerken en beeldanalyse vereisen een geschikte agent. Het nieuwe optionele codeermodel komt uit Qwen/Qwen2.5-Coder-3B-Instruct-GGUF op Hugging Face. Bewaar qwen2.5-coder-3b-instruct-q4_k_m.gguf als providers/models/coder.gguf.

## AI-netwerk en lokaal programmeren

Open AI-netwerk voor de aanroepen van deze maand. De balk verdeelt de gemeten tokens over modellen. Het totaal omvat uitsluitend geregistreerde Universe-aanroepen. Codex (eerder) bevat de oudere meting zonder uitsplitsing per GPT-model. De 50 meest recente activiteiten blijven in het geheugen tot de server stopt. De sterren tonen de modelcatalogus, ook als een model nog geen sleutel of lokale installatie heeft. Een verbinding betekent dat tekst van het ene model is doorgegeven aan het andere.

Koppel desgewenst Gemini 3.1 Flash-Lite in AI-netwerk voor deze sessie. Gebruik een sleutel van een project zonder betaalde facturering. Kies daarna Gemini bij planning en samenvatting. Ook GEMINI_API_KEY bij het starten wordt ondersteund. Een geselecteerde clouddienst ontvangt taaktekst en eerdere resultaten. Alleen lokale modellen worden gebruikt voor de codevoorstellen onder Code.

Open een project, klik op Code en kies een bestand of maak een nieuw bronbestand in de hoofdmap. Vermeld voor grote bestanden de beginregel. Het model krijgt maximaal 8400 tekens vanaf die regel. Het schrijft één vervanging per voorstel. Kies Live volgen om tijdens de verwerking de sterren te bekijken en klik opnieuw op Code om terug te keren. Een voorstel vervalt na 15 minuten. Controleer het verschil en klik op Toepassen. Automatische tests van het hele project worden hierbij niet uitgevoerd. Back-ups van bewerkte bestanden staan onder %LOCALAPPDATA%\AgentUniverse\local-backups. Na een lokale wijziging blijft een eerder gepauzeerde opdracht staan tot je handmatig hervat. Met Wacht op Codex zet je een nieuwe opdracht na bevestiging in de gewone wachtrij.

Plaats lokale modelbestanden in providers/models. De aanvullende Q4_K_M-versies zijn Qwen/Qwen2.5-Coder-7B-Instruct-GGUF (coder7.gguf), bartowski/Mistral-7B-Instruct-v0.3-GGUF (mistral.gguf) en bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF (deepseek.gguf). Modellen laden om de beurt. DeepSeek is bedoeld voor analyse en advies.

## Koppelingen en computerbediening

Open AI-netwerk → Koppelingen en computerbediening. Meld je per dienst aan en vernieuw de status. Je kunt vidIQ, TokScript, Descript, ElevenLabs, Canva, Buffer, Kit en Chatfuel apart koppelen. Een ingesteld adres geeft geen toegang tot je account. Controleer de machtigingen en kosten bij iedere dienst.

Open interactieve sessie start Codex CLI in het gekozen project. De sessie heeft eigen bediening en gebruikt het Codex-account. Universe blokkeert de start bij een gemeten stop, maar kan een externe sessie niet stoppen of de individuele handelingen meten. Start geen tweede bewerking in hetzelfde project. Vraag om universe_browser voor een afzonderlijk Edge-profiel. Bediening van de Windows-desktop hangt af van de computer-use-integratie van de Codex-app. Sluit de interactieve sessie na gebruik.

Op een tweede Windows-pc heb je Node.js, Edge en Codex CLI nodig. Start Codex eerst om je aan te melden. Voer in de repo npm ci --prefix providers uit en daarna node connectors.cjs om ontbrekende verbindingen toe te voegen. Dit maakt eerst een kopie van je lokale Codex-configuratie. Bestaande vermeldingen blijven behouden.

## Werken op twee apparaten

Voor je pc en schoollaptop zou ik drie dingen combineren.

1. Houd de code in je privé-repo’s op GitHub. Gebruik twee aparte checkouts. Haal vóór je begint de wijzigingen op met git pull --ff-only en gebruik na afloop git commit en git push. Houd API-sleutels, aanmeldingen en lokale modellen per apparaat apart.

2. Gebruik Syncthing voor je Obsidian-notities en geselecteerde exports als beide apparaten geregeld tegelijk online zijn. Deel alleen de gewenste mappen, activeer bestandsversies en maak een aparte back-up. Verwijderingen worden ook doorgegeven. Controleer of je school installatie en synchronisatie toestaat.

3. Gebruik Google Drive voor documenten of clips die je zonder ingeschakelde thuis-pc wilt openen. Een persoonlijk account heeft tot 15 GB gratis, gedeeld met onder meer Gmail en Foto’s. Gebruik voor grote video's liever lokale opslag.

Voor een gedeelde live wachtrij en chatgeschiedenis is aanvullend werk nodig. Kopieer geen actieve SQLite-database of de werkende Universe-status over twee draaiende installaties. Gebruik voorlopig een export wanneer de app gestopt is. Voor echte gelijktijdige toegang zou ik één centrale server met authenticatie en aparte back-ups gebruiken.

Er is nog geen synchronisatie ingeschakeld. Daarvoor moet ook de laptop worden gekoppeld.

Bronnen
https://docs.syncthing.net/users/faq.html
https://support.google.com/drive/answer/6374270
https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-traffic-to-a-repository

## GitHub

[Branchgeschiedenis](https://github.com/NotSvenover/Agent-Universe/branches) · [Wijzigingen](https://github.com/NotSvenover/Agent-Universe/commits/main/) · [Traffic](https://github.com/NotSvenover/Agent-Universe/graphs/traffic)

### Clipverse ophalen vanuit Universe

Open AI-netwerk → Pc en laptop → Clipverse ophalen of bijwerken. Universe gebruikt Git voor Windows om de privérepo op main te klonen en registreert de map als project. Rond de GitHub-aanmelding af als Git daarom vraagt. Open na de eerste download de projectmap via Agents en volg de README van Clipverse voor de installatie van de videobibliotheken.

Sluit de studio voor een update. Bij een afwijkende branch, lokale wijzigingen, eigen commits of lopend projectwerk stopt de update. Gebruik GitHub Desktop om wijzigingen te controleren en te pushen. De knop haalt alleen code op. Voor het gesprek kun je een leesbare tekstkopie downloaden. Die kopie is privé en wordt niet automatisch geïmporteerd.
