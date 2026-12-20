# Agent Universe

[Versiegeschiedenis en eerdere downloads](VERSIES.md) · [Welk bestand moet ik aanpassen?](docs/WEGWIJZER.md) · [Talen](docs/TALEN.md) · [Frameworks en tools](docs/FRAMEWORKS.md)

Agent Universe is een Windows-app waarin je losse gesprekken of projectchats voert, AI-modellen laat samenwerken en ziet welke agent wat heeft gedaan. De app draait in een eigen venster op je Windows-pc.

**[Download Agent Universe voor Windows 64-bit (.exe)](https://github.com/NotSvenover/Agent-Universe-Public/releases/latest/download/Agent-Universe-Setup.exe)**

Nieuwe gebruiker? Open **Agent-Universe-Setup.exe** en kies **Installeren**. Start daarna **Agent Universe** via het bureaublad of het startmenu. Node.js en de desktopsoftware zijn inbegrepen. Je kiest zelf welke modellen je wilt downloaden. De installer is niet digitaal ondertekend.

Gebruik je Universe al? Kies **Updates** in je bestaande installatie. Laat voor de eerste overdracht je browsertabblad open. De [oude browserstarters · niet actueel](https://github.com/NotSvenover/Agent-Universe-Public/tree/codex/localhost-archive/Localhost%20-%20Niet%20actueel) staan apart.

[Broncode (ZIP)](https://github.com/NotSvenover/Agent-Universe-Public/archive/refs/heads/main.zip) · [Bestaande installatie bijwerken](#bijwerken-op-windows) · [Hulp bij problemen](#hulp-bij-problemen)

## Eco 2.0 voor lokale AI

Universe stemt de lokale wachtrij automatisch af op processorkernen, beschikbaar werkgeheugen en, waar Windows de meting levert, totale schijfactiviteit. Er lopen maximaal twee lokale opdrachten tegelijk. Vanaf 90% schijfactiviteit wacht een nieuwe modelstart 2,5 seconden en verwerkt de wachtrij één opdracht tegelijk. Deze meting zegt niets over de slijtage van een afzonderlijke SSD.

De ingebouwde modellen blijven bij voldoende ruimte 30, 90 of 180 seconden beschikbaar. Een nieuw verzoek krijgt een eigen context. Bij weinig vrij geheugen geeft Universe ongebruikte modellen vrij. Ollama ontvangt een passende bewaartijd per verzoek. Dit beheer blijft actief, ook als je Eco voor het aantal chatadviezen uitzet.

## Handmatige installatie vanuit de broncode op Windows

### 1. Installeer Node.js

Download [Node.js voor Windows](https://nodejs.org/en/download) en kies de **LTS-versie van 24 of hoger**. Open het installatiebestand en volg de standaardstappen. Heb je al Node.js? Open een nieuw opdrachtpromptvenster en typ `node -v`. Begint de uitkomst met `v24.` of hoger, dan kun je verder.

### 2. Pak de download uit

1. Download de ZIP via de knop bovenaan. Op GitHub kan dit ook via **Code → Download ZIP**.
2. Klik met rechts op de ZIP en kies **Alles uitpakken**. Kies een vaste map waarin je mag schrijven, bijvoorbeeld **Documenten → Universe**.
3. Open de uitgepakte map en ga eventueel nog één map dieper tot je **Start Universe.cmd** en **Bijwerken.cmd** naast elkaar ziet. Windows verbergt soms de uitgang `.cmd`.

### 3. Start Universe

Dubbelklik op **Start Universe.cmd**. De eerste keer wordt Electron gedownload. Laat het venster open tot de app verschijnt. Daarna kun je hetzelfde startbestand gebruiken zonder die download.

### 4. Kies je AI’s en lokale modellen

1. Vink één of meer diensten aan of kies **Alle vier kiezen**. Laat ze uit als je alleen lokaal wilt werken. De keuze schakelt diensten in. Aanmelden doe je daarna per account.
2. Kies bij de eerste start **Nu downloaden** of **Later**. De zes lokale modellen vragen samen ongeveer 19,4 GiB. Met **Later** sla je de download over. Je kunt later via **AI instellen** op elk moment de ontbrekende bestanden ophalen.
3. Klik op **Opslaan en verder**. Open de dienst die je wilt koppelen en volg de stappen hieronder. Kies na het aanmelden **Modellen vernieuwen** en daarna **Klaar**.

| Dienst               | Wat je in Universe doet                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT              | Installeer indien nodig de onderdelen voor Codex en kies **Aanmelden in de browser**. Je account moet toegang hebben tot Codex.                                                                                           |
| Google Gemini        | Open [Google AI Studio](https://aistudio.google.com/apikey). Gebruik een eigen project met gratis toegang zonder betaalde facturering. Plak je sleutel in het beveiligde veld en kies **Sleutel controleren en opslaan**. |
| GitHub Copilot       | Installeer zo nodig de onderdelen en rond de [GitHub-aanmelding](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/authenticate-copilot-cli) in je browser af.                                    |
| Claude               | Installeer [Claude Code](https://code.claude.com/docs/en/setup) zo nodig via WinGet en kies **Aanmelden bij Claude**. Een geschikte Claude-aanmelding is vereist.                                                         |
| OpenRouter of Ollama | Deze extra opties blijven beschikbaar onder **AI-netwerk → Koppelingen**.                                                                                                                                                 |

Via **AI instellen → Keuzes wijzigen** kun je diensten uitzetten. Dat verwijdert de bestaande aanmeldingen niet. Kijk bij **AI-netwerk → Team** welke modellen kunnen meewerken. De modellen die een dienst meldt, kunnen meer varianten omvatten dan je met je account of huidige tegoed kunt gebruiken.

### 5. Stel je eerste vraag

Klik op **Nieuwe chat** en vraag bijvoorbeeld welke drie onderdelen een eenvoudige website nodig heeft. Losse chats blijven bewaard op deze pc en maken geen projectmap aan. Je vindt ze terug via het gesprekkenoverzicht. Onder **AI-netwerk → Activiteit** zie je wie antwoordt.

Wil je bestanden laten aanpassen? Kies dan **Nieuw project**, geef het een naam en klik op **Project toevoegen**.

Kies onder **AI-netwerk → Team** je voorkeur. **Iedereen** kan meerdere modellen tegelijk gebruiken en verbruikt daardoor sneller tegoed. Voor korte vragen is **Slim** een goed begin. Kies **Alleen lezen** als je voorlopig alleen advies wilt. Met **Altijd aanpassen** kan een bewerkopdracht bestanden in je project en gekoppelde werkmappen veranderen.

### Extra onderdelen installeren

Ga naar **AI-netwerk → Koppelingen** en klik bij **GitHub Copilot** op **Installeren**. Die bundel bevat ook de onderdelen voor documenten, websitevergelijkingen en lokale GGUF-modellen. Aanmelden bij GitHub is alleen nodig voor Copilot zelf. Voeg voor GGUF de [modelbestanden](#modellen-koppelen) apart toe. De installatie kan enkele minuten duren. Laat Universe open.

## Bijwerken op Windows

### Vanuit de app

1. Klik links op **Updates** om de nieuwste versie te zoeken en meteen te installeren. Als er al een versie klaarstaat, heet de knop **Bijwerken**. De knop plant de installatie automatisch zodra je werk klaar is. In oudere versies kies je in het venster nog **Bijwerken en herstarten**.
2. Bij **Update wacht** kun je zien welk werk nog loopt. Laat de leerronde, opdrachten en synchronisatie afronden. Bewaar je conceptbericht of verstuur het eerst.
3. Je kunt een geplande update annuleren via **Geplande update annuleren**. Bij de overstap naar de desktopapp blijft het tabblad even open om concepten en voorkeuren over te dragen. Houd het open tot je de gegevens in de app ziet. Bewaar vóór deze eerste update niet-verzonden bestanden apart, want de oude versie ververst het tabblad. Gebruik dezelfde installatiemap en hetzelfde Windows-account. [Overstappen en teruggaan](docs/DESKTOP-PREVIEW.md).

### Met Bijwerken.cmd

Gebruik dit als de knop nog ontbreekt of de app meldt dat er nieuwe afhankelijkheden zijn. Gebruik je een ZIP van vóór v0.43.0? Vervang eerst [Bijwerken.cmd](https://raw.githubusercontent.com/NotSvenover/Agent-Universe-Public/main/Bijwerken.cmd) in de programmamap. De oude updater kent de nieuwe mappen nog niet.

1. Laat taken afronden en sluit de toepassing, inclusief het bijbehorende servervenster.
2. Dubbelklik op **Bijwerken.cmd** in de programmamap. Ontbreekt het bestand bij een oude installatie? [Sla Bijwerken.cmd op](https://raw.githubusercontent.com/NotSvenover/Agent-Universe-Public/main/Bijwerken.cmd) naast `Start Universe.cmd` via **Link opslaan als**. Controleer dat de naam niet eindigt op .txt.
3. Bevestig met **j** en Enter. Start na afloop de toepassing zoals gewoonlijk.

De updater vereist Node.js 24+ en internet. Hij gebruikt de openbare main-versie. Bij een Git-clone moet main schoon zijn en vooruit kunnen zonder samenvoegconflicten. Bij een ZIP-installatie worden afwijkende programmabestanden vervangen na een reservekopie in `%LOCALAPPDATA%\ClipverseUpdates`. Extra bestanden blijven staan. Controleer alleen de versie met `.\Bijwerken.cmd --check`.

**Opnieuw downloaden op dezelfde pc?** Gebruik bij voorkeur **Bijwerken.cmd** in je bestaande map. Als je toch opnieuw begint, pak de ZIP uit in een aparte map. Bewaar de oude map met **Projecten** en **providers/models** totdat je gecontroleerd hebt of alles nog bereikbaar is. Projectbestanden kunnen nog naar de oude locatie verwijzen. Een nieuwe download bevat alleen de programmabestanden.

## Hulp bij problemen

| Wat zie je?                               | Wat kun je doen?                                                                                                                                                                             |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Het zwarte venster verdwijnt meteen       | Open de uitgepakte map, typ `cmd` in de adresbalk en druk op Enter. Voer `node -v` uit. Installeer bij een ontbrekende of te oude versie Node.js 24 of hoger. Open daarna een nieuw venster. |
| De app opent niet                         | Voer vanuit de programmamap `node universe.cjs` uit in een opdrachtprompt. Als een lokaal adres verschijnt, open dat op dezelfde pc. Laat dit venster open.                                  |
| Universe opent, maar geeft geen antwoord  | Open **AI-netwerk → Overzicht**. Controleer of een dienst beschikbaar is en of je onder **Team** een passend model hebt geselecteerd. In **Lokaal** moet een model op de pc staan.           |
| Copilot kan het opgegeven pad niet vinden | Controleer of de uitgepakte map **providers** naast het startbestand staat. Kies onder **Koppelingen** bij GitHub Copilot eerst **Installeren** en daarna **Aanmelden**.                     |
| De updater stopt bij eigen wijzigingen    | Bewaar je wijzigingen en maak eerst een kopie. Bij een Git-installatie werkt de updater alleen op de hoofdbranch `main` wanneer deze zonder conflicten kan worden bijgewerkt.                |
| Op een tweede pc ontbreken mijn projecten | Meld de gewenste diensten daar apart aan. Lees [Werken op twee apparaten](#werken-op-twee-apparaten) voor de beschikbare synchronisatie.                                                     |

### Wat blijft op de pc?

Lokale modellen, verbruiksgegevens en accounts blijven op de oorspronkelijke computer. Voor de Clipverse-chat en code is er optionele apparaatsynchronisatie. Clone Clipverse apart om die studio te gebruiken. Gebruik op een gedeeld apparaat geen permanente aanmelding.
De visuele breinweergave gebruikt afgeronde coördinaten van de FreeSurfer fsaverage5 pial-oppervlakken uit Nilearn (https://github.com/nilearn/nilearn/tree/main/nilearn/datasets/data/fsaverage5). De verbindingen illustreren agentactiviteit.

## Brein en projectgeheugen

Sleep in **Brein** om te draaien en zoom met het muiswiel, de plus en min of twee vingers. Ieder lichtpunt opent een echte herinnering. Klik op een agent om zijn bijdragen te zien. Je kunt tussen vijf 3D-vormen wisselen. **Bekijk groei** speelt de tijdlijn af.

Nieuwe herinneringen lichten kort op. Klik op de melding of kies **Geheugen → Nieuw sinds openen**. De teller begint bij het openen van de pagina. Bij **Instellingen → Puntdikte** staat de standaard op 82%. De schuifregelaar onthoudt je keuze in de browser.

Een lokale Roblox-collectie verschijnt als eigen filter met bronvermelding. De verzameling uit [LihFolk Vault V2](https://github.com/lihfolk-cy/v2-vault) wordt apart bewaard in `%LOCALAPPDATA%\AgentUniverse\roblox-vault.json` en is niet inbegrepen bij de download. Bij een relevante vraag kan een kort fragment als context meegaan.

- **Geheugen** (Ctrl+K) doorzoekt de getoonde projecten. Met **Test geheugen** bekijk je lokaal welke extra context een korte vraag krijgt. De test verstuurt geen AI-aanvraag.
- **Onthouden** bewaart een feit, voorkeur, idee of afspraak. Je kunt in de projectchat ook `/onthoud De ondertiteling is wit met gele accenten` typen. Vastzetten geeft een fragment prioriteit.
- **+ foto** maakt een puntenwolk in je browser. Met **Onthouden** bewaar je een verkleinde foto met een eigen beschrijving. Alleen de beschrijving kan als tekst mee naar een model.
- **Levels** toont de ervaring van alle agents over gesprekken en leerrondes heen. Een uniek opgeslagen bronfragment geeft 2 XP, een afgeronde opdracht 10 XP per deelnemende agent, een bevestigde reparatie 15 XP, een geslaagde test 5 XP, hergebruik van een bron bij een afgeronde opdracht 5 XP en een goedkeuring 20 XP. Een goedkeuring telt één keer per resultaat en is intrekbaar. **Moet beter** sluit die bijdrage uit van extra projectcontext.
- De eerste levels beginnen bij 20, 80, 180 en 320 XP. Level n begint bij 20 × n² XP, zonder bovengrens. Ervaring geeft voorrang tussen passende specialisten binnen dezelfde taakgroep. Je modelkeuze en limieten blijven gelden.
- Universe berekent XP opnieuw uit je beschikbare geschiedenis, zonder extra geheugenpunten te maken. Verborgen bronnen of verwijderde opdrachten kunnen je score verlagen. Herhaalde tests met dezelfde identiteit tellen eenmaal binnen een project. Een oude testteller zonder afzonderlijke bewijzen levert geen XP op. Bij oude updatecontroles zonder auteur bepaalt het onderwerp de agent. Bij hergebruik telt een opgeslagen bronkoppeling met een afgeronde opdracht, geen oordeel over de inhoud van het antwoord.
- **Instellingen** regelt de beweging, labels, lijnen en het gebruik van extra geheugen per project. **Chat** opent het projectgesprek naast de kaart. **AI-netwerk** toont de modellen en het gemeten verbruik.

De kaart toont per afgerond eindantwoord maximaal drie korte kernpunten. Een lokale tekstfilter geeft voorrang aan concrete keuzes, oorzaken, oplossingen en instellingen. Vragen, losse tussenadviezen, dubbele punten en codeblokken worden gefilterd. De filter beoordeelt het waarheidsgehalte niet en kan informatie missen. Belangrijke punten kun je zelf vastzetten of toevoegen. De aparte projectchat bewaart de volledige gespreksgeschiedenis. De modellen krijgen context en worden niet opnieuw getraind. Bij vervolgvragen selecteert Universe lokaal met trefwoorden en synoniemen maximaal twee oudere fragmenten voor een korte vraag en maximaal vier voor een uitgebreide vraag. Selectie gebeurt binnen hetzelfde project. Een geselecteerd fragment kan met je prompt naar de ingestelde AI-dienst gaan. De bronknop onder het antwoord toont deze selectie. De telling geeft aan hoe vaak het fragment als context is geselecteerd. Dat zegt niet of het model het in zijn antwoord gebruikte.

Eigen notities, verkleinde afbeeldingen, beoordelingen en verwijzingen staan in `%LOCALAPPDATA%\AgentUniverse\brain-memory.json` op dit apparaat. Deze gegevens vallen buiten de optionele apparaatsynchronisatie. Deel dit bestand niet en bewaar hier geen geheimen. Een eigen notitie kun je verwijderen. **Uit het brein halen** verbergt een fragment en sluit het uit van de extra context. Het oorspronkelijke gesprek en de gewone recente chatgeschiedenis blijven bestaan. Terugzetten kan via **Geheugen → Verborgen**.

### Websiteontwerp en appcode

**Brein → Verbeteren → Websiteontwerp en appcode eerst** vergelijkt openbare pagina’s op 1440 en 390 pixels breed. Installeer Microsoft Edge en de hierboven beschreven extra onderdelen. De app zoekt nieuwe voorbeelden in [Awesome Selfhosted](https://github.com/awesome-selfhosted/awesome-selfhosted) en [React Native Apps](https://github.com/ReactNativeNews/React-Native-Apps). Per ronde probeert hij maximaal zes sites en drie appprojecten. Een bekeken bron komt na zeven dagen opnieuw in aanmerking.

De metingen gaan over de zichtbare pagina met scripts uit. Externe lettertypen en interactieve onderdelen kunnen hierdoor anders ogen of ontbreken. De stijlvergelijking gebruikt een aparte browser zonder jouw aanmelding. Alleen de laatste zes schermparen blijven tijdelijk in het werkgeheugen. Afmetingen, kleuren en bronverwijzingen kunnen in het gedeelde kennisgeheugen komen. Bij apps onderzoekt Universe een selectie openbare stijlbestanden. Het voert de gedownloade code nooit uit.

### Zelf verbeteren

1. Ga naar **Brein → Verbeteren**. Laat **Onderwerpen** leeg voor een brede ronde, of vul maximaal zes onderwerpen in, gescheiden door komma’s. Voorbeelden zijn `Roblox pathfinding, CSS Grid, React Native knoppen` of `leren coderen voor Roblox games en programmeren in het algemeen`. Bij die laatste zin wisselt Universe lessen over Roblox en algemeen programmeren af. Bronnen van de afgelopen 24 uur worden overgeslagen.
2. Gebruik alleen openbare trefwoorden. Universe vergelijkt ze met documentatie en openbare indexen van Roblox, MDN en React Native. Voor een algemeen onderwerp zonder passende documentatie kan de zoekterm naar Wikipedia gaan. Laat privégegevens en sleutels weg.
3. Kies 1 tot 120 minuten. Wil je het Codex-tegoed sparen? Vink **Deze ronde zonder Codex** aan. Klik op de startknop en daarna op **Volg in brein**. Bekijk de gecontroleerde, nieuwe en bijgewerkte bronnen. Een wijziging aan een bestaande bron telt niet als extra punt.
4. Met F5 open je dezelfde ronde opnieuw. Na volledig afsluiten hervat Universe bij de volgende start tot de oorspronkelijke eindtijd. Tijd dat de pc uitstaat telt mee. Met **Stoppen** beëindig je de ronde definitief. De ronde kan eerder klaar zijn als er geen nieuwe passende bronnen meer zijn.

Zonder opgegeven onderwerp kan de ronde na de vaste bronnen verder met nieuwe pagina’s uit de documentatie van Roblox, MDN en React Native. De beschikbare AI’s beoordelen openbare fragmenten binnen hun limieten. Modellen van dezelfde aanbieder wisselen per groep af. In **Lokaal** gebeurt de beoordeling op de pc. De documentatie wordt online opgehaald. Zonder geldige beoordeling werkt de lokale tekstfilter. Controleer belangrijke feiten via de bronlink.

**Deze ronde zonder Codex** sluit alle Codex-modellen voor de volledige ronde uit, ook bij hervatten. Het wijzigen van de teamkeuze of een nieuwe dag heft die uitsluiting niet op. Bij de lopende ronde zie je de aanroepen per aanbieder. De instelling verandert je gewone gesprekken niet.

**Volg in brein** laat alle gesprekken, geïmporteerde kennis en geleerde bronnen samen zien. De teller **in je brein** telt alle zichtbare kernpunten. **Deze ronde** laat zien hoeveel nieuwe punten de ronde heeft toegevoegd. Dit aantal is al in het totaal verwerkt zodra de punten verschijnen. Je kunt tijdens het leren op de nieuwe informatie zoeken en die in je chat gebruiken.

Bij een voorbereide overdracht van een aparte leerronde zonder Codex toont het gewone venster de voortgang ook live. Universe neemt de afgeronde ronde één keer over en bewaart een herstelpunt. Je kunt de ronde daarna terugdraaien. Bij tegenstrijdige lokale wijzigingen blijven de bestanden apart bewaard.

Het [dagbudget van Codex](#dagbudget-voor-codex) geldt ook hier. Met **Start zonder Codex** kunnen andere modellen doorgaan. **Start ronde met extra Codex** of **Extra Codex voor deze ronde** geeft eenmalig ruimte boven het dagbudget. De keuze blijft bij F5 behouden en vervalt bij het einde van de ronde, een volledige herstart of de dagwisseling. De accountreserve en de limieten van aanbieders blijven gelden.

Met **Zoekcode verbeteren en testen** maakt Universe lokaal specifieke zoekregels voor herkende begrippen. De generator gebruikt een vaste woordenlijst. De broninhoud wordt nooit uitgevoerd. Met **Vorige versie herstellen** draai je de nieuwste leerronde terug. Verberg onjuiste punten via het brein.

## Projectchat en bestanden

In **AI-netwerk → Team** bepaal je per project of Universe bestanden mag wijzigen. Met **Altijd aanpassen** kan de uitvoerder bij een bewerkopdracht bestanden lezen, aanmaken en wijzigen in het project en in de werkmappen die je zelf koppelt. Kies **Eerst vragen** voor bevestiging per wijzigingsopdracht of **Alleen lezen** voor advies. Alleen de uitvoerder schrijft. De andere modellen werken met dezelfde selectie uit het project. Lokale bewerkingen bewaren eerdere versies onder `%LOCALAPPDATA%\AgentUniverse\local-backups`.

Bij een onduidelijke opdracht stelt Universe maximaal drie gerichte vragen tegelijk. Met **Interview** kun je hier zelf om vragen. Voor een vervolgvraag kan het team de laatste drie gespreksrondes uit dat project tijdelijk teruglezen. Het brein selecteert kernpunten uit eindantwoorden en maximaal twee concrete bevindingen uit afgeronde tussenstappen. Een bevinding kan onjuist zijn. Controleer de bron of verwijder het punt. Gebruik **Onthouden** voor een belangrijke afspraak uit je vraag. Het zoekt ook op verwante termen, samengestelde woorden en kleine typefouten en geeft de nieuwste instelling voorrang. Alle deelnemers delen die selectie.

Gebruik + of sleep tekst, broncode, PDF, DOCX, XLSX of PPTX in de chat. Installeer voor documenten eerst de [extra onderdelen](#extra-onderdelen-installeren). De lezer verwerkt maximaal 16 MB en 100.000 tekens per document. Hij leest tekst, voert geen macro’s uit en gebruikt geen OCR. Stuur geen geheimen mee. De uitgelezen tekst blijft lokaal bij je bijlage. Het antwoord kan via de gekoppelde synchronisatie worden gedeeld tussen je eigen apparaten.

Interactieve CLI-sessies gebruiken workspace-write en never voor goedkeuringsvragen binnen die omgeving. Als een actie buiten de beschikbare rechten valt kan die mislukken. Windows en externe diensten bepalen hun eigen machtigingen.

## Lokaal gesprek

Klik op Gesprek om ook tijdens een lopende missie lokaal advies te krijgen. Dit losse gesprek kan geen bestanden wijzigen. Bij sluiten verdwijnt de gesprekstekst. Met Praat wordt één vraag opgenomen en beantwoord. Spraakherkenning kan via de browserdienst lopen. De optionele beltoon signaleert fouten of pauzes in een open venster en belt geen telefoonnummer.

## AI-netwerk

- **Iedereen** schakelt per projectvraag alle geselecteerde, inzetbare modellen in, ook bij korte vragen. Specialistische rollen kijken bijvoorbeeld naar haalbaarheid, ontwerp en fouten. De manager voegt het resultaat samen. Bij een bewerkopdracht verwerkt één uitvoerder de adviezen. Een rol is een taakverdeling binnen Universe. Meerdere varianten van één dienst kunnen hetzelfde tegoed delen.
- **Slim** gebruikt voor korte tekstvragen maximaal twee snelle adviseurs en één eindredacteur. Online adviseurs krijgen elk twaalf seconden. Bij grotere opdrachten werkt het hele team mee. Met **Eén AI** kies je één model. Met **Lokaal** blijft het modelwerk op deze pc. Bij een clouddienst kunnen de vraag, relevante eerdere berichten, geselecteerde bestanden, bijlagen en bijdragen van andere modellen die dienst bereiken. Deel geen geheime gegevens.
- **Activiteit** toont welke modellen bezig zijn, wat ze doorgeven en wie het antwoord afrondt. De tijdschatting gebruikt de duur van vergelijkbare opdrachten, het model, het aantal gelijktijdige taken en het tempo van de huidige opdracht. Handmatige pauzes en wachten op interviewantwoorden tellen niet mee. Bij weinig voorbeelden is de schatting grover.
- **Overzicht** voegt geregistreerd tokengebruik van Universe op deze pc per maand samen. Bij een ontbrekende meting staat een streepje. De maxima van de diensten hebben verschillende eenheden en tijdvakken. Bekijk de betreffende dienst voor de afzonderlijke grenzen.

### Dagbudget voor Codex

Universe telt de stijging van de accountbrede weekmeter op deze pc, ook wanneer een andere Codex-sessie de stijging veroorzaakte. Bij lokale middernacht en bij een nieuwe Codex-week deelt Universe het resterende weektegoed door het aantal kalenderdagen met nog beschikbare tijd. Bij een reset later op de dag telt die dag mee. Bij een reset precies om middernacht telt de nieuwe dag alleen mee voor de nieuwe week.

Met 70% over en drie dagen tot de reset krijg je 23,33 procentpunt voor vandaag. De daggrens blijft gedurende de dag gelijk. Verbruik van gisteren zit al in het resterende weektegoed. Universe beschermt het laatste procentpunt en stopt lopende Codex-stappen bij de daggrens, tenzij je voor die opdracht extra verbruik toestaat. Andere beschikbare modellen kunnen doorgaan voor zover de opdracht en de teamkeuze dit toelaten. Controleer bij onderbroken bewerkingen eerst de bestanden.

Kies **Alleen deze keer met Codex** om voor één opdracht extra verbruik toe te staan. Die keuze vervalt na de opdracht, bij een herstart of om lokale middernacht. De gewone tegoedreserve blijft gelden. Bij een reserve van 5% starten er bij 10% resterend geen nieuwe Codex-stappen en worden lopende stappen bij 5% gestopt. Een ontbrekende actuele weekmeting blokkeert Codex uit voorzorg.

Bij een late start zoekt Universe naar een eerdere, passende weekmeting van vandaag in lokale Codex-sessies. De dagteller bewaart alleen de meetgegevens in `%LOCALAPPDATA%\AgentUniverse\codex-day.json`. Ontbreekt het begin van de dag, dan vermeldt het overzicht het tijdstip van de eerste bruikbare meting. Bij een weekreset begint ook het dagbudget opnieuw. Alleen het verbruik sinds die weekreset telt dan mee. Afronding, vertraagde metingen en gebruik van Codex buiten Universe kunnen de grens laten overschrijden.

### Modellen koppelen

- **Google** gebruikt een sleutel uit een AI Studio-project zonder betaalde facturering. De ingestelde maxima zijn een lokaal profiel. Controleer de [limieten van je project](https://ai.google.dev/gemini-api/docs/rate-limits). De lokale telling ziet alleen aanvragen vanuit deze installatie. Ondersteuning en beschikbaarheid kunnen per model verschillen.
- **GitHub Copilot** toont Auto en eventuele varianten die de aangemelde dienst als kosteloos opgeeft. Vernieuw de status na het aanmelden. Verschillende rollen geven je geen extra accounttegoed.
- **OpenRouter** is optioneel. Onder **Koppelingen** kun je het [gratis aanbod](https://openrouter.ai/collections/free-models) controleren. Voor daadwerkelijk gebruik heb je een [eigen sleutel](https://openrouter.ai/settings/keys) nodig. Universe gebruikt uitsluitend gratis varianten met een prijsplafond van nul. Grok verschijnt alleen bij een passende gratis variant. Universe koopt geen tegoed. De [rechtstreekse Grok-API](https://docs.grok.com/developers/quickstart) gebruikt API-tegoed.
- **Claude** toont de versies die de geïnstalleerde CLI meldt. Kies in **AI instellen** welke modelreeksen mogen meewerken. Opus kan direct meewerken als het is ingeschakeld. Fable wordt overgeslagen bij automatische opdrachten en bij **Verbeteren**. Voor een afzonderlijke vraag open je **Claude → Eenmalige Fable-opdracht**. Controleer je tekst en de versie voordat je akkoord geeft. Dat akkoord is één keer geldig, maximaal 90 seconden. Lees meer over de [modelkeuze van Claude Code](https://code.claude.com/docs/en/model-config).
- **Lokale modellen** gebruiken geen cloudtegoed. Onder **AI instellen** kun je Qwen 3 4B, Gemma 3 4B, Qwen Coder 3B en 7B, Mistral 7B en DeepSeek R1 7B ophalen. Universe controleert bestandsgrootte en SHA-256. Bestaande bestanden met een afwijkende inhoud blijven staan. Controleer die zelf voordat je opnieuw probeert. De bestanden staan in `providers/models`. De modelpagina’s en voorwaarden staan bij **Bekijk de zes modellen**.

## Roblox Studio

1. Open je wereld in Studio en zet de [MCP-server van Studio](https://create.roblox.com/docs/studio/mcp) aan via **Assistant → … → Manage MCP Servers → Enable Studio as MCP server**.
2. Open een losse chat of een projectgesprek in Universe. Klik op **Studio → Verbinden**. Met één open wereld gaat dit automatisch. Bij meerdere vensters kies je de juiste wereld. Boven het tekstvak zie je waar je werkt.
3. Typ je opdracht in hetzelfde tekstvak. Probeer eerst _Welke objecten staan in Workspace?_ en daarna in een testwereld _Bouw een blauw platform van 12 bij 1 bij 8 op positie 2, 6, 1._ Met **Ontkoppelen** maak je van dit gesprek weer een gewone chat.

Universe gebruikt je normale teamkeuze en verbruikslimieten. Online AI’s kunnen relevante namen, spelgegevens en de betrokken scripts ontvangen. Kies vooraf **Lokaal** als je de verwerking op je pc wilt houden. De verbinding geldt voor één gesprek en blijft bij F5 behouden. Verbind opnieuw na het herstarten van de server.

**Direct uitvoeren** staat bij een nieuwe installatie uit. Open **Studio** om de stand voor deze pc te kiezen. Bij een gekoppeld gesprek vind je de instelling ook naast de naam van de wereld.

- **Voorbeeld** toont code en scriptwijzigingen vóór uitvoering. Je hebt 90 seconden om de stap te accepteren of te weigeren. Bij een eenvoudig, expliciet bouwverzoek kan Universe zelf onderdelen plaatsen.
- **Direct** laat Universe ook gamescripts aanpassen en door een model geschreven Luau uitvoeren in de gekoppelde wereld. Die code kan bestaande inhoud veranderen of verwijderen. Bewaar een kopie van belangrijk werk. Wil je één wijziging vooraf bekijken, schrijf dan bijvoorbeeld _Bouw de brug pas na mijn akkoord_.
- Bij een gewone vraag blijft Studio ongewijzigd. Een bouwopdracht kan uit meerdere stappen bestaan. In de chat zie je per stap wat Studio teruggaf en welke controle volgde. Na een onderbreking kun je de wereld controleren. Universe probeert een onzekere schrijfactie niet vanzelf opnieuw. Voor een speltest zie je per ronde een apart verslag.

Geef scripts aan met het pad uit de Studio-verkenner, bijvoorbeeld `ServerScriptService.Demo`. Een voorstel met een bestandspad zoals `ServerScriptService/Demo.lua` stuurt Universe ter correctie terug naar het model. Bij een gerichte scriptbewerking controleert Universe de bestaande tekst en leest het waar mogelijk het hele script terug.

### Zelf testen en herstellen

Schakel **Direct uitvoeren** in en laat **Testen en herstellen** aan. Bij scriptwijzigingen kan Universe nu een lokale Play-sessie starten, je speler en de uitvoer controleren en de betrokken scripts herstellen. Je kunt ook zelf een proef starten in de gekoppelde chat.

- _Test de sprintknop in SprintClient en herstel wat niet werkt._ Universe kiest controles uit de opdracht en de scripts. Het kan bijvoorbeeld kijken of een knop verschijnt en bij geschikte spelbesturing de reactie van de server meten.
- _Test de sprintknop in SprintClient._ Universe test zonder het script te wijzigen.
- _Maak een springplatform zonder Play._ Universe slaat de automatische speeltest over.

Als een opdracht vastloopt op een ontbrekend object (`attempt to index nil`), leest Universe bij **Direct uitvoeren** en **Testen en herstellen** de spelmappen opnieuw. Het geeft het model het regelnummer, een kort codefragment en de nieuwe paden. Het mag binnen de bestaande staplimiet hoogstens twee gerichte aanvullingen proberen en controleert de nieuwe paden. Een opdracht voor één wijziging of handmatige goedkeuring houdt die beperking. Bij een onvolledig overzicht, wisseling van wereld of verbindingsfout stopt het herstel. Eerdere wijzigingen kunnen dan al in Studio staan.

Open **Play** in de chat om te zien wat precies is getest. Een opstarttest zegt alleen dat de speler en het scherm laden en welke scriptfouten Studio rapporteert. Controleer aanraakbediening, meerdere spelers en andere niet geteste situaties apart. Een al gestarte Play-sessie blijft van jou.

Na een mislukte controle kan Universe maximaal drie reparaties proberen met dezelfde tests. Het werkt met maximaal zes ondubbelzinnige scriptpaden per keer. Bij een onderbreking of tussentijdse wijziging stopt de reparatie. Leidt een voltooide reparatie tot meer fouten of nieuwe scriptfouten, dan kan Universe de vorige, beter geteste stand binnen dezelfde opdracht terugzetten en opnieuw testen. De oorspronkelijke scripts van de reparatieronde staan lokaal onder `%LOCALAPPDATA%\AgentUniverse\studio-backups`. Het verslag bewaart de uitslagen. Er wordt niets naar Roblox gepubliceerd.

**Optionele extra controle op Windows**. Universe kan vóór elke reparatie alle betrokken scripts lokaal op syntaxis controleren. Gebruik hiervoor alleen `luau-compile.exe` uit `luau-windows.zip` van [Luau 0.751](https://github.com/luau-lang/luau/releases/tag/0.751). Zet het bestand in `%LOCALAPPDATA%\AgentUniverse\tools\luau\0.751\`. Universe controleert de hash en voert alleen de compilatiestap uit. Zonder deze extra tool blijven de Play-tests werken.

Wisselt Universe tijdens een bouwstap van model, dan krijgt de opvolger de al gelezen fragmenten met hun objectpad. Deze kopie bestaat alleen tijdens het kiezen van de volgende actie. Een bewerking begint daarna met de actuele situatie. Bij gekoppelde online modellen kunnen de relevante fragmenten zoals gebruikelijk naar die aanbieders gaan.

De adviseurs hebben bij een bewerkopdracht samen 12 seconden met een online uitvoerder of 24 seconden met een lokale uitvoerder. Uitvoeren en controleren kosten extra tijd. Universe geeft de uitvoerder na elke actie de resterende ruimte door. Na de laatste toegestane actie kan de uitvoerder nog een verslag geven als er modelaanroepen over zijn. Per Studio-bericht zijn er maximaal 12 uitvoerstappen en 32 modelaanroepen voor de uitvoerder. Daarna blijven de stappen zichtbaar en kun je gericht verdergaan. De beschikbaarheid en limieten van de gekozen AI’s blijven gelden.

In **Brein** zie je de huidige stap en de actieve rollen. Een draaiende ring markeert de agent die werkt. Stippellijnen verbinden gelijktijdige bijdragen en lichtsporen tonen de overdracht aan de agent die antwoordt. Een agent zonder eigen kennispunten krijgt tijdelijk een icoon.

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

Het [openbare netwerk](https://github.com/NotSvenover/Agent-Universe-Public/network) laat zien hoe functies en hun onderdelen worden samengevoegd. Werk per functie vanuit `development`, maak daar zo nodig kleinere branches voor en voeg deze met `git merge --no-ff` terug. Test de combinatie op `development` met `node --test "tests/*.test.cjs"` en controleer de wijzigingen met `git diff --check main..development`. Neem de geteste versie daarna op in `main`. Publiceer alleen de bedoelde codebranches. Houd de synchronisatiebranch privé.

[Bekijk alle codebranches](https://github.com/NotSvenover/Agent-Universe-Public/branches/all). [GitHub Network](https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/understanding-connections-between-repositories) toont maximaal 100 recent gepushte branches. Het [overzicht van de vertakkingen](docs/BRANCHES.md) laat zien hoe de onderdelen van de update samenkomen en hoe je de geschiedenis zelf bekijkt.

[Bekijk de wijzigingen](https://github.com/NotSvenover/Agent-Universe-Public/commits/main/) per commit. [Traffic](https://github.com/NotSvenover/Agent-Universe-Public/graphs/traffic) toont bezoeken en clones voor beheerders.

### Meedoen

Lees de [bijdragegids](docs/CONTRIBUTING.md) en de [gedragscode](docs/CODE_OF_CONDUCT.md). Je kunt een [probleem melden of een functie voorstellen](https://github.com/NotSvenover/Agent-Universe-Public/issues/new/choose). Voor een kwetsbaarheid volg je de [veiligheidsprocedure](docs/SECURITY.md). De [toegankelijkheidsverklaring](docs/ACCESSIBILITY.md) beschrijft de bediening en bekende beperkingen.

### Clipverse ophalen vanuit Universe

Open AI-netwerk → Pc en laptop → Clipverse ophalen of bijwerken. Universe gebruikt Git voor Windows om de privérepo op main te klonen en registreert de map als project. Rond de GitHub-aanmelding af als Git daarom vraagt. Open na de eerste download de projectmap via Agents en volg de README van Clipverse voor de installatie van de videobibliotheken.

Sluit de studio voor een update. Bij een afwijkende branch, lokale wijzigingen, eigen commits of lopend projectwerk stopt de update. Gebruik GitHub Desktop om wijzigingen te controleren en te pushen. De knop haalt alleen code op. Voor het gesprek kun je een leesbare tekstkopie downloaden. Die kopie is privé en wordt niet automatisch geïmporteerd.
