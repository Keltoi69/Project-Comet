import {multiplyDecimal,explicitValue} from './comet-inventory-transactions.mjs';
export class CrichtonisBarterEngine {
  static normalizeCurrencyProfile(profile = {}) {
    return { TC: Number(profile.tcWeight ?? 1), water: Number(profile.waterWeight ?? 1), rations: Number(profile.rationsWeight ?? 1), plumes: Number(profile.plumesWeight ?? 1), nibs: Number(profile.nibsWeight ?? 1), barter: 1 };
  }
  static quote({ item = null, vendor = null, settlement = null, quantity = 1, reputationModifier = 1 } = {}) {
    const itemEco = item?.system?.economy ?? {};
    const vendorSys = vendor?.system?.vendor ?? {};
    const settlementProfile = settlement?.getFlag?.('crichtonis', 'settlement')?.currencyProfile ?? {};
    const base=explicitValue(item??{system:{value:0}});
    const exactValueTC=base===''?null:multiplyDecimal(base,quantity,vendorSys.buyModifier??itemEco.buyModifier??1,reputationModifier??1);
    const valueTC=exactValueTC===null?null:Number(exactValueTC);
    const accepted = vendorSys.currenciesAccepted?.length ? vendorSys.currenciesAccepted : (settlement?.getFlag?.('crichtonis', 'settlement')?.currenciesAccepted ?? ['TC','barter']);
    return { valueTC, exactValueTC, acceptedCurrencies: accepted, currencyQuotes: Object.fromEntries(accepted.map(c => [c, String(c).toLowerCase()==='tc'?exactValueTC:null])), scarcityTags: [...(itemEco.scarcityTags ?? []), ...(vendorSys.scarcityTags ?? []), ...(settlementProfile.scarcityTags ?? [])], notes: settlement?.getFlag?.('crichtonis', 'settlement')?.barterNotes || settlementProfile.notes || '' };
  }
}
