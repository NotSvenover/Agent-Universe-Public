# Hoe een update samenkomt

[Network](https://github.com/NotSvenover/Agent-Universe-Public/network) laat de geschiedenis zien. Voor alle namen open je [Branches](https://github.com/NotSvenover/Agent-Universe-Public/branches/all). De grafiek toont [maximaal 100 recent gepushte branches](https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/understanding-connections-between-repositories). Na de release wijzen de volledig samengevoegde codebranches weer naar de geteste versie. De samenvoegingen blijven terug te vinden in de geschiedenis.

## Uitvoering in v0.46.0

De chatweergave, de wachttijd, de herkenning van opdrachten, de Studio-controles en het bewerken van projecten begonnen op dezelfde versie. De uitvoerder combineert de vier Studio-onderdelen. Na de samenvoeging op `development` testen we de projectchat en Studio samen.

```mermaid
flowchart LR
  A["development · v0.45.0"] --> B["fix/studio-execution-intent"]
  A --> C["fix/studio-advisor-latency"]
  A --> D["feature/studio-verified-steps"]
  A --> E["feature/studio-chat-progress"]
  A --> F["fix/project-direct-edits"]
  B --> G["development"]
  C --> G
  D --> G
  E --> G
  G --> H["feature/studio-build-workflow"]
  G --> I["development + projectchat"]
  F --> I
  I --> J["docs/studio-workflow"]
  I --> K["development · integratietest"]
  H --> K
  J --> K
  K --> M["test/chat-execution-integration"]
  K --> N["development · eindcontrole"]
  M --> N
  N --> L["main · v0.46.0"]
```

## Voorbeeld van v0.45.0

De losse verbeteringen beginnen op dezelfde versie. De koppeling van de onderdelen kan pas worden getest nadat die onderdelen samen op `development` staan. Het schema toont de afhankelijkheden. In de Git-geschiedenis heeft elke samenvoeging een eigen commit.

```mermaid
flowchart LR
  A["development · v0.44.0"] --> B["fix/brain-chat-activity"]
  A --> C["feature/studio-chat-session"]
  A --> D["feature/studio-team-planner"]
  A --> E["feature/studio-chat-ui"]
  A --> F["docs/studio-in-universe-chat"]
  A --> G["docs/network-branch-overview"]
  B --> H["development"]
  C --> H
  D --> H
  E --> H
  F --> H
  G --> H
  H --> I["feature/studio-team-workflow"]
  H --> J["development · integratietest"]
  I --> J
  J --> K["main · v0.45.0"]
```

## De echte commits bekijken

Voer deze opdrachten uit in een Git-kopie van de repository. Een gedownloade ZIP bevat geen Git-geschiedenis.

```sh
git fetch --all --tags
git branch -a
git log --graph --oneline --decorate v0.45.0..v0.46.0
```

Met `git log --graph --oneline --decorate --all` bekijk je de volledige lokale geschiedenis. Gebruik `git ls-remote --heads origin` voor de namen die nu op de server staan. Vervang `origin` door de juiste remote als je meerdere kopieën beheert.

[Traffic](https://github.com/NotSvenover/Agent-Universe-Public/graphs/traffic) geeft beheerders informatie over bezoeken en downloads via Git. De grafiek met vertakkingen staat onder **Insights → Network**.
