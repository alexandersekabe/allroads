require('dotenv').config({ quiet: true });
const { Pool } = require('pg');

const flag = (iso2) => String.fromCodePoint(...[...iso2].map((c) => 127397 + c.charCodeAt(0)));
const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// iso2, iso3, name, dial, currency, symbol, currency name, centre lat, centre lng, map zoom (approximate centres)
const COUNTRIES = [
  ['DZ', 'DZA', 'Algeria', '+213', 'DZD', 'DA', 'Algerian dinar', 28.0, 2.6, 5],
  ['AO', 'AGO', 'Angola', '+244', 'AOA', 'Kz', 'Angolan kwanza', -11.2, 17.9, 5],
  ['BJ', 'BEN', 'Benin', '+229', 'XOF', 'CFA', 'West African CFA franc', 9.3, 2.3, 6],
  ['BW', 'BWA', 'Botswana', '+267', 'BWP', 'P', 'Botswana pula', -22.3, 24.7, 6],
  ['BF', 'BFA', 'Burkina Faso', '+226', 'XOF', 'CFA', 'West African CFA franc', 12.2, -1.6, 6],
  ['BI', 'BDI', 'Burundi', '+257', 'BIF', 'FBu', 'Burundian franc', -3.4, 29.9, 8],
  ['CV', 'CPV', 'Cabo Verde', '+238', 'CVE', '$', 'Cape Verdean escudo', 16.0, -24.0, 8],
  ['CM', 'CMR', 'Cameroon', '+237', 'XAF', 'FCFA', 'Central African CFA franc', 7.4, 12.4, 6],
  ['CF', 'CAF', 'Central African Republic', '+236', 'XAF', 'FCFA', 'Central African CFA franc', 6.6, 20.9, 6],
  ['TD', 'TCD', 'Chad', '+235', 'XAF', 'FCFA', 'Central African CFA franc', 15.5, 18.7, 5],
  ['KM', 'COM', 'Comoros', '+269', 'KMF', 'CF', 'Comorian franc', -11.9, 43.9, 9],
  ['CG', 'COG', 'Congo', '+242', 'XAF', 'FCFA', 'Central African CFA franc', -0.2, 15.8, 6],
  ['CD', 'COD', 'DR Congo', '+243', 'CDF', 'FC', 'Congolese franc', -2.9, 23.7, 4],
  ['CI', 'CIV', "Côte d'Ivoire", '+225', 'XOF', 'CFA', 'West African CFA franc', 7.5, -5.5, 6],
  ['DJ', 'DJI', 'Djibouti', '+253', 'DJF', 'Fdj', 'Djiboutian franc', 11.8, 42.6, 8],
  ['EG', 'EGY', 'Egypt', '+20', 'EGP', 'E£', 'Egyptian pound', 26.8, 30.8, 5],
  ['GQ', 'GNQ', 'Equatorial Guinea', '+240', 'XAF', 'FCFA', 'Central African CFA franc', 1.6, 10.5, 7],
  ['ER', 'ERI', 'Eritrea', '+291', 'ERN', 'Nfk', 'Eritrean nakfa', 15.2, 39.8, 7],
  ['SZ', 'SWZ', 'Eswatini', '+268', 'SZL', 'E', 'Swazi lilangeni', -26.5, 31.5, 8],
  ['ET', 'ETH', 'Ethiopia', '+251', 'ETB', 'Br', 'Ethiopian birr', 9.1, 40.5, 5],
  ['GA', 'GAB', 'Gabon', '+241', 'XAF', 'FCFA', 'Central African CFA franc', -0.8, 11.6, 6],
  ['GM', 'GMB', 'Gambia', '+220', 'GMD', 'D', 'Gambian dalasi', 13.4, -15.3, 8],
  ['GH', 'GHA', 'Ghana', '+233', 'GHS', 'GH₵', 'Ghanaian cedi', 7.9, -1.0, 6],
  ['GN', 'GIN', 'Guinea', '+224', 'GNF', 'FG', 'Guinean franc', 9.9, -11.4, 6],
  ['GW', 'GNB', 'Guinea-Bissau', '+245', 'XOF', 'CFA', 'West African CFA franc', 11.8, -15.2, 8],
  ['KE', 'KEN', 'Kenya', '+254', 'KES', 'KSh', 'Kenyan shilling', 0.2, 37.9, 6],
  ['LS', 'LSO', 'Lesotho', '+266', 'LSL', 'L', 'Lesotho loti', -29.6, 28.2, 8],
  ['LR', 'LBR', 'Liberia', '+231', 'LRD', '$', 'Liberian dollar', 6.4, -9.4, 7],
  ['LY', 'LBY', 'Libya', '+218', 'LYD', 'LD', 'Libyan dinar', 26.3, 17.2, 5],
  ['MG', 'MDG', 'Madagascar', '+261', 'MGA', 'Ar', 'Malagasy ariary', -18.8, 46.9, 5],
  ['MW', 'MWI', 'Malawi', '+265', 'MWK', 'MK', 'Malawian kwacha', -13.3, 34.3, 6],
  ['ML', 'MLI', 'Mali', '+223', 'XOF', 'CFA', 'West African CFA franc', 17.6, -4.0, 5],
  ['MR', 'MRT', 'Mauritania', '+222', 'MRU', 'UM', 'Mauritanian ouguiya', 21.0, -10.9, 5],
  ['MU', 'MUS', 'Mauritius', '+230', 'MUR', '₨', 'Mauritian rupee', -20.3, 57.6, 9],
  ['MA', 'MAR', 'Morocco', '+212', 'MAD', 'DH', 'Moroccan dirham', 31.8, -7.1, 5],
  ['MZ', 'MOZ', 'Mozambique', '+258', 'MZN', 'MT', 'Mozambican metical', -18.7, 35.5, 5],
  ['NA', 'NAM', 'Namibia', '+264', 'NAD', 'N$', 'Namibian dollar', -22.6, 17.1, 5],
  ['NE', 'NER', 'Niger', '+227', 'XOF', 'CFA', 'West African CFA franc', 17.6, 8.1, 5],
  ['NG', 'NGA', 'Nigeria', '+234', 'NGN', '₦', 'Nigerian naira', 9.1, 8.7, 6],
  ['RW', 'RWA', 'Rwanda', '+250', 'RWF', 'FRw', 'Rwandan franc', -1.9, 29.9, 8],
  ['ST', 'STP', 'São Tomé and Príncipe', '+239', 'STN', 'Db', 'São Tomé and Príncipe dobra', 0.2, 6.6, 9],
  ['SN', 'SEN', 'Senegal', '+221', 'XOF', 'CFA', 'West African CFA franc', 14.5, -14.5, 7],
  ['SC', 'SYC', 'Seychelles', '+248', 'SCR', '₨', 'Seychelles rupee', -4.7, 55.5, 9],
  ['SL', 'SLE', 'Sierra Leone', '+232', 'SLE', 'Le', 'Sierra Leonean leone', 8.5, -11.8, 7],
  ['SO', 'SOM', 'Somalia', '+252', 'SOS', 'Sh', 'Somali shilling', 5.2, 46.2, 5],
  ['ZA', 'ZAF', 'South Africa', '+27', 'ZAR', 'R', 'South African rand', -28.5, 24.7, 5],
  ['SS', 'SSD', 'South Sudan', '+211', 'SSP', '£', 'South Sudanese pound', 7.9, 30.2, 6],
  ['SD', 'SDN', 'Sudan', '+249', 'SDG', 'ج.س', 'Sudanese pound', 15.6, 30.2, 5],
  ['TZ', 'TZA', 'Tanzania', '+255', 'TZS', 'TSh', 'Tanzanian shilling', -6.4, 34.9, 5],
  ['TG', 'TGO', 'Togo', '+228', 'XOF', 'CFA', 'West African CFA franc', 8.6, 0.8, 7],
  ['TN', 'TUN', 'Tunisia', '+216', 'TND', 'DT', 'Tunisian dinar', 33.9, 9.5, 6],
  ['UG', 'UGA', 'Uganda', '+256', 'UGX', 'USh', 'Ugandan shilling', 1.4, 32.3, 6],
  ['ZM', 'ZMB', 'Zambia', '+260', 'ZMW', 'ZK', 'Zambian kwacha', -13.1, 27.8, 5],
  ['ZW', 'ZWE', 'Zimbabwe', '+263', 'ZWG', 'ZiG', 'Zimbabwe Gold', -19.0, 29.2, 6],
];

