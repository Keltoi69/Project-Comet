export class CrichtonisBarterEngine {
  static normalizeCurrencyProfile(profile = {}) {
    return { TC: Number(profile.tcWeight ?? 1), water: Number(profile.waterWeight ?? 1), rations: Number(profile.rationsWeight ?? 1), plumes: Number(profile.plumesWeight ?? 1), nibs: Number(profile.nibsWeight ?? 1), barter: 1 };
  }
  static quote({ item = null, vendor = null, settlement = null, quantity = 1, reputationModifier = 1 } = {}) {
    const itemEco = item?.system?.economy ?? {};
    const vendorSys = vendor?.system?.vendor ?? {};
    const settlementProfile = settlement?.getFlag?.('crichtonis', 'settlement')?.currencyProfile ?? {};
    const base = Number(itemEco.valueTC ?? item?.system?.value ?? 0) * Math.max(1, Number(quantity || 1));
    const buy = Number(vendorSys.buyModifier ?? itemEco.buyModifier ?? 1) * Number(reputationModifier || 1);
    const valueTC = Math.ceil(base * buy);
    const weights = this.normalizeCurrencyProfile(settlementProfile);
    const accepted = vendorSys.currenciesAccepted?.length ? vendorSys.currenciesAccepted : (settlement?.getFlag?.('crichtonis', 'settlement')?.currenciesAccepted ?? ['TC','barter']);
    return { valueTC, acceptedCurrencies: accepted, currencyQuotes: Object.fromEntries(accepted.map(c => [c, Math.ceil(valueTC / (weights[c] || 1))])), scarcityTags: [...(itemEco.scarcityTags ?? []), ...(vendorSys.scarcityTags ?? []), ...(settlementProfile.scarcityTags ?? [])], notes: settlement?.getFlag?.('crichtonis', 'settlement')?.barterNotes || settlementProfile.notes || '' };
  }
}
