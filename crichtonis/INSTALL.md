# Crichtonis Foundry System Install

1. Place the `crichtonis` folder inside your Foundry `Data/systems/` directory.
2. Launch Foundry and create or open a world using the **Crichtonis** system.
3. The system now ships with prebuilt Foundry compendium pack files in `packs/*.db`. In Foundry V11+ these older NeDB-style pack files are automatically migrated by core software into the active database format the first time the system is loaded.
4. Create a new Character actor and use the **Creation** tab to initialize the actor, apply Species/Society/Background/Occupation packages, spend free stat points, and resolve pending kit choices.

## Included Prebuilt Packs
- Origins
- Feats
- Psy Powers
- Mounts and Vehicles
- Core Equipment
- Conditions and Illnesses
- Adversaries
- Pantheons
- Gazetteer
- Rules Reference
- Languages of the Wastelands
- Wealth and Currency


## 0.6.1 console fix
- The Origins compendium was converted from custom Item records to JournalEntry records to avoid subtype validation failures in some Foundry installs. Character creation automation still uses `data/origins.json`, so no creation functionality was lost.


## Origins as Items
- Origins now ship as real Crichtonis Item records (`society`, `background`, `species`, and `occupation`).
- You can drag them from the Origins compendium directly onto a character sheet to apply them and rebuild the actor's creation packages.