// Sample South African hierarchy so the area pickers and map have data in development.
// [province, lat, lng, [[city, lat, lng, [[name, type, lat, lng], ...]], ...]]
const ZA = [
  ['Eastern Cape', -32.3, 26.4, [['Gqeberha', -33.9608, 25.6022, []]]],
  ['Free State', -28.5, 26.8, [['Bloemfontein', -29.0852, 26.1596, []]]],
  ['Gauteng', -26.2, 28.1, [
    ['Johannesburg', -26.2041, 28.0473, [
      ['Soweto', 'township', -26.2678, 27.8585],
      ['Alexandra', 'township', -26.1025, 28.0968],
      ['Sandton', 'suburb', -26.1076, 28.0567],
    ]],
    ['Pretoria', -25.7479, 28.2293, [['Mamelodi', 'township', -25.7137, 28.3597]]],
  ]],
  ['KwaZulu-Natal', -28.5, 30.9, [['Durban', -29.8587, 31.0218, [['Umlazi', 'township', -29.9705, 30.8837]]]]],
  ['Limpopo', -23.4, 29.4, [['Polokwane', -23.9045, 29.4689, []]]],
  ['Mpumalanga', -25.5, 30.0, [['Mbombela', -25.4753, 30.9694, []]]],
  ['Northern Cape', -29.7, 21.9, [['Kimberley', -28.7282, 24.7499, []]]],
  ['North West', -26.7, 25.5, [['Mahikeng', -25.856, 25.6403, []]]],
  ['Western Cape', -33.2, 21.9, [['Cape Town', -33.9249, 18.4241, [['Khayelitsha', 'township', -34.0351, 18.6781]]]]],
];

