// Fixed species catalog with English, Tamil, and Malayalam names + validation limits
export const CATCH_SPECIES = [
  { id: 'Mackerel', en: 'Mackerel', ta: 'அயலை', ml: 'അയല', icon: '🐟', maxKg: 1500, maxHours: 48 },
  { id: 'Sardine', en: 'Sardine', ta: 'மத்தி', ml: 'മത്തി', icon: '🐠', maxKg: 2500, maxHours: 48 },
  { id: 'Tuna', en: 'Tuna', ta: 'சூரை', ml: 'ചൂര', icon: '🐟', maxKg: 3000, maxHours: 72 },
  { id: 'Pomfret', en: 'Pomfret', ta: 'வாவல்', ml: 'ആവോലി', icon: '🐡', maxKg: 800, maxHours: 48 },
  { id: 'Seer Fish', en: 'Seer Fish', ta: 'வஞ்சிரம்', ml: 'നെയ്മീൻ', icon: '🐟', maxKg: 1000, maxHours: 72 },
  { id: 'Prawn', en: 'Prawn', ta: 'இறால்', ml: 'ചെമ്മീൻ', icon: '🦐', maxKg: 600, maxHours: 36 },
  { id: 'Squid', en: 'Squid', ta: 'கணவாய்', ml: 'കൂന്തൽ', icon: '🦑', maxKg: 800, maxHours: 48 },
  { id: 'Anchovy', en: 'Anchovy', ta: 'நெத்திலி', ml: 'കൊഴുവ', icon: '🐟', maxKg: 2000, maxHours: 36 },
];

export const GEAR_TYPES = [
  { id: 'gill_net', en: 'Gill Net', ta: 'வலை', ml: 'ഒഴുക്കുവല' },
  { id: 'trawl', en: 'Trawl Net', ta: 'இழுவலை', ml: 'ട്രോൾ വല' },
  { id: 'hook_line', en: 'Hook & Line', ta: 'தூண்டில்', ml: 'ചൂണ്ട' },
  { id: 'ring_seine', en: 'Ring Seine', ta: 'சுருக்கு வலை', ml: 'റിംഗ് വല' },
  { id: 'trap', en: 'Fish Trap', ta: 'கூடு', ml: 'കൂട്' },
];

export const getSpeciesLabel = (speciesId, lang = 'en') => {
  const item = CATCH_SPECIES.find((s) => s.id.toLowerCase() === String(speciesId || '').toLowerCase());
  if (!item) return speciesId;
  return item[lang] || item.en;
};

export const RECOMMENDATION_DISCLAIMER =
  'Community catch recommendations are estimates based on recent reports from fishermen and satellite advisories. They do not guarantee that fish will be found. Results may be based on limited data or test data, and are shown with the number of trips and boats behind them. Always check official advisories, weather, and sea conditions before going to sea. No recommendation is shown near the India–Sri Lanka boundary; follow the border warning and official charts.';
