# Agent Universe

Windows met Node.js 24 of hoger. Open de map en start 'Start Universe.cmd'. Voor optionele lokale modellen en Copilot voer je in providers eerst npm ci uit. Installeer de gewenste modellen apart en meld je op elk apparaat aan bij de gebruikte diensten. Gebruik alleen een apparaat waarop dit is toegestaan.

Projecten, chats, lokale modellen, verbruiksgegevens en accounts blijven op de oorspronkelijke computer. Clone Clipverse apart om die studio te gebruiken. Gebruik op een gedeeld apparaat geen permanente aanmelding.
De visuele breinweergave gebruikt afgeronde coördinaten van de FreeSurfer fsaverage5 pial-oppervlakken uit Nilearn (https://github.com/nilearn/nilearn/tree/main/nilearn/datasets/data/fsaverage5). De verbindingen illustreren agentactiviteit.

## Lokaal gesprek
Klik op Gesprek in de bovenbalk om ook tijdens een lopende missie lokaal advies te krijgen. Dit losse gesprek kan geen bestanden wijzigen. Bij sluiten verdwijnt de gesprekstekst. Met Praat wordt één vraag opgenomen en beantwoord. Spraakherkenning kan via de browserdienst lopen. De optionele beltoon signaleert fouten of pauzes in een open venster en belt geen telefoonnummer.

Hybride gebruikt voor korte tekstvragen bij voorkeur lokale modellen. Kies Codex voor antwoorden met toegang tot bestanden en internet. Bij de reservegrens blijven gewone tekstvragen tot 4200 tekens beschikbaar via lokale modellen. Bewerken en beeldanalyse vereisen een geschikte agent. Het nieuwe optionele codeermodel komt uit Qwen/Qwen2.5-Coder-3B-Instruct-GGUF op Hugging Face. Bewaar qwen2.5-coder-3b-instruct-q4_k_m.gguf als providers/models/coder.gguf.