async function seed(pool) {
  for (const [iso2, iso3, name, dial, cur, sym, curName, lat, lng, zoom] of COUNTRIES) {
    await pool.query(
      `INSERT INTO countries (iso2, iso3, name, flag_emoji, dial_code, currency_code, currency_symbol, currency_name, center_lat, center_lng, default_zoom)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (iso2) DO UPDATE SET name = EXCLUDED.name, flag_emoji = EXCLUDED.flag_emoji, dial_code = EXCLUDED.dial_code,
         currency_code = EXCLUDED.currency_code, currency_symbol = EXCLUDED.currency_symbol, currency_name = EXCLUDED.currency_name,
         center_lat = EXCLUDED.center_lat, center_lng = EXCLUDED.center_lng, default_zoom = EXCLUDED.default_zoom`,
      [iso2, iso3, name, flag(iso2), dial, cur, sym, curName, lat, lng, zoom],
    );
  }

  const countryId = (await pool.query(`SELECT id FROM countries WHERE iso2 = 'ZA'`)).rows[0].id;
  const upsertArea = async (parentId, type, name, lat, lng, zoom) => (await pool.query(
    `INSERT INTO areas (country_id, parent_id, type, name, slug, lat, lng, default_zoom)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (country_id, COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), slug)
     DO UPDATE SET name = EXCLUDED.name, lat = EXCLUDED.lat, lng = EXCLUDED.lng
     RETURNING id`,
    [countryId, parentId, type, name, slugify(name), lat, lng, zoom],
  )).rows[0].id;

  for (const [prov, plat, plng, cities] of ZA) {
    const provId = await upsertArea(null, 'province', prov, plat, plng, 7);
    for (const [city, clat, clng, subs] of cities) {
      const cityId = await upsertArea(provId, 'city', city, clat, clng, 11);
      for (const [sub, type, slat, slng] of subs) await upsertArea(cityId, type, sub, slat, slng, 13);
    }
  }
}

module.exports = { seed };

if (require.main === module) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  seed(pool)
    .then(() => console.log(`seeded ${COUNTRIES.length} countries and sample South African areas`))
    .catch((e) => { console.error(e.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
