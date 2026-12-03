const endpoint = 'https://mcp.nseindia.in/cmmkt/mcp';

export async function nseQuotes(symbols) {
  const quotes = [];
  let next = 0;
  // The NSE tool accepts one exact symbol per RPC. Bound concurrent calls.
  await Promise.all(Array.from({ length: Math.min(5, symbols.length) }, async () => {
    while (next < symbols.length) {
      const symbol = symbols[next++];
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
          body: JSON.stringify({
            jsonrpc: '2.0', id: 1, method: 'tools/call',
            params: { name: 'cm_get_stock_quote', arguments: { symbol } },
          }),
          signal: AbortSignal.timeout(3_000),
        });
        if (!response.ok) continue;
        const reply = (await response.json()).result;
        if (reply?.isError) continue;
        const payload = reply?.structuredContent ?? JSON.parse(
          reply?.content?.find(item => item.type === 'text')?.text ?? 'null',
        );
        const stock = payload?.stock;
        if (stock?.symbol !== symbol || stock.series !== 'EQ') continue;
        const tradeTime = stock.latestTimestamp;
        const updatedAt = typeof tradeTime === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(tradeTime)
          ? tradeTime.replace(' ', 'T') + '+05:30' : payload.updatedAt;
        if (!Number.isFinite(stock.lastTradedPrice) || stock.lastTradedPrice <= 0 || !Number.isFinite(Date.parse(updatedAt))) continue;
        quotes.push({ symbol, source: 'NSE official', price: stock.lastTradedPrice, previousClose: stock.preClosePrice, updatedAt });
      } catch {
        // Keep the remaining symbols available if NSE rejects or times out on one.
      }
    }
  }));
  return quotes;
}
