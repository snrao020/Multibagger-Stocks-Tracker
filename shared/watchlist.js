export const sections = ['long', 'mid', 'short'];
export const slots = Array.from({ length: 10 }, (_, index) => index + 1);
export const symbolPattern = /^[A-Z0-9][A-Z0-9&-]{0,24}$/;

const money = value => typeof value === 'number' && Number.isFinite(value) && value > 0 &&
  value < 1e12 && Number(value.toFixed(2)) === value;

export function cleanStock(value) {
  const { symbol, entry_price, target, stop_loss = null, time_frame, entry_note = '', extra_targets = [] } = value || {};
  if (typeof symbol !== 'string' || !symbolPattern.test(symbol) ||
      !money(entry_price) || !money(target) || target <= entry_price ||
      (stop_loss !== null && (!money(stop_loss) || stop_loss >= entry_price)) ||
      typeof time_frame !== 'string' || !time_frame.trim() || time_frame.trim().length > 40 ||
      typeof entry_note !== 'string' || entry_note.trim().length > 120 ||
      !Array.isArray(extra_targets) || extra_targets.length > 8 ||
      extra_targets.some((price, i) => !money(price) || price <= (i ? extra_targets[i - 1] : target))) {
    throw new Error('Check the symbol, time frame, and prices. Targets must increase above entry; any stop must be below entry.');
  }
  return { symbol, entry_price, target, stop_loss, time_frame: time_frame.trim(),
    entry_note: entry_note.trim(), extra_targets };
}

export function planImport(values, existing) {
  if (!Array.isArray(values) || values.length < 1 || values.length > 30) {
    throw new Error('Choose a watchlist JSON file with 1 to 30 stocks.');
  }
  const added = [];
  let skipped = 0;
  for (const value of values) {
    const stock = cleanStock(value);
    const section = value.section;
    if (!sections.includes(section)) throw new Error('Invalid section for ' + stock.symbol + '.');
    const rows = [...existing, ...added].filter(row => row.section === section);
    if (rows.some(row => row.symbol === stock.symbol)) { skipped++; continue; }
    const row_position = slots.find(slot => !rows.some(row => row.row_position === slot));
    if (!row_position) throw new Error('No free slot in ' + section + ' for ' + stock.symbol + '.');
    added.push({ ...stock, section, row_position });
  }
  return { added, skipped };
}
