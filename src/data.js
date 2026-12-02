export const horizons = [
  { id: 'long', title: 'Long Term', span: '1+ years', frame: '2 years', color: 'violet' },
  { id: 'mid', title: 'Mid Term', span: '3–12 months', frame: '6 months', color: 'amber' },
  { id: 'short', title: 'Short Term', span: 'Days to 3 months', frame: '1 month', color: 'blue' },
];

export const companies = {
  SAILIFE: 'Sai Life Sciences', MINDACORP: 'Minda Corporation',
  KTKBANK: 'Karnataka Bank', KFINTECH: 'KFin Technologies',
  RELIANCE: 'Reliance Industries', TCS: 'Tata Consultancy Services', HDFCBANK: 'HDFC Bank',
  INFY: 'Infosys', ICICIBANK: 'ICICI Bank', SBIN: 'State Bank of India',
  BHARTIARTL: 'Bharti Airtel', ITC: 'ITC Limited', LT: 'Larsen & Toubro',
  TATAMOTORS: 'Tata Motors', TATASTEEL: 'Tata Steel', MARUTI: 'Maruti Suzuki',
  HINDUNILVR: 'Hindustan Unilever', AXISBANK: 'Axis Bank', KOTAKBANK: 'Kotak Mahindra Bank',
  BAJFINANCE: 'Bajaj Finance', SUNPHARMA: 'Sun Pharmaceutical', ASIANPAINT: 'Asian Paints',
  NTPC: 'NTPC', POWERGRID: 'Power Grid Corporation', M_M: 'Mahindra & Mahindra',
  ONGC: 'Oil and Natural Gas Corporation', WIPRO: 'Wipro', HCLTECH: 'HCL Technologies',
  ZOMATO: 'Zomato', ETERNAL: 'Eternal', JIOFIN: 'Jio Financial Services',
  HAL: 'Hindustan Aeronautics', BEL: 'Bharat Electronics', RVNL: 'Rail Vikas Nigam',
  IRCTC: 'Indian Railway Catering and Tourism', TITAN: 'Titan Company',
  TATAPOWER: 'Tata Power', ADANIENT: 'Adani Enterprises', COALINDIA: 'Coal India',
};
companies['M&M'] = companies.M_M;
delete companies.M_M;

const legacyDemo = [
  ['long', 'RELIANCE', 1290, 1550, 1160, '2 years'],
  ['long', 'TCS', 3050, 3800, 2750, '3 years'],
  ['long', 'HDFCBANK', 920, 1150, 830, '2 years'],
  ['long', 'INFY', 1460, 1850, 1320, '18 months'],
  ['mid', 'SBIN', 830, 1060, 750, '6 months'],
  ['mid', 'ITC', 410, 490, 375, '9 months'],
  ['short', 'TATASTEEL', 156, 178, 149, '1 month'],
];

const legacyDemoStocks = legacyDemo.map(([section, symbol, entry_price, target, stop_loss, time_frame], i) => ({
  section, symbol, entry_price, target, stop_loss, time_frame,
  row_position: legacyDemo.slice(0, i + 1).filter(row => row[0] === section).length,
}));

// Previous versions seeded browser storage with these exact rows.
export function removeLegacySamples(rows) {
  return rows.filter(row => row.entry_note || row.extra_targets?.length ||
    !legacyDemoStocks.some(sample => Object.entries(sample).every(([key, value]) => row[key] === value)));
}
