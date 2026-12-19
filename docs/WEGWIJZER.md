# Waar pas ik Universe aan?

Open de map met **Start Universe.cmd** in je editor. In VS Code kun je met **Ctrl+P** direct een bestand openen. Gebruik daarna **Ctrl+F** om een functie of instelling te vinden.

## Veelgebruikte aanpassingen

| Ik wil iets wijzigen aan              | Bestand                                                                                                                      | Zoek naar                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| De kleuren van de agents              | [ui/brain/memory.js](../ui/brain/memory.js)                                                                                  | `const colours`                                  |
| De standaarddikte van de punten       | [ui/brain/memory.js](../ui/brain/memory.js)                                                                                  | `clampSize`                                      |
| De zwevende agents en de vormen       | [ui/brain/scene.js](../ui/brain/scene.js)                                                                                    | `agentPosition` of `brainSlots`                  |
| De levels en beoordelingen            | [ui/brain/memory.js](../ui/brain/memory.js)                                                                                  | `levelData`                                      |
| De voortgang tijdens Verbeteren       | [ui/brain/memory.js](../ui/brain/memory.js)                                                                                  | `showResearch`                                   |
| De stijl van de zijbalk en het brein  | [ui/brain/memory.css](../ui/brain/memory.css)                                                                                | `#atlasRail` of `#atlasShell`                    |
| De chatbalk en de invoer              | [ui/app/index.html](../ui/app/index.html) en [ui/app/app.css](../ui/app/app.css)                                             | `composer`                                       |
| Het open- en dichtklappen van de chat | [ui/app/app.js](../ui/app/app.js)                                                                                            | `function panel(`                                |
| Het AI-netwerk                        | [ui/network](../ui/network)                                                                                                  | `studio.js` en `studio.css`                      |
| De bestandskiezer                     | [ui/workspace](../ui/workspace)                                                                                              | `files.html`, `files.css` en `files.js`          |
| De updateknop                         | [ui/updates/update.js](../ui/updates/update.js)                                                                              | `programButton`                                  |
| De eerste start                       | [ui/app/eerste-start.js](../ui/app/eerste-start.js) en [src/ai/eerste-start.cjs](../src/ai/eerste-start.cjs)                 | `showForm` en `save`                             |
| Claude en Fable                       | [src/ai/claude-code.cjs](../src/ai/claude-code.cjs)                                                                          | `probe`, `prepare` en `decide`                   |
| De zes lokale downloads               | [src/ai/model-downloads.cjs](../src/ai/model-downloads.cjs)                                                                  | `manifest` en `one`                              |
| Inklapbare onderdelen                 | [ui/app/panelen.js](../ui/app/panelen.js)                                                                                    | `toggle` en `panelen.css`                        |
| Roblox Studio in de chat              | [ui/workspace/roblox.js](../ui/workspace/roblox.js) en [src/projects/studio-session.cjs](../src/projects/studio-session.cjs) | Koppelen, direct uitvoeren, voorbeeld en stoppen |
| Studio-speltests | [src/projects/studio-play.cjs](../src/projects/studio-play.cjs) en [src/projects/studio-checks.cjs](../src/projects/studio-checks.cjs) | Play starten, spelgedrag meten en terug naar Edit |
| Automatisch herstellen | [src/ai/studio-verify.cjs](../src/ai/studio-verify.cjs), [src/ai/studio-repair.cjs](../src/ai/studio-repair.cjs) en [src/projects/studio-scope.cjs](../src/projects/studio-scope.cjs) | Scriptselectie, reparatie, herstelkopie en hertest |
| Studio-opdrachten                     | [src/ai/studio-work.cjs](../src/ai/studio-work.cjs) en [src/projects/studio-step.cjs](../src/projects/studio-step.cjs)       | Uitvoering, controles en overdracht              |
| Projectopdrachten                     | [src/chat/project-edit.cjs](../src/chat/project-edit.cjs)                                                                    | Herkennen van bewerkverzoeken in de chat         |
| AI-team voor Roblox                   | [src/ai/studio-plan.cjs](../src/ai/studio-plan.cjs) en [src/projects/roblox.cjs](../src/projects/roblox.cjs)                 | `propose`, `submit` en `studio-mcp.cjs`          |
| Onderwerpen herkennen                 | [src/learning/learning-topics.cjs](../src/learning/learning-topics.cjs)                                                      | `rank` en `plan`                                 |

Na een wijziging in **ui** kun je doorgaans meteen verversen met **Ctrl+F5**. Bewaar eerst je conceptbericht. Een eerder gekozen puntdikte in de instellingen heeft voorrang op de standaardwaarde.

## Hoe werkt het achter de schermen?

| Map                             | Wat staat erin?                                                               |
| ------------------------------- | ----------------------------------------------------------------------------- |
| [src/core](../src/core)         | De lokale server, paginaopbouw, synchronisatie en programma-updates           |
| [src/ai](../src/ai)             | Modellen, hun koppelingen en de verdeling van werk tussen agents              |
| [src/chat](../src/chat)         | Gesprekken, verduidelijkingsvragen, documenten en bijlagen                    |
| [src/learning](../src/learning) | Bronnen zoeken, beoordelen, voortgang bewaren en rondes hervatten             |
| [src/memory](../src/memory)     | Kennis opslaan, terugvinden en doorgeven aan de chat                          |
| [src/projects](../src/projects) | Projecten, bestandsbeheer en lokale wijzigingsvoorstellen                     |
| [src/usage](../src/usage)       | Verbruiksmeters, dagbudget en tijdschattingen                                 |
| [tests](../tests)               | Controles per onderdeel, met dezelfde bestandsnamen en de uitgang `.test.cjs` |
| [scripts](../scripts)           | Optionele aanmeldknoppen voor Copilot en Claude                               |
| [providers](../providers)       | Hulpprogramma’s en installatiebestanden van de AI-koppelingen                 |

Wijzigingen aan **src** worden actief na een herstart. Laat lopende taken eerst afronden. Je eigen projecten staan in **Projecten**. Lokale modellen staan in **providers/models**. Je gesprekken en geheugen staan onder `%LOCALAPPDATA%\AgentUniverse`. Houd deze persoonlijke mappen buiten Git.

## Code controleren en opmaken

Open een terminal in de hoofdmap. Voer **npm test** uit om de tests te starten. Voor de opmaak installeer je één keer de ontwikkelhulpmiddelen met `npm ci --ignore-scripts`. Gebruik `npm run format:check` om te controleren en `npm run format` om de opmaak toe te passen. Je editor kan dezelfde regels lezen uit [de Prettier-instellingen](../.prettierrc.json) en [EditorConfig](../.editorconfig).

Bewaar je eigen codewijzigingen in een aparte branch of reservekopie voordat je een nieuwere versie downloadt.
