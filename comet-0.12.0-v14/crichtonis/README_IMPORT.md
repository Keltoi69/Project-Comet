# Crichtonis Content Import Notes

## Runtime compendium import
This system ships with JSON source packs in `systems/crichtonis/compendium-source/` and an importer button.

Open the **Compendium** sidebar and click **Import Crichtonis Packs**. The importer creates or updates world compendiums for:
- `crichtonis-origins`
- `crichtonis-feats`
- `crichtonis-psy-powers`
- `crichtonis-mounts-vehicles`
- `crichtonis-conditions`
- `crichtonis-adversaries`
- `crichtonis-pantheons`
- `crichtonis-gazetteer`
- `crichtonis-rules-reference`

## Character workflow
- Create a new Character actor.
- Click **Initialize New Actor**.
- Select Species, Society, Occupation, and Background.
- Click **Apply Selected Kits**.
- Review any build warnings.
- Adjust choice-based items manually where the kit text leaves options open.

## Automation included
- Coin-flip checks
- Skill auto-successes
- Called shots
- Dodge / Block / Mitigation combat handling
- Limb damage
- Survival automation for rations and water
- Active mount/vehicle travel checks
- Automated placeholder kit items plus compendium-backed feats, conditions, mounts, and vehicles where recognized
