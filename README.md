# Crichtonis 0.12.13 — development playtest

Target: Foundry VTT 14 Stable build 371. Manifest compatibility declared; native gameplay acceptance remains pending.

Permanent install manifest: https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/system.json

## WasteMaster's first steps

New WasteMasters receive a welcome with direct links to the feature guides. Each significant development iteration has a separate notice with its own dismissal setting. Both notices can be reopened from the WasteMaster sidebar. The WasteMaster Tools compendium now contains a linked index of 97 guides. No bulk compendium import is required.

## Skills and source profiles

The published skills are examples, not a fixed list. Players can name and select attributes for custom skills. Optional example skills begin unranked; existing skills are not overwritten. Adversary skill entries are editable, and unspecified ranks require WasteMaster confirmation before granting coins. The attack dialog supports choosing applicable custom skills. Item profiles now identify unresolved source information instead of supplying invented values.

The build also incorporates the intervening private development fixes to the character creation wizard, WasteMaster controls and container placement. The three independent supplemental modules remain separate and unchanged.

## Testing

31 Quench batches, 216 public cases. All 30 environment-independent checks passed; 186 native/read cases were not run here. All 29 public compendiums passed exact database/source verification. Use Quench only in a fresh disposable world. Back up campaign worlds before updating; do not install by merging LevelDB directories.

Earlier releases are preserved. The public distribution excludes unpublished manuscripts, private development evidence and supplemental module archives.
