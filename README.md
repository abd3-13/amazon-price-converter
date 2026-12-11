# Amazon Price Converter → ETB

A [Tampermonkey](https://www.tampermonkey.net/) userscript that shows Amazon prices converted to **ETB (Ethiopian Birr)** while keeping the original Amazon price visible.

## Install

Click the button below to install directly into Tampermonkey:

[![Install on Tampermonkey](https://img.shields.io/badge/Install%20on-Tampermonkey-blue?style=for-the-badge)](https://raw.githubusercontent.com/abd3-13/amazon-price-converter/main/Amazon-price-converter.user.js)

## Supported Amazon marketplaces

`.com`, `.co.uk`, `.de`, `.fr`, `.it`, `.es`, `.ca`, `.co.jp`, `.in`, `.com.au`, `.ae`, `.sa`

## Features

- Converts Amazon prices to your chosen currency (default: **ETB**)
- Keeps the original Amazon price visible
- Adds a control panel (bottom-right) to switch currencies and view the exchange rate
- Auto-detects new prices as you browse (MutationObserver)
- Shows API status in the panel (live rate vs. fallback)
- Debug mode with verbose console logging

## Exchange rate sources

1. **croncopia.com** — live ETB rates, no API key required
2. **Dummy rate** (1.74) — testing fallback when the live API is down

## Debug mode

Open the control panel and click **Debug: OFF** to enable verbose console logging. Watch the browser console (F12 → Console) to see API calls, price parsing, and conversion details in real time.

## Development

```
git clone git@github.com:abd3-13/amazon-price-converter.git
cd amazon-price-converter
```

Edit `Amazon-price-converter.user.js` and push changes to update the installed script for all users.
