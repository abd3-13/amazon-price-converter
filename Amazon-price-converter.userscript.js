// ==UserScript==
// @name         Amazon Price Converter → ETB
// @namespace    https://example.local/
// @version      2.0.0
// @description  Show Amazon prices in ETB while keeping the original Amazon price.
// @match        https://www.amazon.com/*
// @match        https://www.amazon.co.uk/*
// @match        https://www.amazon.de/*
// @match        https://www.amazon.fr/*
// @match        https://www.amazon.it/*
// @match        https://www.amazon.es/*
// @match        https://www.amazon.ca/*
// @match        https://www.amazon.co.jp/*
// @match        https://www.amazon.in/*
// @match        https://www.amazon.com.au/*
// @match        https://www.amazon.ae/*
// @match        https://www.amazon.sa/*
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @connect      croncopia.com
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';

    const CONFIG = {
        defaultCurrency: 'ETB',
        rateCacheHours: 12,
        decimals: 0,
        dummyRate: 1.74,   // dummy rate for testing when APIs fail
        debug: false     // set true to enable verbose console logging
    };

    const CURRENCIES = {
        ETB: 'Birr',
        USD: 'US Dollar',
        EUR: 'Euro',
        GBP: 'British Pound',
        INR: 'Indian Rupee',
        CAD: 'Canadian Dollar',
        AUD: 'Australian Dollar',
        JPY: 'Japanese Yen',
        CNY: 'Chinese Yuan',
        AED: 'UAE Dirham',
        SAR: 'Saudi Riyal',
        CHF: 'Swiss Franc',
        SEK: 'Swedish Krona',
        NOK: 'Norwegian Krone',
        DKK: 'Danish Krone',
        NZD: 'New Zealand Dollar'
    };

    const MARKETPLACE_CURRENCIES = {
        'amazon.com': 'USD',
        'amazon.co.uk': 'GBP',
        'amazon.de': 'EUR',
        'amazon.fr': 'EUR',
        'amazon.it': 'EUR',
        'amazon.es': 'EUR',
        'amazon.ca': 'CAD',
        'amazon.co.jp': 'JPY',
        'amazon.in': 'INR',
        'amazon.com.au': 'AUD',
        'amazon.ae': 'AED',
        'amazon.sa': 'SAR'
    };

    let targetCurrency =
        localStorage.getItem('amazonPriceConverterCurrency') ||
        CONFIG.defaultCurrency;

    CONFIG.debug =
        localStorage.getItem('amazonPriceConverterDebug') === 'true' ||
        CONFIG.debug;

    let rates = {};
    let processing = false;
    let processTimer = null;
    let apiSource = null;       // which API was last tried
    let lastApiError = null;    // last API error message

    /*
     * ------------------------------------------------------------
     * DEBUG
     * ------------------------------------------------------------
     */

    function debug(...args) {
        if (!CONFIG.debug) {
            return;
        }
        console.log(
            '[APC][DEBUG]',
            ...args
        );
    }

    function toggleDebug() {
        CONFIG.debug = !CONFIG.debug;
        localStorage.setItem(
            'amazonPriceConverterDebug',
            CONFIG.debug
        );
        debug('Debug mode:', CONFIG.debug ? 'ON' : 'OFF');
        updatePanel();
    }

    /*
     * ------------------------------------------------------------
     * CSS
     * ------------------------------------------------------------
     */

    GM_addStyle(`
        .apc-converted-price {
            display: block !important;
            margin-top: 2px !important;
            color: #067d62 !important;
            font-size: 0.95em !important;
            font-weight: 600 !important;
            line-height: 1.3 !important;
            white-space: nowrap !important;
        }

        #apc-panel {
            position: fixed;
            right: 18px;
            bottom: 18px;
            z-index: 2147483647;
            background: #fff;
            color: #111;
            border: 1px solid #aaa;
            border-radius: 8px;
            box-shadow: 0 3px 15px rgba(0,0,0,.25);
            padding: 10px 12px;
            width: 205px;
            font-family: Arial, sans-serif;
            font-size: 13px;
        }

        #apc-panel-title {
            font-weight: bold;
            margin-bottom: 7px;
        }

        #apc-panel select {
            width: 100%;
            box-sizing: border-box;
            padding: 5px;
            margin-top: 4px;
            border: 1px solid #888;
            border-radius: 4px;
            background: #fff;
            color: #111;
        }

        #apc-rate {
            margin-top: 7px;
            font-size: 11px;
            color: #555;
        }

        #apc-status {
            margin-top: 4px;
            font-size: 11px;
            color: #666;
        }

        #apc-api {
            margin-top: 4px;
            font-size: 10px;
            padding: 3px 6px;
            border-radius: 4px;
            border: 1px solid #ccc;
            background: #fafafa;
            color: #444;
            word-break: break-all;
        }

        #apc-api.ok {
            background: #e6f4ea;
            border-color: #6fbf73;
            color: #2e7d32;
        }

        #apc-api.fail {
            background: #fdecea;
            border-color: #e57373;
            color: #c62828;
        }
    `);

    /*
     * ------------------------------------------------------------
     * MARKETPLACE / CURRENCY DETECTION
     * ------------------------------------------------------------
     */

    function getMarketplaceCurrency() {
        const host = location.hostname
            .replace(/^www\./, '')
            .toLowerCase();

        const currency = MARKETPLACE_CURRENCIES[host] || 'USD';

        debug('Marketplace currency detected:', currency, 'for host:', host);

        return currency;
    }

    function detectCurrency(text) {
        if (!text) {
            return getMarketplaceCurrency();
        }

        text = text.trim();

        if (/₹/.test(text)) return 'INR';
        if (/€/.test(text)) return 'EUR';
        if (/£/.test(text)) return 'GBP';
        if (/AED/i.test(text)) return 'AED';
        if (/SAR/i.test(text)) return 'SAR';
        if (/CHF/i.test(text)) return 'CHF';
        if (/C\$|CA\$/i.test(text)) return 'CAD';
        if (/A\$|AU\$/i.test(text)) return 'AUD';
        if (/¥/.test(text)) {
            return location.hostname.includes('amazon.co.jp')
                ? 'JPY'
                : 'CNY';
        }
        if (/\$/.test(text)) {
            return getMarketplaceCurrency();
        }

        const detected = getMarketplaceCurrency();

        debug('Currency detection fallback:', detected);

        return detected;
    }

    /*
     * ------------------------------------------------------------
     * PRICE PARSING
     * ------------------------------------------------------------
     */

    function parsePrice(text, currency) {
        if (!text) {
            debug('parsePrice: no text, returning null');
            return null;
        }

        debug('parsePrice: raw text:', text, '| currency:', currency);

        let value = text.trim();

        /*
         * Remove currency symbols and spaces.
         */
        value = value
            .replace(/₹/g, '')
            .replace(/€/g, '')
            .replace(/£/g, '')
            .replace(/\$/g, '')
            .replace(/¥/g, '')
            .replace(/C\$|CA\$|A\$|AU\$/gi, '')
            .replace(/AED|SAR|CHF|ETB/gi, '')
            .replace(/\s/g, '');

        /*
         * Indian / European decimal handling.
         */
        if (currency === 'EUR') {
            if (value.includes(',') && value.includes('.')) {
                value = value.replace(/\./g, '').replace(',', '.');
            } else {
                value = value.replace(',', '.');
            }
        } else {
            /*
             * INR, USD, GBP, CAD, AUD, etc.
             */
            value = value.replace(/,/g, '');
        }

        const result = Number.parseFloat(value);

        debug(
            'parsePrice: cleaned value:', value,
            '| result:', result
        );

        return Number.isFinite(result) ? result : null;
    }

    function formatNumber(value) {
        return new Intl.NumberFormat('en-US', {
            minimumFractionDigits: CONFIG.decimals,
            maximumFractionDigits: CONFIG.decimals
        }).format(value);
    }

    /*
     * ------------------------------------------------------------
     * EXCHANGE RATE CACHE
     * ------------------------------------------------------------
     */

    function cacheKey(from, to) {
        return `apc_rate_${from}_${to}`;
    }

    function getCachedRate(from, to) {
        try {
            const raw = localStorage.getItem(cacheKey(from, to));

            if (!raw) return null;

            const data = JSON.parse(raw);

            if (!data.rate || !data.timestamp) {
                return null;
            }

            const age = Date.now() - data.timestamp;

            if (
                age >
                CONFIG.rateCacheHours * 60 * 60 * 1000
            ) {
                return null;
            }

            return data.rate;
        } catch {
            return null;
        }
    }

    function saveCachedRate(from, to, rate) {
        try {
            localStorage.setItem(
                cacheKey(from, to),
                JSON.stringify({
                    rate,
                    timestamp: Date.now()
                })
            );
        } catch {
            // Ignore localStorage errors.
        }
    }

    /*
     * ------------------------------------------------------------
     * HTTP
     * ------------------------------------------------------------
     */

    function requestJSON(url) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: 10000,

                onload(response) {
                    if (
                        response.status < 200 ||
                        response.status >= 300
                    ) {
                        reject(
                            new Error(
                                `HTTP ${response.status}`
                            )
                        );
                        return;
                    }

                    try {
                        resolve(
                            JSON.parse(
                                response.responseText
                            )
                        );
                    } catch (error) {
                        reject(error);
                    }
                },

                onerror() {
                    reject(
                        new Error(
                            'Network request failed'
                        )
                    );
                },

                ontimeout() {
                    reject(
                        new Error(
                            'Request timed out'
                        )
                    );
                }
            });
        });
    }

    /*
     * ------------------------------------------------------------
     * EXCHANGE RATE
     * ------------------------------------------------------------
     */

    async function getRate(from, to) {
        debug('getRate: requested', from, '->', to);

        if (from === to) {
            debug('getRate: same currency, returning 1');
            return 1;
        }

        const key = `${from}_${to}`;

        if (rates[key]) {
            debug('getRate: using in-memory rate:', rates[key]);
            return rates[key];
        }

        const cached = getCachedRate(from, to);

        if (cached) {
            rates[key] = cached;
            debug('getRate: using cached rate:', cached);
            return cached;
        }

        /*
         * Live API: croncopia.com (no API key, ETB base)
         * Response: {"base": "ETB", "rates": {"USD": 0.00619, ...}}
         *         rates[X] = units of X per 1 ETB
         */
        try {
            apiSource = 'croncopia.com';
            lastApiError = null;

            debug('getRate: calling croncopia API');
            const data = await requestJSON(
                'https://croncopia.com/api/exchange/ETB.json'
            );

            if (data && data.rates && typeof data.rates === 'object') {
                const cronRates = data.rates;
                let rate;

                if (from === 'ETB') {
                    // 1 ETB = cronRates[to] of `to`
                    rate = cronRates[to];
                } else if (to === 'ETB') {
                    // cronRates[from] = units of `from` per 1 ETB
                    // so 1 `from` = 1 / cronRates[from] ETB
                    rate = 1 / cronRates[from];
                } else {
                    // both non-ETB: rate = cronRates[to] / cronRates[from]
                    rate = cronRates[to] / cronRates[from];
                }

                if (
                    rate &&
                    typeof rate === 'number' &&
                    Number.isFinite(rate) &&
                    rate > 0
                ) {
                    rates[key] = rate;
                    saveCachedRate(from, to, rate);

                    lastApiError = null;
                    debug('getRate: croncopia API success:', rate);

                    return rate;
                }

                lastApiError =
                    'croncopia returned invalid rate';
                debug('getRate: croncopia API returned invalid rate');
            } else {
                lastApiError =
                    'croncopia returned invalid data';
                debug('getRate: croncopia API returned invalid data');
            }
        } catch (error) {
            lastApiError =
                'croncopia failed: ' + error.message;
            debug('getRate: croncopia API failed:', error);
        }

        /*
         * Dummy fallback so the conversion still works for testing
         * when the live API is down.
         */
        if (lastApiError) {
            debug('getRate: falling back to dummy rate:', dummyRate);
        }

        const dummyRate = CONFIG.dummyRate;

        rates[key] = dummyRate;
        saveCachedRate(from, to, dummyRate);

        debug('getRate: using dummy rate:', dummyRate);

        return dummyRate;
    }

    /*
     * ------------------------------------------------------------
     * AMAZON PRICE PROCESSING
     * ------------------------------------------------------------
     */

    async function processPrice(priceContainer) {
        if (!priceContainer) {
            debug('processPrice: no container');
            return;
        }

        debug('processPrice: examining container:', priceContainer);

        /*
         * IMPORTANT:
         *
         * Only .a-price itself gets marked.
         * We never mark .a-offscreen,
         * .a-price-whole or .a-price-fraction.
         */

        if (
            priceContainer.dataset.apcConverted === 'true'
        ) {
            debug('processPrice: already converted, skipping');
            return;
        }

        const originalPriceElement =
            priceContainer.querySelector(
                ':scope > .a-offscreen'
            );

        if (!originalPriceElement) {
            debug('processPrice: no .a-offscreen found, skipping');
            return;
        }

        const originalText =
            originalPriceElement.textContent.trim();

        if (!originalText) {
            debug('processPrice: empty text, skipping');
            return;
        }

        debug('processPrice: found price text:', originalText);

        const sourceCurrency =
            detectCurrency(originalText);

        debug('processPrice: detected source currency:', sourceCurrency);

        const price =
            parsePrice(
                originalText,
                sourceCurrency
            );

        if (
            price === null ||
            price <= 0 ||
            !Number.isFinite(price)
        ) {
            debug('processPrice: invalid price parsed:', price);
            return;
        }

        debug('processPrice: parsed price:', price);

        if (sourceCurrency === targetCurrency) {
            debug('processPrice: source equals target, skipping conversion');
            priceContainer.dataset.apcConverted = 'true';
            return;
        }

        const rate =
            await getRate(
                sourceCurrency,
                targetCurrency
            );

        if (!rate) {
            debug('processPrice: no rate available, skipping');
            return;
        }

        debug('processRate: rate for', sourceCurrency, '->', targetCurrency, 'is', rate);

        const converted =
            price * rate;

        debug('processPrice: converted:', price, '*', rate, '=', converted);

        /*
         * Check again in case another observer cycle
         * processed this element while the request ran.
         */

        if (
            priceContainer.querySelector(
                ':scope > .apc-converted-price'
            )
        ) {
            return;
        }

        const convertedElement =
            document.createElement('span');

        convertedElement.className =
            'apc-converted-price';

        convertedElement.textContent =
            `≈ ${formatNumber(converted)} ${targetCurrency}`;

        convertedElement.title =
            `1 ${sourceCurrency} = ${rate} ${targetCurrency}`;

        /*
         * Put our conversion AFTER the entire Amazon
         * price component.
         */
        priceContainer.insertAdjacentElement(
            'afterend',
            convertedElement
        );

        priceContainer.dataset.apcConverted = 'true';
    }

    async function processAllPrices() {
        if (processing) {
            debug('processAllPrices: already processing, skipping');
            return;
        }

        processing = true;

        try {
            /*
             * THIS is now the primary Amazon selector.
             *
             * Example:
             *
             * <span class="a-price">
             *     <span class="a-offscreen">₹474</span>
             *     ...
             * </span>
             */
            const prices = [
                ...document.querySelectorAll(
                    '.a-price'
                )
            ];

            debug('processAllPrices: found', prices.length, 'price elements');

            await Promise.allSettled(
                prices.map(processPrice)
            );

            updatePanel();
        } finally {
            processing = false;
        }
    }

    /*
     * ------------------------------------------------------------
     * CLEANUP
     * ------------------------------------------------------------
     */

    function clearConversions() {
        const count =
            document.querySelectorAll(
                '.apc-converted-price'
            ).length;

        debug('clearConversions: removing', count, 'converted prices');

        document
            .querySelectorAll(
                '.apc-converted-price'
            )
            .forEach(element => {
                element.remove();
            });

        document
            .querySelectorAll(
                '[data-apc-converted="true"]'
            )
            .forEach(element => {
                delete element.dataset.apcConverted;
            });
    }

    /*
     * ------------------------------------------------------------
     * CONTROL PANEL
     * ------------------------------------------------------------
     */

    function createPanel() {
        if (
            document.getElementById(
                'apc-panel'
            )
        ) {
            return;
        }

        const panel =
            document.createElement('div');

        panel.id = 'apc-panel';

        const title =
            document.createElement('div');

        title.id =
            'apc-panel-title';

        title.textContent =
            'Amazon Price Converter';

        const label =
            document.createElement('label');

        label.textContent =
            'Display currency:';

        const select =
            document.createElement('select');

        for (
            const [code, name]
            of Object.entries(CURRENCIES)
        ) {
            const option =
                document.createElement('option');

            option.value = code;

            option.textContent =
                `${code} — ${name}`;

            if (
                code === targetCurrency
            ) {
                option.selected = true;
            }

            select.appendChild(option);
        }

        select.addEventListener(
            'change',
            async () => {
                targetCurrency =
                    select.value;

                localStorage.setItem(
                    'amazonPriceConverterCurrency',
                    targetCurrency
                );

                rates = {};

                clearConversions();

                updatePanel();

                await processAllPrices();
            }
        );

        const debugBtn =
            document.createElement('button');

        debugBtn.textContent =
            CONFIG.debug ? 'Debug: ON' : 'Debug: OFF';

        debugBtn.style.marginTop = '4px';
        debugBtn.style.padding = '4px 8px';
        debugBtn.style.fontSize = '11px';
        debugBtn.style.cursor = 'pointer';
        debugBtn.style.background = CONFIG.debug ? '#ffeb3b' : '#fff';
        debugBtn.style.border = '1px solid #888';
        debugBtn.style.borderRadius = '4px';
        debugBtn.style.width = '100%';
        debugBtn.style.boxSizing = 'border-box';

        debugBtn.addEventListener('click', () => {
            toggleDebug();
            debugBtn.textContent =
                CONFIG.debug ? 'Debug: ON' : 'Debug: OFF';
            debugBtn.style.background = CONFIG.debug ? '#ffeb3b' : '#fff';
        });

        const rate =
            document.createElement('div');

        rate.id = 'apc-rate';

        const status =
            document.createElement('div');

        status.id = 'apc-status';

        status.textContent =
            'Scanning Amazon prices…';

        panel.appendChild(title);
        panel.appendChild(label);
        panel.appendChild(select);
        panel.appendChild(rate);
        panel.appendChild(status);

        const api =
            document.createElement('div');

        api.id = 'apc-api';
        api.textContent =
            'API: not yet checked';

        panel.appendChild(api);

        document.body.appendChild(panel);
    }

    function updatePanel() {
        const rateElement =
            document.getElementById(
                'apc-rate'
            );

        const statusElement =
            document.getElementById(
                'apc-status'
            );

        const apiElement =
            document.getElementById(
                'apc-api'
            );

        if (
            !rateElement ||
            !statusElement
        ) {
            return;
        }

        const source =
            getMarketplaceCurrency();

        const key =
            `${source}_${targetCurrency}`;

        const rate =
            rates[key];

        if (
            source === targetCurrency
        ) {
            rateElement.textContent =
                `Amazon currency: ${source}`;
        } else if (rate) {
            rateElement.textContent =
                `1 ${source} = ${formatNumber(rate)} ${targetCurrency}`;
        } else {
            rateElement.textContent =
                `Rate: loading…`;
        }

        const count =
            document.querySelectorAll(
                '.apc-converted-price'
            ).length;

        statusElement.textContent =
            `${count} price${count === 1 ? '' : 's'} converted`;

        if (apiElement) {
            if (apiSource === null) {
                apiElement.textContent =
                    'API: not yet checked';
                apiElement.className =
                    '';
            } else if (lastApiError) {
                apiElement.textContent =
                    `API: ${apiSource} failed — ${lastApiError}`;
                apiElement.className =
                    'fail';
            } else {
                apiElement.textContent =
                    `API: ${apiSource} OK`;
                apiElement.className =
                    'ok';
            }
        }
    }

    /*
     * ------------------------------------------------------------
     * MUTATION OBSERVER
     * ------------------------------------------------------------
     */

    function startObserver() {
        const observer =
            new MutationObserver(
                mutations => {
                    try {
                        debug(
                            'Observer: received',
                            mutations.length,
                            'mutation(s)'
                        );

                        for (
                            const mutation
                            of mutations
                        ) {
                            debug(
                                'Observer: mutation type:',
                                mutation.type,
                                '| target:',
                                mutation.target?.className ||
                                    mutation.target
                            );
                        }

                        let changed = false;

                        for (
                            const mutation
                            of mutations
                        ) {
                            if (
                                (mutation.type === 'childList' &&
                                 mutation.addedNodes.length) ||
                                mutation.type === 'characterData' ||
                                mutation.type === 'attributes'
                            ) {
                                changed = true;
                                break;
                            }
                        }

                        if (!changed) {
                            debug(
                                'Observer: no relevant changes, skipping'
                            );
                            return;
                        }

                        debug(
                            'Observer: relevant change detected, scheduling rescan'
                        );

                        clearTimeout(
                            processTimer
                        );

                        processTimer =
                            setTimeout(
                                () => {
                                    processAllPrices();
                                },
                                800
                            );
                    } catch (error) {
                        debug('Observer callback error:', error);
                    }
                }
            );

        observer.observe(
            document.body,
            {
                childList: true,
                subtree: true,
                characterData: true,
                attributes: true,
                attributeFilter: ['class']
            }
        );
    }

    /*
     * ------------------------------------------------------------
     * NAVIGATION
     * ------------------------------------------------------------
     */

    function monitorNavigation() {
        let lastURL =
            location.href;

        setInterval(() => {
            if (
                location.href !== lastURL
            ) {
                lastURL =
                    location.href;

                clearConversions();

                setTimeout(
                    processAllPrices,
                    500
                );
            }
        }, 500);
    }

    /*
     * ------------------------------------------------------------
     * INITIALIZATION
     * ------------------------------------------------------------
     */

    function initialize() {
        if (!document.body) {
            setTimeout(
                initialize,
                50
            );
            return;
        }

        debug('Initializing Amazon Price Converter');
        debug('Target currency:', targetCurrency);
        debug('Debug mode:', CONFIG.debug ? 'ON' : 'OFF');

        createPanel();

        processAllPrices();

        startObserver();

        monitorNavigation();
    }

    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            initialize,
            { once: true }
        );
    } else {
        initialize();
    }

})();
