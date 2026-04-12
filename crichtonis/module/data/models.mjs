const fields = foundry.data.fields;

class CrichtonisCommonActorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      biography: new fields.HTMLField({ initial: '' }),
      player: new fields.StringField({ initial: '' }),
      faction: new fields.StringField({ initial: '' }),
      society: new fields.StringField({ initial: '' }),
      species: new fields.StringField({ initial: '' }),
      occupation: new fields.StringField({ initial: '' }),
      background: new fields.StringField({ initial: '' }),
      communityWork: new fields.StringField({ initial: '' }),
      languages: new fields.ArrayField(new fields.StringField({ initial: '' })),
      creation: new fields.SchemaField({
        finalized: new fields.BooleanField({ initial: false }),
        freeStatPoints: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        pendingChoices: new fields.ArrayField(new fields.SchemaField({
          category: new fields.StringField({ initial: 'item' }),
          text: new fields.StringField({ initial: '' }),
          quantity: new fields.NumberField({ integer: true, initial: 1, min: 1 }),
          source: new fields.StringField({ initial: '' })
        })),
        attributeCaps: new fields.SchemaField({
          mind: new fields.NumberField({ integer: true, initial: -1 }),
          precision: new fields.NumberField({ integer: true, initial: -1 }),
          tact: new fields.NumberField({ integer: true, initial: -1 }),
          power: new fields.NumberField({ integer: true, initial: -1 }),
          resistance: new fields.NumberField({ integer: true, initial: -1 })
        }),
        attributeLocks: new fields.SchemaField({
          mind: new fields.NumberField({ integer: true, initial: -1 }),
          precision: new fields.NumberField({ integer: true, initial: -1 }),
          tact: new fields.NumberField({ integer: true, initial: -1 }),
          power: new fields.NumberField({ integer: true, initial: -1 }),
          resistance: new fields.NumberField({ integer: true, initial: -1 })
        })
      }),
      attributes: new fields.SchemaField({
        mind: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
        precision: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
        tact: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
        power: new fields.NumberField({ integer: true, initial: 3, min: 0 }),
        resistance: new fields.NumberField({ integer: true, initial: 3, min: 0 })
      }),
      movement: new fields.SchemaField({
        speed: new fields.NumberField({ integer: true, initial: 60, min: 0 })
      }),
      resources: new fields.SchemaField({
        corruption: new fields.NumberField({ initial: 0, min: 0 }),
        tc: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        rations: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        water: new fields.NumberField({ integer: true, initial: 0, min: 0 })
      }),
      combat: new fields.SchemaField({
        cover: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        skipNextTurn: new fields.BooleanField({ initial: false })
      }),
      survival: new fields.SchemaField({
        daysWithoutFood: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
        daysWithoutWater: new fields.NumberField({ integer: true, initial: 0, min: 0 })
      }),
      travel: new fields.SchemaField({
        activeMountVehicleId: new fields.StringField({ initial: '' }),
        activeMountVehicleName: new fields.StringField({ initial: '' })
      }),
      limbs: new fields.SchemaField({
        head: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 5, min: 0 }), max: new fields.NumberField({ integer: true, initial: 5, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        leftArm: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 6, min: 0 }), max: new fields.NumberField({ integer: true, initial: 6, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        rightArm: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 6, min: 0 }), max: new fields.NumberField({ integer: true, initial: 6, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        torso: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 10, min: 0 }), max: new fields.NumberField({ integer: true, initial: 10, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        leftLeg: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 6, min: 0 }), max: new fields.NumberField({ integer: true, initial: 6, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        rightLeg: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 6, min: 0 }), max: new fields.NumberField({ integer: true, initial: 6, min: 0 }), wounded: new fields.BooleanField({ initial: false }) }),
        handsFeet: new fields.SchemaField({ hp: new fields.NumberField({ integer: true, initial: 3, min: 0 }), max: new fields.NumberField({ integer: true, initial: 3, min: 0 }), wounded: new fields.BooleanField({ initial: false }) })
      }),
      skills: new fields.ArrayField(new fields.SchemaField({
        name: new fields.StringField({ required: true, initial: '' }),
        attribute: new fields.StringField({ initial: 'mind' }),
        rank: new fields.NumberField({ integer: true, initial: 0, min: 0, max: 3 })
      })),

      freeformFeatures: new fields.ArrayField(new fields.StringField({ initial: '' })),
      notes: new fields.HTMLField({ initial: '' }),
      wastemasterNotes: new fields.HTMLField({ initial: '' })
    };
  }
}

export class CrichtonisCharacterData extends CrichtonisCommonActorData {}
export class CrichtonisNpcData extends CrichtonisCommonActorData {}

