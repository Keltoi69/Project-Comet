async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Crichtonis failed to load ${path}`);
  return response.json();
}

export async function loadCrichtonisData() {
  const [origins, equipment, parsers, reference, gemContextFixtures, gemContextAliases, compendiumSourceRegistry] = await Promise.all([
    fetchJson('systems/crichtonis/data/origins.json'),
    fetchJson('systems/crichtonis/data/equipment.json'),
    fetchJson('systems/crichtonis/data/parsers.json'),
    fetchJson('systems/crichtonis/data/reference.json'),
    fetchJson('systems/crichtonis/data/gem-context-fixtures.json'),
    fetchJson('systems/crichtonis/data/gem-context-aliases.json'),
    fetchJson('systems/crichtonis/data/compendium-source-registry.json')
  ]);

  const languageRows = reference.languageTable ?? [];
  const languages = languageRows.slice(1).map(r => ({ name: r[0], region: r[1], racial: r[2], race: r[3], written: r[4], description: r[5] }));
  const currencyRows = reference.currencyTable ?? [];
  const currencies = currencyRows.slice(1).map(r => ({ description: r[0], name: r[1], society: r[2], convertible: r[3] }));

  return {
    origins,
    equipment,
    parsers,
    reference: { ...reference, languages, currencies, gemContextFixtures, gemContextAliases, compendiumSourceRegistry },
    index: {
      societyByName: Object.fromEntries((origins.societies ?? []).map(o => [o.name, o])),
      backgroundByName: Object.fromEntries((origins.backgrounds ?? []).map(o => [o.name, o])),
      speciesByName: Object.fromEntries((origins.species ?? []).map(o => [o.name, o])),
      occupationByName: Object.fromEntries((origins.occupations ?? []).map(o => [o.name, o])),
      featByName: Object.fromEntries((equipment.feats ?? []).map(o => [o.name.toLowerCase(), o])),
      mountVehicleByName: Object.fromEntries((equipment.mountsVehicles ?? []).map(o => [o.name.toLowerCase(), o])),
      coreEquipmentByName: Object.fromEntries([...(equipment.coreEquipment ?? []), ...(equipment.gems ?? [])].map(o => [o.name.toLowerCase(), o])),
      gemByName: Object.fromEntries((equipment.gems ?? []).map(o => [o.name.toLowerCase(), o])),
      conditionByName: Object.fromEntries((reference.conditions ?? reference.conditionTable?.slice?.(1)?.map(r => ({ name: r[0], description: r[1], curable: r[2] })) ?? []).map(o => [o.name.toLowerCase(), o])),
      languageByName: Object.fromEntries(languages.map(o => [o.name.toLowerCase(), o]))
    }
  };
}
