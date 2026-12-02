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

const demo = [
  ['long', 'RELIANCE', 1290, 1550, 1160, '2 years', 1383.4, 1366.32],
  ['long', 'TCS', 3050, 3800, 2750, '3 years', 3194.8, 3211.50],
  ['long', 'HDFCBANK', 920, 1150, 830, '2 years', 984.25, 976.05],
  ['long', 'INFY', 1460, 1850, 1320, '18 months', 1516.6, 1501.73],
  ['mid', 'SBIN', 830, 1060, 750, '6 months', 891.4, 883.70],
  ['mid', 'ITC', 410, 490, 375, '9 months', 422.5, 425.3],
  ['short', 'TATASTEEL', 156, 178, 149, '1 month', 163.45, 161.4],
];

export const demoStocks = demo.map(([section, symbol, entry_price, target, stop_loss, time_frame], i) => ({
  section, symbol, entry_price, target, stop_loss, time_frame,
  row_position: demo.slice(0, i + 1).filter(row => row[0] === section).length,
}));

export const demoQuotes = Object.fromEntries(demo.map(([, symbol, , , , , price, previousClose]) =>
  [symbol, { symbol, price, previousClose, sample: true }]));