class CrichtonisCommonItemData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      description: new fields.HTMLField({ initial: '' }),
      category: new fields.StringField({ initial: '' }),
      subtype: new fields.StringField({ initial: '' }),
      selectionGroup: new fields.StringField({ initial: '' }),
      choiceTags: new fields.ArrayField(new fields.StringField({ initial: '' })),
      itemClass: new fields.StringField({ initial: '' }),
      tier: new fields.StringField({ initial: '' }),
      size: new fields.StringField({ initial: '' }),
      quality: new fields.StringField({ initial: 'common' }),
      weight: new fields.StringField({ initial: '' }),
      value: new fields.StringField({ initial: '' }),
      rarity: new fields.StringField({ initial: '' }),
      craftable: new fields.BooleanField({ initial: false }),
      craftDifficulty: new fields.StringField({ initial: '' }),
      itemHealth: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      quantity: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
      spent: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      consumable: new fields.BooleanField({ initial: false }),
      fromKit: new fields.BooleanField({ initial: false }),
      container: new fields.StringField({ initial: '' }),
      notes: new fields.StringField({ initial: '' })
    };
  }
}

export class CrichtonisWeaponData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      weaponClass: new fields.StringField({ initial: 'ranged' }),
      trained: new fields.BooleanField({ initial: false }),
      equipped: new fields.BooleanField({ initial: true }),
      range: new fields.StringField({ initial: '' }),
      damage: new fields.NumberField({ integer: true, initial: 1, min: 0 }),
      damageType: new fields.StringField({ initial: 'stabbing' }),
      reload: new fields.StringField({ initial: '' }),
      speed: new fields.StringField({ initial: '' }),
      gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      consumesAmmo: new fields.BooleanField({ initial: false }),
      linkedAmmoItemId: new fields.StringField({ initial: '' }),
      ammoItemName: new fields.StringField({ initial: '' }),
      ammoKind: new fields.StringField({ initial: '' }),
      shotsPerUse: new fields.NumberField({ integer: true, initial: 1, min: 1 }),
      recoverableAmmo: new fields.BooleanField({ initial: true })
    };
  }
}

export class CrichtonisArmorData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      armorBonus: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      equipped: new fields.BooleanField({ initial: true }),
      slot: new fields.StringField({ initial: 'body' }),
      gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 })
    };
  }
}

export class CrichtonisGearData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), equipped: new fields.BooleanField({ initial: false }) }; } }

export class CrichtonisAmmoData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      ammoKind: new fields.StringField({ initial: 'generic' }),
      recoverable: new fields.BooleanField({ initial: true }),
      quantity: new fields.NumberField({ integer: true, initial: 20, min: 0 }),
      spent: new fields.NumberField({ integer: true, initial: 0, min: 0 }),
      consumable: new fields.BooleanField({ initial: true })
    };
  }
}
export class CrichtonisFeatData extends CrichtonisCommonItemData {}
export class CrichtonisPsyPowerData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), tier: new fields.NumberField({ integer: true, initial: 1, min: 1, max: 3 }) }; } }
export class CrichtonisMutationData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), tier: new fields.NumberField({ integer: true, initial: 1, min: 1, max: 3 }) }; } }
export class CrichtonisAugmentationData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), output: new fields.StringField({ initial: '' }), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }) }; } }
export class CrichtonisMountData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), speed: new fields.StringField({ initial: '' }), bonuses: new fields.StringField({ initial: '' }), drawbacks: new fields.StringField({ initial: '' }) }; } }
export class CrichtonisVehicleData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), speed: new fields.StringField({ initial: '' }), bonuses: new fields.StringField({ initial: '' }), drawbacks: new fields.StringField({ initial: '' }), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }) }; } }
export class CrichtonisTrinketData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), gemSlots: new fields.NumberField({ integer: true, initial: 0, min: 0 }) }; } }
export class CrichtonisGemData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), gemSize: new fields.StringField({ initial: 'tiny' }), powerLevel: new fields.NumberField({ initial: 0, min: 0 }), corruption: new fields.NumberField({ initial: 0, min: 0 }) }; } }
export class CrichtonisConditionData extends CrichtonisCommonItemData { static defineSchema() { return { ...super.defineSchema(), curable: new fields.StringField({ initial: '' }) }; } }
export class CrichtonisOriginData extends CrichtonisCommonItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      kitText: new fields.StringField({ initial: '' }),
      statsText: new fields.StringField({ initial: '' }),
      commonSociety: new fields.StringField({ initial: '' }),
      limitations: new fields.StringField({ initial: '' }),
      family: new fields.StringField({ initial: '' }),
      variant: new fields.StringField({ initial: '' }),
      keyAttributes: new fields.StringField({ initial: '' }),
      statMods: new fields.SchemaField({
        mind: new fields.NumberField({ integer: true, initial: 0 }),
        precision: new fields.NumberField({ integer: true, initial: 0 }),
        tact: new fields.NumberField({ integer: true, initial: 0 }),
        power: new fields.NumberField({ integer: true, initial: 0 }),
        resistance: new fields.NumberField({ integer: true, initial: 0 })
      })
    };
  }
}
