/**
 * Grid Trading Simülasyon Motoru
 * ==============================
 * Zigzag fiyat hareketlerinden kazanç stratejisi simülasyonu.
 *
 * Algoritma:
 * - Başlangıç fiyatına göre sabit aralıklı fiyat seviyeleri (grid) oluşturulur.
 * - Fiyat bir üst seviyeye geçtiğinde SATIŞ, alt seviyeye düştüğünde ALIŞ yapılır.
 * - Her seviye geçişinde 1 lot işlem gerçekleştirilir.
 */
class GridSimulator {
    /**
     * @param {Object} config
     * @param {number|string} config.startPrice  - Grid merkez fiyatı
     * @param {number|string} config.startLots   - Başlangıç lot sayısı
     * @param {number|string} config.percentage  - Grid adım yüzdesi
     */
    constructor(config) {
        this.startPrice = parseFloat(config.startPrice);
        this.startLots = parseInt(config.startLots, 10);
        this.percentage = parseFloat(config.percentage);
        this.tradeMultiplier = parseInt(config.tradeMultiplier || 1, 10);
        this.stepSize = this.startPrice * (this.percentage / 100);
    }

    /**
     * Fiyata göre grid seviyesini hesaplar.
     * Seviye 0 = başlangıç fiyatı.
     * Pozitif = yukarı (satış bölgesi), Negatif = aşağı (alış bölgesi).
     * @param {number} price 
     * @returns {number}
     */
    getLevel(price) {
        const diff = price - this.startPrice;
        if (diff >= 0) {
            return Math.floor(diff / this.stepSize);
        }
        return -Math.floor(Math.abs(diff) / this.stepSize);
    }

    /** 
     * Grid seviyesinin fiyatını döndürür 
     * @param {number} level
     * @returns {number}
     */
    getLevelPrice(level) {
        return this.startPrice + level * this.stepSize;
    }

