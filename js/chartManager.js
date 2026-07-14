/**
 * Lightweight Charts Grafik Yöneticisi
 * ===========================
 * Fiyat grafiği, grid seviyeleri ve alım/satım işaretlerini yönetir.
 */
const ChartManager = {

    chart: null,
    candlestickSeries: null,

    /**
     * Grafiği oluşturur veya günceller.
     * @param {string} containerId  - Container div ID
     * @param {Array}  priceData - Fiyat verileri
     * @param {Object} simResult - Simülasyon sonuçları
     */
    render(containerId, priceData, simResult) {
        // Mevcut grafiği temizle
        if (this.chart) {
            this.chart.remove();
            this.chart = null;
        }

        const container = document.getElementById(containerId);
        container.innerHTML = ''; // İçeriği temizle

        // 1. Chart Objesini Oluştur
        this.chart = LightweightCharts.createChart(container, {
            layout: {
                background: { type: 'solid', color: 'transparent' },
                textColor: '#94a3b8',
            },
            grid: {
                vertLines: { color: 'rgba(255, 255, 255, 0.03)' },
                horzLines: { color: 'rgba(255, 255, 255, 0.03)' },
            },
            crosshair: {
                mode: LightweightCharts.CrosshairMode.Normal,
            },
            rightPriceScale: {
                borderColor: 'rgba(255, 255, 255, 0.1)',
            },
            timeScale: {
                borderColor: 'rgba(255, 255, 255, 0.1)',
                timeVisible: true,
                secondsVisible: false,
            },
            handleScroll: {
                mouseWheel: true,
                pressedMouseMove: true,
            },
            handleScale: {
                axisPressedMouseMove: true,
                mouseWheel: true,
                pinch: true,
            },
        });

        // ResizeObserver ile responsive yapma
        new ResizeObserver(entries => {
            if (entries.length === 0 || entries[0].target !== container) { return; }
            const newRect = entries[0].contentRect;
            this.chart.applyOptions({ width: newRect.width, height: newRect.height });
        }).observe(container);

        // 2. Mum (Candlestick) Serisini Ekle
        this.candlestickSeries = this.chart.addCandlestickSeries({
            upColor: '#10b981',
            downColor: '#ef4444',
            borderVisible: false,
            wickUpColor: '#10b981',
            wickDownColor: '#ef4444',
        });

        // Verileri zaman damgasına (saniye) çevir
        const chartData = priceData.map(d => ({
            time: Math.floor(new Date(d.dateISO).getTime() / 1000),
            open: d.open,
            high: d.high,
            low: d.low,
            close: d.close,
        }));

        // Zaten aynı timestamp'e sahip mükerrer veri olmaması gerekir, garantileyelim
        const uniqueData = [];
        const seenTimes = new Set();
        for (const d of chartData) {
            if (!seenTimes.has(d.time)) {
                uniqueData.push(d);
                seenTimes.add(d.time);
            }
        }

        // Veriyi seriye yükle
        this.candlestickSeries.setData(uniqueData);

        // 3. Alım / Satım İşaretlerini (Markers) Ekle
        const markers = [];
        if (simResult && simResult.trades) {
            for (const trade of simResult.trades) {
                const candle = priceData.find(d => d.date === trade.date);
                if (!candle) continue;

                const time = Math.floor(new Date(candle.dateISO).getTime() / 1000);
                
                if (trade.type === 'ALIŞ') {
                    markers.push({
                        time: time,
                        position: 'belowBar',
                        color: '#10b981',
                        shape: 'arrowUp',
                        text: `ALIŞ $${trade.executionPrice.toFixed(2)}`,
                    });
                } else {
                    markers.push({
                        time: time,
                        position: 'aboveBar',
                        color: '#ef4444',
                        shape: 'arrowDown',
                        text: `SATIŞ $${trade.executionPrice.toFixed(2)}`,
                    });
                }
            }
            
            // Markers zaman (time) damgasına göre artan şekilde sıralanmalıdır
            markers.sort((a, b) => a.time - b.time);
            this.candlestickSeries.setMarkers(markers);
        }

        // 4. Grid Seviyelerini Çiz (Price Lines)
        if (simResult && simResult.gridLevels) {
            for (const lvl of simResult.gridLevels) {
                this.candlestickSeries.createPriceLine({
                    price: lvl.price,
                    color: lvl.isBase ? '#00d4aa' : 'rgba(148, 163, 184, 0.4)',
                    lineWidth: lvl.isBase ? 2 : 1,
                    lineStyle: LightweightCharts.LineStyle.Dotted,
                    axisLabelVisible: true,
                    title: lvl.isBase ? 'BAŞLANGIÇ' : `L${lvl.level}`,
                });
            }
        }

        // Grafiği tüm veriyi sığdıracak şekilde ayarla
        this.chart.timeScale().fitContent();
    },

    /** Grafiği temizler */
    destroy() {
        if (this.chart) {
            this.chart.remove();
            this.chart = null;
        }
    },
};
