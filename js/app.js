/**
 * Ana Uygulama Kontrolcüsü
 * ==========================
 * Sadece Yahoo Finance Gümüş (SI=F)
 */
const App = {

    els: {},

    /* ===================== INIT ===================== */
    init() {
        this._cacheElements();
        this._populateAssets();
        this._populateIntervals();
        this._setDefaultDates();
        this._bindEvents();
    },

    _cacheElements() {
        const id = (s) => document.getElementById(s);
        this.els = {
            symbol:         id('asset-symbol'),
            dateStart:      id('date-start'),
            dateEnd:        id('date-end'),
            interval:       id('data-interval'),
            startPrice:     id('start-price'),
            lotCount:       id('lot-count'),
            percentage:     id('percentage'),
            tradeMultiplier:id('trade-multiplier'),
            simulateBtn:    id('simulate-btn'),
            welcome:        id('welcome-state'),
            loading:        id('loading-state'),
            results:        id('results-container'),
            summaryGrid:    id('summary-grid'),
            chartSubtitle:  id('chart-subtitle'),
            tradeCountBadge:id('trade-count-badge'),
            tbody:          id('transactions-body'),
            toastContainer: id('toast-container'),
        };
    },

    _populateAssets() {
        const sel = this.els.symbol;
        sel.innerHTML = '';
        for (const a of DataService.ASSETS) {
            sel.innerHTML += `<option value="${a.symbol}">${a.name} (${a.symbol})</option>`;
        }
    },

    _populateIntervals() {
        const sel = this.els.interval;
        sel.innerHTML = '';
        for (const iv of DataService.INTERVALS) {
            sel.innerHTML += `<option value="${iv.value}" ${iv.value === '1h' ? 'selected' : ''}>${iv.label}</option>`;
        }
    },

    _setDefaultDates() {
        const today = new Date();
        const twoWeeksAgo = new Date(today);
        twoWeeksAgo.setDate(today.getDate() - 14);
        this.els.dateEnd.value = this._toISO(today);
        this.els.dateStart.value = this._toISO(twoWeeksAgo);
    },

    _toISO(d) {
        return d.toISOString().split('T')[0];
    },

    _bindEvents() {
        this.els.simulateBtn.addEventListener('click', () => this._runSimulation());

        // Enter ile simülasyon başlatma
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && document.activeElement.tagName !== 'TEXTAREA') {
                this._runSimulation();
            }
        });
    },

    /* ===================== SİMÜLASYON ===================== */
    async _runSimulation() {
        // Validasyon
        const startPrice = parseFloat(this.els.startPrice.value);
        const lotCount   = parseInt(this.els.lotCount.value);
        const percentage = parseFloat(this.els.percentage.value);
        const tradeMultiplier = parseInt(this.els.tradeMultiplier.value) || 1;

        if (!startPrice || startPrice <= 0) return this._toast('Geçerli bir başlangıç fiyatı girin.', 'error');
        if (!lotCount   || lotCount   <  1) return this._toast('Geçerli bir lot sayısı girin.', 'error');
        if (!percentage || percentage <= 0) return this._toast('Geçerli bir yüzde değişim değeri girin.', 'error');
        if (tradeMultiplier < 1) return this._toast('İşlem çarpanı en az 1 olmalıdır.', 'error');

        const dateStart = this.els.dateStart.value;
        const dateEnd   = this.els.dateEnd.value;
        if (!dateStart || !dateEnd) return this._toast('Tarih aralığını belirleyin.', 'error');
        if (dateStart > dateEnd)    return this._toast('Başlangıç tarihi, bitiş tarihinden önce olmalı.', 'error');

        // UI: Loading
        this._showLoading();

        let priceData;
        try {
            const symbol   = this.els.symbol.value;
            const interval = this.els.interval.value;
            priceData = await DataService.fetchData(symbol, dateStart, dateEnd, interval);

            if (!priceData || priceData.length === 0) {
                throw new Error('Veri bulunamadı.');
            }
        } catch (err) {
            this._hideLoading();
            this._toast(err.message || 'Veri çekme hatası.', 'error');
            return;
        }

        // Simülasyonu çalıştır
        try {
            const simulator = new GridSimulator({ 
                startPrice, 
                startLots: lotCount, 
                percentage,
                tradeMultiplier 
            });
            const result = simulator.simulate(priceData);

            this._hideLoading();
            this._renderResults(priceData, result);
        } catch (err) {
            this._hideLoading();
            this._toast(err.message || 'Simülasyon hatası.', 'error');
        }
    },

    /* ===================== RENDER ===================== */
    /* ===================== RENDER ===================== */
    _renderResults(priceData, result) {
        this._renderSummaryCards(result.summary);

        // Grafik alt başlığı
        const sym = this.els.symbol.value;
        this.els.chartSubtitle.textContent = `${sym} · ${priceData.length} veri noktası`;

        // Grafik çizimi
        ChartManager.render('price-chart', priceData, result);

        // Tablo çizimi
        this._renderTradeTable(result.trades, result.summary);

        // Görünürlük
        this.els.welcome.classList.add('hidden');
        this.els.results.classList.remove('hidden');

        this._toast(`Simülasyon tamamlandı! ${result.summary.totalTrades} işlem bulundu.`, 'success');
    },

    _renderSummaryCards(s) {
        this.els.summaryGrid.innerHTML = '';
        const cards = [
            {
                emoji: '🔄', label: 'Toplam İşlem', value: s.totalTrades,
                subtitle: `${s.buyCount} alış · ${s.sellCount} satış`,
                accent: '#6366f1',
            },
            {
                emoji: '📦', label: 'Mevcut Lot', value: s.finalLots,
                subtitle: `En Az: ${s.minLots} · En Fazla: ${s.maxLots}`,
                accent: '#8b5cf6',
            },
            {
                emoji: '📏', label: 'Adım Büyüklüğü',
                value: '$' + s.stepSize.toFixed(2),
                subtitle: `%${s.percentage} × $${s.startPrice}`,
                accent: '#06b6d4',
            },
            {
                emoji: '💰', label: 'Net Nakit Akışı',
                value: (s.totalCashFlow >= 0 ? '+$' : '-$') + Math.abs(s.totalCashFlow).toFixed(2),
                cls: s.totalCashFlow >= 0 ? 'positive' : 'negative',
                subtitle: `Alış: $${s.totalBuyCost.toFixed(2)} · Satış: $${s.totalSellRevenue.toFixed(2)}`,
                accent: s.totalCashFlow >= 0 ? '#10b981' : '#ef4444',
            },
            {
                emoji: '🏦', label: 'Portföy Değeri',
                value: '$' + s.totalValue.toFixed(2),
                subtitle: `${s.finalLots} lot × $${s.lastPrice.toFixed(2)} + nakit`,
                accent: '#f59e0b',
            },
            {
                emoji: '📊', label: 'Net Kâr / Zarar',
                value: (s.netProfitLoss >= 0 ? '+$' : '-$') + Math.abs(s.netProfitLoss).toFixed(2),
                cls: s.netProfitLoss >= 0 ? 'positive' : 'negative',
                subtitle: `Başlangıç: $${s.initialPortfolioValue.toFixed(2)} · Max Yatırım: $${s.maxInvested.toFixed(2)}`,
                accent: s.netProfitLoss >= 0 ? '#10b981' : '#ef4444',
            },
        ];

        for (const c of cards) {
            const div = document.createElement('div');
            div.className = 'summary-card';
            div.style.setProperty('--card-accent', c.accent);
            div.innerHTML = `
                <div class="card-label"><span class="card-emoji">${c.emoji}</span>${c.label}</div>
                <div class="card-value ${c.cls || ''}">${c.value}</div>
                <div class="card-subtitle">${c.subtitle}</div>`;
            this.els.summaryGrid.appendChild(div);
        }
    },

    _renderTradeTable(trades, summary) {
        this.els.tradeCountBadge.textContent = `${summary.totalTrades} işlem`;
        this.els.tbody.innerHTML = '';

        for (const t of trades) {
            const tr = document.createElement('tr');
            const isBuy = t.type === 'ALIŞ';
            tr.innerHTML = `
                <td>${t.index}</td>
                <td>${t.date}</td>
                <td><span class="trade-type ${isBuy ? 'buy' : 'sell'}">${isBuy ? '▲' : '▼'} ${t.type}</span></td>
                <td class="price-cell">$${t.executionPrice.toFixed(2)}</td>
                <td class="price-cell">$${t.marketPrice.toFixed(2)}</td>
                <td>${t.lotsTraded}</td>
                <td>${t.remainingLots}</td>
                <td class="price-cell ${t.cashFlow >= 0 ? 'cash-positive' : 'cash-negative'}">
                    ${t.cashFlow >= 0 ? '+' : ''}$${t.cashFlow.toFixed(2)}
                </td>`;
            this.els.tbody.appendChild(tr);
        }
    },

    /* ===================== UI HELPERS ===================== */
    _showLoading() {
        this.els.welcome.classList.add('hidden');
        this.els.results.classList.add('hidden');
        this.els.loading.classList.remove('hidden');
        this.els.simulateBtn.disabled = true;
        this.els.simulateBtn.innerHTML = '<div class="btn-spinner"></div><span>Yükleniyor...</span>';
    },

    _hideLoading() {
        this.els.loading.classList.add('hidden');
        this.els.simulateBtn.disabled = false;
        this.els.simulateBtn.innerHTML = '<span class="btn-icon">🚀</span><span>SİMÜLE ET</span>';
    },

    /* ---- Toast Bildirimleri ---- */
    _toast(message, type = 'info') {
        const icons = { error: '❌', success: '✅', warning: '⚠️', info: 'ℹ️' };
        const div = document.createElement('div');
        div.className = `toast toast-${type}`;
        div.innerHTML = `
            <span class="toast-icon">${icons[type] || icons.info}</span>
            <span class="toast-message">${message}</span>`;
        this.els.toastContainer.appendChild(div);

        setTimeout(() => {
            div.style.opacity = '0';
            div.style.transform = 'translateX(40px)';
            div.style.transition = '0.4s ease';
            setTimeout(() => div.remove(), 400);
        }, 4000);
    },
};

/* ---- Uygulama Başlangıcı ---- */
document.addEventListener('DOMContentLoaded', () => App.init());
