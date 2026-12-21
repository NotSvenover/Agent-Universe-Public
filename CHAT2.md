# Universe Chat 2.0 • ontwikkelversie
Basis 95e24a8. De automatische proef blijft apart bewaard. Geen migratie op het actieve profiel.
1. Controleer gesprek en projectgrenzen. Een vertakking bevat alleen tekst tot het gekozen bericht, zonder werkmap, rechten of extra XP. Archiveren en vastzetten zijn omkeerbaar.
2. Bouw de gesprekkenlijst, gerichte zoekactie, concepten, bewerken, opnieuw vragen en feedback. Test op echte invoer en controleer bij wisselen van gesprek.
3. Ontwerp de leesweergave, compacte activiteit en invoerbalk. Test onveilige links, broncode en smalle vensters.
4. Controleer op desktop naast de bestaande versie. Voer de regressies uit en leg resterend werk vast. Publicatie na beoordeling.
De 264 oorspronkelijke deeleisen zijn leidend. De teller van de oude automatische opdracht wordt niet aangepast.

## Preview testen
Open Chat 2 Preview.cmd. Deze versie gebruikt een eigen profiel in %LOCALAPPDATA%\UniverseChat2Preview. De titelbalk vermeldt Universe Chat 2.0 Preview.
Probeer een gesprek naast het brein, sleep de scheiding, open de volledige chat, wissel tussen twee concepten en vertak een eerder antwoord.

## Controle
- De desktopproef met voorbeeldberichten controleert zoeken, weergave van code, concepten, activiteit en geschiedenis op drie vensterbreedtes. Een eerdere afsluiting overschreed de time-out. De herhaling slaagde.
- Op een profielkopie kwamen 124 opdrachtrecords en 3634 geheugenpunten terug.
- Bij 400 testberichten daalde de mediane rendertijd in de lokale proef van 134,1 naar 32,1 ms door oudere berichten op aanvraag te laden.
- Afzonderlijk te beoordelen zijn onder meer echte externe modelgesprekken, streaming buiten Ollama, het bijsturen van een actieve bewerking en de volledige Studio-koppeling. Een geslaagde regressietest bewijst niet automatisch een complete producteis.
