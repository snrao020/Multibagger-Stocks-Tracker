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
