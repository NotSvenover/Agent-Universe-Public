# Agent Universe

## Bijwerken op Windows

1. Laat taken afronden en sluit de toepassing, inclusief het bijbehorende servervenster.
2. Dubbelklik op **Bijwerken.cmd** in de programmamap. Ontbreekt het bestand bij een oude installatie? [Sla Bijwerken.cmd op](https://raw.githubusercontent.com/NotSvenover/Agent-Universe-Public/main/Bijwerken.cmd) naast `Start Universe.cmd` via **Link opslaan als**. Controleer dat de naam niet eindigt op .txt.
3. Bevestig met **j** en Enter. Start na afloop de toepassing zoals gewoonlijk.

De updater vereist Node.js 24+ en internet. Hij gebruikt de openbare main-versie. Bij een Git-clone moet main schoon zijn en vooruit kunnen zonder samenvoegconflicten. Bij een ZIP-installatie worden afwijkende programmabestanden vervangen na een reservekopie in `%LOCALAPPDATA%\ClipverseUpdates`. Extra bestanden blijven staan. Controleer alleen de versie met `.\Bijwerken.cmd --check`.

Windows met Node.js 24 of hoger. Open de map en start 'Start Universe.cmd'. Voor optionele lokale modellen en Copilot voer je in providers eerst npm ci uit. Installeer de gewenste modellen apart en meld je op elk apparaat aan bij de gebruikte diensten. Gebruik alleen een apparaat waarop dit is toegestaan.

Lokale modellen, verbruiksgegevens en accounts blijven op de oorspronkelijke computer. Voor de Clipverse-chat en code is er optionele apparaatsynchronisatie. Clone Clipverse apart om die studio te gebruiken. Gebruik op een gedeeld apparaat geen permanente aanmelding.
De visuele breinweergave gebruikt afgeronde coördinaten van de FreeSurfer fsaverage5 pial-oppervlakken uit Nilearn (https://github.com/nilearn/nilearn/tree/main/nilearn/datasets/data/fsaverage5). De verbindingen illustreren agentactiviteit.

## Projectchat en bestanden

Met Alleen vragen laat je Universe een opdracht uitleggen zonder code te wijzigen. Met Bewerken vraag je een projectwijziging aan. Bij weinig Codex-tegoed opent Bewerken een lokaal voorstel. Kies Universe verbeteren in de chat of schrijf `/universe maak de chattekst groter`. Een lokaal model maakt een voorstel voor één bronbestand. Controleer het verschil en klik op Toepassen met back-up. Vernieuw voor HTML of herstart voor servercode.

Gebruik + of sleep tekst, broncode, PDF, DOCX, XLSX of PPTX in de chat. Documenten vereisen npm ci --prefix providers. De lezer verwerkt maximaal 16 MB en 100.000 tekens per document. Hij leest tekst, voert geen macro’s uit en gebruikt geen OCR. Stuur geen geheimen mee. De uitgelezen tekst blijft lokaal bij je bijlage. Het antwoord kan via de gekoppelde synchronisatie worden gedeeld tussen je eigen apparaten.

Interactieve CLI-sessies gebruiken workspace-write en never voor goedkeuringsvragen binnen die omgeving. Als een actie buiten de beschikbare rechten valt kan die mislukken. Windows en externe diensten bepalen hun eigen machtigingen.

## Lokaal gesprek
Klik op Gesprek in de bovenbalk om ook tijdens een lopende missie lokaal advies te krijgen. Dit losse gesprek kan geen bestanden wijzigen. Bij sluiten verdwijnt de gesprekstekst. Met Praat wordt één vraag opgenomen en beantwoord. Spraakherkenning kan via de browserdienst lopen. De optionele beltoon signaleert fouten of pauzes in een open venster en belt geen telefoonnummer.

Hybride gebruikt voor projectvragen eerst Gemini, daarna GitHub Copilot en dan lokale modellen. Bijlagen en gesprekscontext kunnen naar die diensten gaan. Kies een lokaal model voor lokaal tekstadvies. Kies Codex voor antwoorden met toegang tot bestanden en internet. Bij de reservegrens blijven gewone tekstvragen tot 4200 tekens beschikbaar via lokale modellen. Bewerken en beeldanalyse vereisen een geschikte agent. Het nieuwe optionele codeermodel komt uit Qwen/Qwen2.5-Coder-3B-Instruct-GGUF op Hugging Face. Bewaar qwen2.5-coder-3b-instruct-q4_k_m.gguf als providers/models/coder.gguf.

## AI-netwerk en lokaal programmeren

Open AI-netwerk voor de aanroepen van deze maand. De balk verdeelt de gemeten tokens over modellen. Het totaal omvat uitsluitend geregistreerde Universe-aanroepen. Codex (eerder) bevat de oudere meting zonder uitsplitsing per GPT-model. De 50 meest recente activiteiten blijven in het geheugen tot de server stopt. De sterren tonen de modelcatalogus, ook als een model nog geen sleutel of lokale installatie heeft. Een verbinding betekent dat tekst van het ene model is doorgegeven aan het andere.

Koppel desgewenst Gemini 3.1 Flash-Lite in AI-netwerk. De sleutel wordt versleuteld opgeslagen onder je Windows-account. Gebruik een sleutel van een project zonder betaalde facturering. Als je Gemini kiest, ontvangt Google ook je gewone projectvragen en bijbehorende tekstcontext. Ook GEMINI_API_KEY bij het starten wordt ondersteund. Een geselecteerde clouddienst ontvangt taaktekst en eerdere resultaten. Alleen lokale modellen worden gebruikt voor de codevoorstellen onder Code.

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

Kopieer geen actieve SQLite-database of werkende Universe-status over twee draaiende installaties. Elke pc houdt een eigen wachtrij.

### Clipverse automatisch synchroniseren

1. Open op de eerste pc AI-netwerk → Pc en laptop → Eerste apparaat instellen. Als de status Actief is, klik dan alleen op Koppelcode tonen. Bewaar deze code privé. Zonder die code kan een nieuw apparaat de gegevens niet ontsleutelen.
2. Start de nieuwste Universe op de tweede pc met Node.js 24 en Git voor Windows. Kies Clipverse ophalen of bijwerken. Meld je zo nodig aan met GitHub. Kies vervolgens Apparaat koppelen met de code van je eerste apparaat.
3. Klik vóór het wisselen van apparaat op Nu synchroniseren en controleer de tijd op beide apparaten.

Zolang Universe draait controleert het elke 90 seconden de aparte branch universe-sync op GitHub. De branch bevat een AES-256-GCM-versleutelde kopie. De willekeurige sleutel blijft lokaal onder Windows DPAPI. Loskoppelen wist de lokale koppelcode, niet de cloudkopie of de Git-geschiedenis.

De kopie bevat afgeronde Clipverse-opdrachten met agentantwoorden en tekstuele bronbestanden in de hoofdmap, lib, public, test en scripts (maximaal 1,5 MB per bestand en 40 MB in totaal). Controleer zelf dat er geen geheimen in je code of gesprekken staan. Herkenbare sleutels worden gefilterd. Accounts, modellen, de wachtrij, videobestanden en database blijven apart. Verwijderingen worden niet automatisch doorgezet.

Bij gelijktijdige wijzigingen blijft het lokale bestand behouden. De andere versie staat als .txt in %LOCALAPPDATA%\AgentUniverse\sync-conflicts. Vergelijk beide versies en neem eerst de cloudversie over om het conflict te sluiten. Synchroniseer en breng daarna de gewenste wijzigingen aan. Lokale versies van bijgewerkte bestanden staan in sync-backups. Wijzigingen komen in je werkmap terecht. Gebruik een aparte commit en push om ze ook op main te zetten.

Bronnen
https://docs.syncthing.net/users/faq.html
https://support.google.com/drive/answer/6374270
https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-traffic-to-a-repository

## GitHub

[Branchgeschiedenis](https://github.com/NotSvenover/Agent-Universe/branches) · [Wijzigingen](https://github.com/NotSvenover/Agent-Universe/commits/main/) · [Traffic](https://github.com/NotSvenover/Agent-Universe/graphs/traffic)

### Clipverse ophalen vanuit Universe

Open AI-netwerk → Pc en laptop → Clipverse ophalen of bijwerken. Universe gebruikt Git voor Windows om de privérepo op main te klonen en registreert de map als project. Rond de GitHub-aanmelding af als Git daarom vraagt. Open na de eerste download de projectmap via Agents en volg de README van Clipverse voor de installatie van de videobibliotheken.

Sluit de studio voor een update. Bij een afwijkende branch, lokale wijzigingen, eigen commits of lopend projectwerk stopt de update. Gebruik GitHub Desktop om wijzigingen te controleren en te pushen. De knop haalt alleen code op. Voor het gesprek kun je een leesbare tekstkopie downloaden. Die kopie is privé en wordt niet automatisch geïmporteerd.