    /**
     * Simülasyonu çalıştırır.
     * @param {Array<{date:string, open:number, high:number, low:number, close:number}>} priceData
     * @returns {Object} Simülasyon sonuçları
     */
    simulate(priceData) {
        if (!priceData || priceData.length === 0) {
            throw new Error('Fiyat verisi bulunamadı.');
        }

        let currentLots = this.startLots;
        let lastExecutedLevel = 0; // Başlangıçta seviye 0'dayız
        
        let totalCashFlow = 0;
        let totalBuyCost = 0;
        let totalSellRevenue = 0;
        let buyCount = 0;
        let sellCount = 0;
        const trades = [];

        let minLots = currentLots;
        let maxLots = currentLots;

        let isFirstCandle = true;
        let prevPrice = this.startPrice; // Önceki fiyat olarak başlangıcı alıyoruz

        for (const data of priceData) {
            const { open: o, high: h, low: l, close: c } = data;

            if (o == null || isNaN(o) || h == null || isNaN(h) ||
                l == null || isNaN(l) || c == null || isNaN(c)) continue;

            const isGreen = c >= o;
            let path;
            
            if (isFirstCandle) {
                // İlk mumda open ile başlıyoruz
                path = isGreen ? [o, l, h, c] : [o, h, l, c];
                isFirstCandle = false;
            } else {
                // Sonraki mumlarda bir önceki mumun kapanışından direkt low/high'a geçişi kaçırmamak için o da eklenebilir,
                // Ancak o mumun içi zaten [o, l, h, c] şeklinde de gezilebilir.
                path = isGreen ? [o, l, h, c] : [o, h, l, c];
            }

            for (const currentPrice of path) {
                // Fiyat yukarı gidiyorsa ve üstteki grid çizgisine ulaştıysa (SATIŞ)
                while (currentPrice >= this.getLevelPrice(lastExecutedLevel + 1)) {
                    lastExecutedLevel++;
                    const execPrice = this.getLevelPrice(lastExecutedLevel);
                    const cashValue = execPrice * this.tradeMultiplier;
                    
                    currentLots -= this.tradeMultiplier;
                    if (currentLots < minLots) minLots = currentLots;

                    totalCashFlow += cashValue;
                    totalSellRevenue += cashValue;
                    sellCount++;

                    trades.push({
                        index: trades.length + 1,
                        date: data.date,
                        type: 'SATIŞ',
                        executionPrice: execPrice,
                        marketPrice: currentPrice,
                        lotsTraded: this.tradeMultiplier,
                        remainingLots: currentLots,
                        cashFlow: totalCashFlow,
                        level: lastExecutedLevel
                    });
                }

                // Fiyat aşağı gidiyorsa ve alttaki grid çizgisine ulaştıysa (ALIŞ)
                while (currentPrice <= this.getLevelPrice(lastExecutedLevel - 1)) {
                    lastExecutedLevel--;
                    const execPrice = this.getLevelPrice(lastExecutedLevel);
                    const cashValue = execPrice * this.tradeMultiplier;
                    
                    currentLots += this.tradeMultiplier;
                    if (currentLots > maxLots) maxLots = currentLots;

                    totalCashFlow -= cashValue;
                    totalBuyCost += cashValue;
                    buyCount++;

                    trades.push({
                        index: trades.length + 1,
                        date: data.date,
                        type: 'ALIŞ',
                        executionPrice: execPrice,
                        marketPrice: currentPrice,
                        lotsTraded: this.tradeMultiplier,
                        remainingLots: currentLots,
                        cashFlow: totalCashFlow,
                        level: lastExecutedLevel
                    });
                }
            }
        }

        // Son fiyat ve portföy özeti
        const lastPrice = priceData[priceData.length - 1].close;
        const initialPortfolioValue = this.startLots * this.startPrice;
        
        let currentInvested = initialPortfolioValue;
        let maxInvested = currentInvested;
        
        // Simülasyon döngüsü için max yatırım hesabını düzeltelim
        // maxInvested değerini aslında her işlemden sonra bulmalıyız, ancak
        // totalCashFlow değerini kümülatif tuttuğumuz için trades dizisinden geçerek de bulabiliriz.
        for (const trade of trades) {
            const investedAtTrade = initialPortfolioValue - trade.cashFlow;
            if (investedAtTrade > maxInvested) {
                maxInvested = investedAtTrade;
            }
        }

        const finalPortfolioValue = currentLots * lastPrice;
        const totalValue = finalPortfolioValue + totalCashFlow;
        const netProfitLoss = totalValue - initialPortfolioValue;

        return {
            trades,
            summary: {
                totalTrades: trades.length,
                buyCount,
                sellCount,
                startLots: this.startLots,
                finalLots: currentLots,
                minLots,
                maxLots,
                lotChange: currentLots - this.startLots,
                totalCashFlow,
                totalBuyCost,
                totalSellRevenue,
                initialPortfolioValue,
                maxInvested,
                finalPortfolioValue,
                totalValue,
                netProfitLoss,
                startPrice: this.startPrice,
                lastPrice,
                stepSize: this.stepSize,
                percentage: this.percentage
            },
            gridLevels: this._calculateGridLevels(priceData)
        };
    }

    /** 
     * Grafik için görünür grid seviyelerini hesaplar 
     * (min-max taramasını optimize eder)
     */
    _calculateGridLevels(priceData) {
        let minPrice = Infinity;
        let maxPrice = -Infinity;

        // Tek döngüde min ve max bul
        for (const d of priceData) {
            if (d.close != null && !isNaN(d.close)) {
                if (d.close < minPrice) minPrice = d.close;
                if (d.close > maxPrice) maxPrice = d.close;
            }
        }

        if (minPrice === Infinity) return [];

        const margin = this.stepSize;
        const levels = [];
        
        let lvl = Math.floor((minPrice - margin - this.startPrice) / this.stepSize);
        const maxLvl = Math.ceil((maxPrice + margin - this.startPrice) / this.stepSize);

        while (lvl <= maxLvl) {
            const p = this.getLevelPrice(lvl);
            if (p >= minPrice - margin && p <= maxPrice + margin) {
                levels.push({ level: lvl, price: p, isBase: lvl === 0 });
            }
            lvl++;
        }
        return levels;
    }
}
