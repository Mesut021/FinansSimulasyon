/**
 * Piyasa Verisi Servisi
 * ======================
 * Tek kaynak: Yahoo Finance (yerel proxy üzerinden)
 * Endpoint: POST /api/yahoo
 */
const DataService = {

    /* ---- Varlık Listesi ---- */
    ASSETS: [
        { name: 'Gümüş Vadeli (Yahoo - SI=F)', symbol: 'SI=F' }
    ],

    /* ---- Veri Çözünürlüğü ---- */
    INTERVALS: [
        { value: '1m',  label: '1 Dakika'  },
        { value: '5m',  label: '5 Dakika'  },
        { value: '15m', label: '15 Dakika' },
        { value: '1h',  label: '1 Saat'    },
        { value: '4h',  label: '4 Saat'    },
        { value: '1d',  label: 'Günlük'    },
    ],

    /**
     * Yahoo Finance'den API üzerinden (Proxy) mum verisi çeker.
     * 
     * @param {string} coin - Coin sembolü (Sunucu sabit SI=F atar, parametre sadece arayüz için var)
     * @param {string} startDate - YYYY-MM-DD formatında başlangıç tarihi
     * @param {string} endDate - YYYY-MM-DD formatında bitiş tarihi
     * @param {string} interval - Çözünürlük (1m, 5m, 15m, 1h, 4h, 1d)
     * @returns {Promise<Array>} Standart fiyat objeleri dizisi
     * @throws {Error} Veri çekilemezse veya eksik gelirse fırlatılır
     */
    async fetchData(coin, startDate, endDate, interval = '1h') {
        const startMs = new Date(`${startDate}T00:00:00`).getTime();
        const endMs   = new Date(`${endDate}T23:59:59`).getTime();

        const body = {
            symbol: 'SI=F',
            interval,
            startTime: startMs,
            endTime: endMs
        };

        const resp = await fetch('http://localhost:8080/api/yahoo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(30000),
        });

        if (!resp.ok) {
            const err = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
            throw new Error(err.error || `Yahoo Finance API hatası (${resp.status})`);
        }

        const data = await resp.json();
        const parsedData = this._parseYahoo(data, interval);

        if (parsedData.length === 0) {
            throw new Error(`Gümüş (SI=F) için seçilen tarih aralığında veri bulunamadı.`);
        }
        
        return parsedData;
    },

    /**
     * Yahoo Finance JSON yanıtını düz bir objeler dizisine çevirir.
     * Geçersiz (null/NaN) içeren mumları otomatik atlar.
     * 
     * @param {Object} data - Yahoo Finance API'den dönen raw JSON
     * @param {string} interval - Çözünürlük
     * @returns {Array} Ayrıştırılmış veri dizisi
     */
    _parseYahoo(data, interval) {
        const result = data?.chart?.result?.[0];
        if (!result) return [];

        const timestamps = result.timestamp || [];
        const quote = result.indicators?.quote?.[0] || {};
        const { open = [], close = [], high = [], low = [], volume = [] } = quote;

        const isIntraday = ['1m', '5m', '15m', '30m', '1h', '4h'].includes(interval);

        // Modern Map ve Filter ile yapılandırma
        const parsed = timestamps.map((t, i) => {
            const o = parseFloat(open[i]);
            const c = parseFloat(close[i]);
            const h = parseFloat(high[i]);
            const l = parseFloat(low[i]);
            const v = parseFloat(volume[i] || 0);

            if (isNaN(o) || isNaN(c) || isNaN(h) || isNaN(l)) return null;

            const d = new Date(t * 1000);
            const dateStr = isIntraday
                ? d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
                : d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });

            return {
                date: dateStr,
                dateISO: d.toISOString(),
                open: o,
                high: h,
                low: l,
                close: c,
                volume: v
            };
        }).filter(Boolean); // null olan değerleri (geçersiz mumları) temizler

        if (interval === '4h') {
            return this._aggregateTo4h(parsed);
        }

        return parsed;
    },

    /** 
     * 1 saatlik mumları 4 saatlik mumlara dönüştürür.
     * @param {Array} candles - 1 saatlik veri seti
     * @returns {Array} 4 saatlik veri seti
     */
    _aggregateTo4h(candles) {
        const aggregated = [];
        for (let i = 0; i < candles.length; i += 4) {
            const chunk = candles.slice(i, i + 4);
            if (chunk.length === 0) break;
            
            aggregated.push({
                date: chunk[0].date,
                dateISO: chunk[0].dateISO,
                open: chunk[0].open,
                high: Math.max(...chunk.map(c => c.high)),
                low: Math.min(...chunk.map(c => c.low)),
                close: chunk[chunk.length - 1].close,
                volume: chunk.reduce((sum, c) => sum + c.volume, 0)
            });
        }
        return aggregated;
    }
};
