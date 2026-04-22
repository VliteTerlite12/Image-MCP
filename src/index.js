const PINTEREST_COOKIE = "_auth=1; _b=\"AYenU91+1pBIYp7mUIT5tWbyoeRNbXZzFo72qJ3AN2nkl5a+ZdBecpdZur90DilQX4U=\"; _pinterest_sess=..."; 

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // --- LOGIKA FAST LOG IN (WIB) ---
    const options = { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false };
    const hour = parseInt(new Intl.DateTimeFormat('id-ID', options).format(new Date()));
    
    let ucapanWaktu = "Malam";
    if (hour >= 4 && hour < 11) ucapanWaktu = "Pagi";
    else if (hour >= 11 && hour < 15) ucapanWaktu = "Siang";
    else if (hour >= 15 && hour < 19) ucapanWaktu = "Sore";
    else if (hour >= 0 && hour < 4) ucapanWaktu = "Subuh";

    // --- MCP PROTOCOL ENDPOINTS ---
    
    // 1. List Tools (Agar Claude tahu apa yang bisa dilakukan)
    if (url.pathname === "/mcp/v1/list_tools") {
      return new Response(JSON.stringify({
        tools: [{
          name: "pencarian_pinterest",
          description: "Mencari referensi gambar anatomi atau desain karakter di Pinterest",
          inputSchema: {
            type: "object",
            properties: {
              query: { type: "string", description: "Kata kunci gambar" }
            },
            required: ["query"]
          }
        }]
      }), { headers: { "Content-Type": "application/json" } });
    }

    // 2. Call Tool (Eksekusi Pencarian)
    if (url.pathname === "/mcp/v1/call_tool" && request.method === "POST") {
      const { arguments: args } = await request.json();
      const results = await this.pinterestScraper(args.query);

      // Simpan ke Database D1
      await env.DB.prepare(
        "INSERT INTO search_logs (query, results_found, waktu_kategori) VALUES (?, ?, ?)"
      ).bind(args.query, results.length, ucapanWaktu).run();

      return new Response(JSON.stringify({
        content: [{ type: "text", text: `Ditemukan ${results.length} gambar. Log: ${ucapanWaktu}. \n\n${results.join('\n')}` }]
      }), { headers: { "Content-Type": "application/json" } });
    }

    return new Response(`DAKO MCP Sedang Berjalan Serverless Dari Cloudflare Worker. Sesi: ${ucapanWaktu}`, { status: 200 });
  },

  async pinterestScraper(query) {
    const res = await fetch(`https://id.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`, {
      headers: {
        "Cookie": PINTEREST_COOKIE,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      }
    });
    const html = await res.text();
    const matches = html.match(/https:\/\/i\.pinimg\.com\/236x\/[a-zA-Z0-9/_.-]+/g) || [];
    return [...new Set(matches.map(img => img.replace("/236x/", "/736x/")))].slice(0, 10);
  }
};
