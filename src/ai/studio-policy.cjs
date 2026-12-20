// Routing and verdicts are restricted to the eligible models and supplied evidence.
function rank(models, complex) {
  const score = (m) => {
    if (m.includes('gpt-6.3-astra')) return 1;
    if (m.includes('Opus')) return 2;
    if (m.includes('Sonnet')) return 3;
    if (m.includes('gpt-')) return 4;
    if (m.includes('Gemini 4 Hydrogen')) return 5;
    if (m.includes('GitHub Copilot')) return 6;
    if (m.includes('Lite')) return 8;
    if (m.includes('Gemini')) return 7;
    return 99;
  };
  return complex ? models.slice().sort((a, b) => score(a) - score(b)) : models;
}
function needsImage(task) {
  const visual = /\b(city|wereld|visueel|visual|gebouw|asset|building|buildings|model|models|modellen|scenery|decor|gamewereld|terrain|landschap|town|design|styling|lobby|tycoon|stad|assets|world|map|game|decoratie|gebouwen|roblox|studio|luau|material|materials|pbr|lighting|atmosphere|particle|tween|optimization|multiplayer|datastore|progress|balanc|level|environment|mesh|texture|light|network|server|client|architecture|tycoon|progression|data|storage)\b/i;
  const exclude = /^\b(alleen script|script only)\b/i;
  return (visual.test(task) || /\b(?:robloxstudio|tycoons?(?:spel|game|systeem|systemen|system|systems)?)\b/i.test(task) || environmentChecks(task).length > 0) && !exclude.test(task);
}
function complete(e) {
  const open = (e.open || '').toString().toLowerCase().trim();
  return (
    e.actions > 0 &&
    e.goalsMet === true &&
    (['geen', 'none', 'n.v.t.'].includes(open) || !e.open) &&
    (!e.visual || e.imagePass === true) &&
    (!e.gameplay || e.played === true)
  );
}
function environmentChecks(task) {
  const checks = [];
  if (/\b(?:camera(?:s|systemen|systeem|systems?|shake|beweging|besturing|subject|offset)?|currentcamera|cameratype|fieldofview|fov)\b/i.test(task))
    checks.push('Camerasystemen: inspecteer de bestaande camerabesturing en de gewenste beeldstijl. Gebruik op de client Workspace.CurrentCamera en kies een passende CameraType. Gebruik TweenService waar passend voor CFrame of FieldOfView. Voorkom concurrerende updates en herstel de oorspronkelijke camera na afloop. Lees de instellingen terug en test in Play beweging, onderbreking, respawn en herstel van het beeld. Meet bij een stilstaand doel na de overgang de positie- en rotatieafwijking van CFrame over meerdere frames. Controleer per gemeten afwijking math.abs(delta) < 0.001 en meld de grootste afwijking.');
  if (/\b(?:sound(?:s|design|service|group|effects?)?|audio|geluid(?:en|sontwerp|seffecten|seffect)?|muziek|sfx|rolloff(?:min|max)distance|timeposition)\b/i.test(task))
    checks.push('Geluidsontwerp: inspecteer bestaande geluidsbronnen en SoundGroups. Gebruik originele of aantoonbaar toegestane audio. Plaats ruimtelijk geluid in een Attachment of BasePart en stem RollOffMinDistance, RollOffMaxDistance en volume af op de omgeving. Lees de instellingen terug. Test in Play dichtbij en veraf, herhaald activeren, stoppen en ongewenste overlapping. Controleer tijdens het afspelen Sound.IsPlaying == true en meet op twee opeenvolgende tijdstippen of Sound.TimePosition vooruitgaat buiten een lusovergang. Controleer na stoppen dat Sound.IsPlaying == false. Een afbeelding bewijst geen hoorbaar resultaat.');
  if (/\b(?:ui|gui|hud|user[\s-]*interfaces?|gebruikers[- ]?interfaces?|interface(?:s)?|screengui|playergui|knoppen|menu(?:s)?|absolutesize|absoluteposition|uiscale|uilistlayout|uigridlayout)\b/i.test(task))
    checks.push('Gebruikersinterfaces: inspecteer bestaande ScreenGui-elementen, bediening en visuele stijl. Gebruik passende layouts, schaalwaarden en AutomaticSize voor inhoud die moet meegroeien. Lees de werkelijke posities en afmetingen terug. Test in Play de knoppen, toestandswisselingen en lange teksten op verschillende schermformaten. Meet AbsoluteSize voor en na een schermwijziging zodra de layout is bijgewerkt. Controleer voor zichtbare bediening AbsoluteSize.X > 0 en AbsoluteSize.Y > 0 en vergelijk de afmetingen met de bedoelde schaalregels. Controleer Studio-beelden op leesbaarheid, overlap en afgesneden inhoud.');
  if (/\b(?:mobile(?:optimi[sz]ation)?|mobiel(?:e)?|mobieloptimalisatie|mobieleoptimalisatie|smartphones?|telefoons?|tablets?|touch(?:enabled|screen|controls?)?|aanraakbediening|aanraakscherm|aanraakbesturing)\b/i.test(task))
    checks.push('Mobiele optimalisatie: inspecteer invoer, schermindeling en prestatiekosten. Controleer UserInputService.TouchEnabled, behoud toetsenbord- en muisbediening en ondersteun wisselende invoer. Houd aanraakdoelen ruim genoeg, bij voorkeur groter dan 44 × 44 schermpunten, en respecteer veilige schermranden. Lees de werkelijke afmetingen terug. Test in Play op telefoon- en tabletformaten de aanraakbediening, schermrotatie, bereikbaarheid en frametijd. Controleer op een aanraakapparaat zonder gamepad UserInputService.TouchEnabled == true en UserInputService.GamepadEnabled == false. Test ook wisselen tussen aanraking en een aangesloten gamepad zonder de aanraakbediening uit te schakelen. Meld ontbrekende apparaattests expliciet.');
  if (/\b(?:level[- ]?(?:design|ontwerp|indeling)|levelontwerpen|niveauontwerp|parcoursontwerp|map[- ]?design)\b/i.test(task))
    checks.push('Levelontwerp: inspecteer de bestaande spawnpunten, routes, checkpoints en doelen. Plan de volgorde van uitdagingen, herkenbare oriëntatiepunten en veilige herstelplekken. Lees posities, afmetingen en botsingseigenschappen terug. Test in Play met een spelerspersonage de volledige route van spawn tot einddoel, sprongen, alternatieve routes en herstel na een val. Controleer op blokkades, onbedoelde afkortingen en onbereikbare checkpoints.');
  if (/\b(?:environment[- ]?design|omgevingsontwerp|omgeving[- ]?ontwerpen|wereldontwerp|wereldindeling|omgevingsdesign|ontwerp (?:de |een )?(?:spel)?omgeving)\b/i.test(task))
    checks.push('Omgevingsontwerp: inspecteer de bestaande wereld, spelersroutes en gevraagde beeldstijl. Plan zones, zichtlijnen, herkenningspunten en de verhouding tussen voorgrond, middengrond en achtergrond. Hergebruik passende originele of aantoonbaar gelicentieerde objecten. Lees plaatsing, schaal en botsingseigenschappen terug. Vergelijk Studio-beelden vanuit de spawn en belangrijke spelersposities met de gevraagde stijl en controleer op verborgen doelen, zwevende objecten, overlap en geblokkeerde doorgangen.');
  if (/\b(?:3d[- ]?(?:modell?ing|modelleren|modellering|modelbouw|modellen|model)|professioneel modelleren|professionele modellering|modelleer (?:een |het )?3d[- ]?model)\b/i.test(task))
    checks.push('Professionele 3D-modellering: inspecteer bestaande modellen en bepaal referentiematen, silhouet en detailniveau voor de gevraagde stijl. Gebruik eigen werk of controleer de licentie en herkomst van beschikbare modellen. Controleer waar de brongeometrie beschikbaar is topologie, normalen, UV-indeling en driehoekaantal. Controleer in Studio schaal, oriëntatie, draaipunt, aansluitingen en botsingsvorm. Lees de werkelijke objectpaden, afmetingen en pivots terug en vergelijk het model vanuit meerdere hoeken met de referentie. Meld welke geometrie of prestatiegegevens niet controleerbaar zijn.');
  if (/\b(?:mesh(?:es|parts?)?|specialmesh|meshids?|material(?:s|en|variants?|service)?|materiaal(?:keuze|gebruik)?|oppervlaktematerialen)\b/i.test(task))
    checks.push('Meshes en materialen: inspecteer bestaande MeshParts, MeshId, afmetingen, oriëntatie, Material en MaterialVariant. Kies originele of aantoonbaar gelicentieerde modellen. Controleer schaal, uitlijning, zichtbare naden en passende CollisionFidelity. Lees de gewijzigde instanties en eigenschappen terug en vergelijk het Studio-beeld met de gevraagde stijl. Meld ontbrekende of niet geladen modellen.');
  if (/\b(?:pbr(?:[- ]?(?:textures?|texturen|textuur|materialen))?|textures?|texturen|textuur|surfaceappearance|colormap|normalmap|roughnessmap|metalnessmap|kleurkaart|normaalkaart|ruwheidskaart|metaalkaart)\b/i.test(task))
    checks.push('PBR-texturen: inspecteer de bestaande SurfaceAppearance of MaterialVariant en de UV-indeling. Controleer voor de gevraagde kanalen ColorMap, NormalMap, RoughnessMap en MetalnessMap afzonderlijk op passende, toegankelijke en gelicentieerde bronnen. Lees de toegepaste kaartverwijzingen terug. Controleer in Studio onder passend licht op ontbrekende texturen, vervorming, naden en onjuiste glans. Verzin geen asset-ID’s en meld onbevestigde laadstatus.');
  if (/\b(?:lighting|lights?|verlichting|belichting|licht(?:en|bron(?:nen)?|inval|sterkte)?|pointlight|spotlight|surfacelight|brightness|clocktime|ambient|outdoorambient|globalshadows|schaduw(?:en)?)\b/i.test(task))
    checks.push('Verlichting: inspecteer Lighting en bestaande lichtbronnen. Stem Brightness, ClockTime, Ambient, OutdoorAmbient en GlobalShadows en waar relevant Range en Shadows af op de gevraagde stijl. Behoud ongevraagde instellingen. Lees gewijzigde waarden terug en controleer in het Studio-beeld zichtbaarheid, contrast, schaduwen en overbelichting vanuit de relevante spelerspositie.');
  if (/\b(?:atmosphere|atmosfeer|atmosferisch(?:e)?|sfeer|mist|nevel|fog|haze|glare|luchtperspectief)\b/i.test(task))
    checks.push('Atmosfeer: inspecteer de bestaande Atmosphere in Lighting en relevante mistinstellingen. Hergebruik het passende object en voorkom duplicaten. Stem Density, Offset, Color, Decay, Glare en Haze af op de gevraagde stijl. Lees gewijzigde waarden en het aantal Atmosphere-objecten terug. Controleer op het Studio-beeld dieptewerking, horizon, zichtafstand en herkenbaarheid van belangrijke speelobjecten.');
  if (/\b(?:terrain|terrein|terreinbewerking|landschap|voxels?|fillblock|fillball|readvoxels|writevoxels|fillregion|fillcylinder|replacematerial)\b/i.test(task))
    checks.push('Terrain: inspecteer Workspace.Terrain en de bestaande materialen en hoogtes. Beperk voxelwijzigingen tot het gevraagde gebied. Lees met ReadVoxels materiaal en bezetting terug en controleer overgangsranden, begaanbaarheid en behoud van omliggend terrein.');
  if (/\b(?:particles?|particle\s*effects?|particle\s*emitters?|deeltjes|deeltjeseffect(?:en)?|partikeleffect(?:en)?|partikels?|vfx)\b/i.test(task))
    checks.push('Deeltjeseffecten: controleer de positie van Attachment en ParticleEmitter, gebruik passende Rate, Lifetime en Speed en begrens het aantal actieve deeltjes. Test in Play het activeren, zichtbaar worden, stoppen en uitdoven van het effect en controleer opruiming bij herhaling.');
  if (/\b(?:character\s*animations?|personageanimaties?|karakteranimaties?|spelersanimaties?|animaties?|animations?|animator|animationtracks?|r6|r15)\b/i.test(task))
    checks.push('Personageanimatie: inspecteer de bestaande rig en Animator, controleer R6- of R15-compatibiliteit en gebruik uitsluitend eigen of toegestane animaties. Laad via Animator:LoadAnimation en stem prioriteit en overgangen af op bestaande tracks. Test in Play starten, afspelen, stoppen en herstarten zonder conflicterende AnimationTracks.');
  if (/\b(?:tweenservice|tweeninfo|tweens?|tweening|tweenen)\b/i.test(task))
    checks.push('TweenService: controleer de beginwaarden en doelwaarden van ondersteunde eigenschappen. Gebruik TweenInfo en TweenService:Create met passende duur en easing. Voorkom concurrerende tweens op dezelfde eigenschap. Test in Play tussenwaarden, eindwaarden, annuleren en opnieuw starten en onderscheid Completed van Cancelled via PlaybackState.');
  return checks;
}
function developmentGuide(task) {
  const guide = baseDevelopmentGuide(task);
  const checks = environmentChecks(task);
  if (/\b(?:player[- ]?retention|retention|spelers?retentie|spelers?behoud|retentie|terugkerende spelers|spelers behouden)\b/i.test(task))
    checks.unshift('Spelersbehoud: inspecteer de eerste speelsessie, het eerste haalbare doel, afhaakmomenten en de reden om terug te keren. Plan begrijpelijke introductie, betekenisvolle keuzes en vrijwillige vervolgdoelen. Test in Play met geïsoleerde testgegevens een nieuwe speler, onderbreking en terugkeer. Controleer herstel van voortgang, eenmalige beloningen en het volgende doel. Vergelijk waar beschikbaar de terugkeer na één en zeven dagen per instroomgroep met de uitgangsmeting. Meld ontbrekende meetgegevens en claim geen verbeterde retentie op basis van een Play-test.');
  if (!checks.length) return guide;
  return [guide, ...checks, 'Controleer elk gevraagd onderdeel afzonderlijk met teruggelezen wijzigingen en toepasselijke testresultaten. Vergelijk beschikbaar Studio-beeld met de gevraagde stijl. Meld ontbrekend bewijs en herstel vastgestelde afwijkingen binnen de toegestane opdracht.'].filter(Boolean).join('\n');
}
function baseDevelopmentGuide(task) {
  const multiplayer = /\b(?:multiplayer|netwerk(?:verkeer|code|communicatie)?|networking|remoteevents?|remotefunctions?|replicatie|replication)\b/i.test(task);
  const datastore = /\b(?:datastores?(?:service)?|gegevensopslag|spelersgegevens|spelersdata|opslagsysteem|updateasync|savegame|voortgang opslaan)\b/i.test(task);
  const progression = /\b(?:progression|progressie|spelprogressie|spelvoortgang|voortgang|ervaringspunten|xp|leveling|levelsystemen|levelsysteem|ontgrendelingen|unlocks?|rebirths?)\b/i.test(task);
  const balancing = /\b(?:balancing|balance|spelbalans|gamebalans|balanceren|balans|moeilijkheidsgraad|beloningscurve|prijscurve|spelbalancering)\b/i.test(task);
  const tycoon = /\btycoons?(?:spel|game|systeem|systemen|system|systems)?\b/i.test(task);
  const architecture = multiplayer || datastore || progression || balancing || tycoon || /\b(?:architectuur|architecture|spelarchitectuur|gamearchitectuur|gamearchitecture|gameplay|game|spel|modulescripts?|serverarchitectuur|clientarchitectuur)\b/i.test(task);
  const luau = architecture || /\b(?:luau|lua|scripts?|localscripts?|serverscripts?|luaucode|luauprogrammering|programmeren|programming)\b/i.test(task);
  const studio = luau || /\b(?:roblox|robloxstudio|studio|workspace|explorer|serverscriptservice|replicatedstorage|starterplayerscripts)\b/i.test(task);
  if (!studio) return '';
  return [
    multiplayer && 'Multiplayer en netwerkverkeer: laat de server beslissen over spelstatus en beloningen. Controleer bij RemoteEvent en RemoteFunction de afzender, typen, grenzen, eigendom en aanvraagfrequentie. Vertrouw geen door de client opgegeven saldo. Test met twee spelers, ongeldige invoer, dubbele aanvragen en verbreking van de verbinding. Controleer dat spelers elkaars gegevens niet kunnen wijzigen.',
    datastore && 'DataStore en gegevensopslag: gebruik DataStoreService uitsluitend op de server, met sleutels per UserId en een versie voor het gegevensschema. Gebruik pcall en UpdateAsync met een herhaalbare transformatie zonder neveneffecten. Respecteer het aanvraagbudget en beperk herstelpogingen met oplopende wachttijd. Overschrijf bij een mislukte laadactie nooit bestaande gegevens met standaardwaarden. Controleer periodiek opslaan, PlayerRemoving en BindToClose. Test laden, opnieuw verbinden, gelijktijdige wijzigingen en opslagfouten met geïsoleerde testgegevens. Wijzig geen productiegegevens of toegangsinstellingen.',
    progression && 'Spelprogressie: bepaal op de server de vereiste ervaringspunten, niveaudrempels, ontgrendelingen en beloningen vanuit één configuratie. Verwerk meerdere niveaus per toekenning, behoud resterende XP en voorkom dubbele beloningen. Test vlak onder, precies op en boven een drempel, meerdere niveaus tegelijk, het maximum en herstel na opnieuw verbinden.',
    balancing && 'Spelbalans: vergelijk inkomsten, kosten, beloningen en moeilijkheid per speelfase. Bereken de benodigde speeltijd per aankoop en controleer de groei van prijzen en opbrengsten. Simuleer beginnende, gemiddelde en gevorderde spelers met reproduceerbare invoer. Controleer op onbereikbare upgrades, onbeperkte winst en negatieve saldi. Vergelijk gemeten uitkomsten met de gevraagde doelen en vermeld ontbrekende meetgegevens.' ,
    'Roblox Studio: inspecteer eerst de bestaande wereld en relevante objectpaden. Leg vóór de wijziging per betrokken object het volledige pad, de klasse en relevante eigenschappen vast. Behoud werkende onderdelen. Bepaal de gevraagde stijl en gebruik bij voorkeur originele modellen of modellen met een passende licentie. Controleer beschikbare modellen op ongewenste scripts. Lees wijzigingen terug. Vraag na de wijziging dezelfde paden, klassen en eigenschappen terug, vergelijk met de uitgangssituatie en controleer op duplicaten en vergelijk beschikbare Studio-beelden met het doel.',
    luau && 'Luau: lees bestaande scripts vóór aanpassing. Gebruik lokale variabelen, duidelijke typen en geldige Roblox-API’s. Controleer syntax, ontbrekende objecten en foutpaden. Lees de opgeslagen broncode terug en vergelijk die met de bedoelde wijziging. Test het gewijzigde gedrag in Play wanneer beschikbaar met geldige invoer, een grenswaarde en ongeldige invoer. Vergelijk verwachte en werkelijke uitkomsten en controleer de uitvoer op runtimefouten.',
    architecture && 'Spelarchitectuur: plan verantwoordelijkheden vóór implementatie. Houd gezaghebbende spelregels op de server, presentatie op de client en herbruikbare logica in ModuleScripts. Breng afhankelijkheden en de initialisatievolgorde in kaart. Houd serverlogica in ServerScriptService en plaats alleen gedeelde code in ReplicatedStorage. Controleer op circulaire afhankelijkheden. Valideer clientverzoeken op de server en ruim verbindingen op bij vertrek. Test opnieuw initialiseren en opnieuw verbinden zonder dubbele verbindingen of dubbele verwerking.',
    tycoon && 'Tycoon: controleer perceeleigendom, saldo, prijs en ontgrendelvoorwaarden op de server. Bepaal de prijs uit de serverconfiguratie. Verwerk aankopen zonder dubbele afschrijving of dubbele beloning. Test claimen door twee spelers, onvoldoende saldo, herhaalde aankoop, inkomsten en vrijgave bij vertrek. Controleer bij gelijktijdige claims dat precies één eigenaar overblijft. Test met saldo net onder en precies op de prijs. Vergelijk voor en na elke aankoop het saldo en de ontgrendelingen. Een geweigerde aankoop mag niets wijzigen. Controleer dat inkomsten na vrijgave stoppen en een nieuwe eigenaar geen saldo van de vorige eigenaar ontvangt.',
    'Pas alleen relevante stappen binnen de opdracht en bestaande bevoegdheden toe. Herstel vastgestelde fouten binnen die grenzen en controleer opnieuw. Meld ontbrekend bewijs. Alleen scripts of een geslaagde opstarttest bewijzen geen compleet spel.',
  ].filter(Boolean).join('\n');
}
module.exports = { rank, needsImage, complete, developmentGuide };
