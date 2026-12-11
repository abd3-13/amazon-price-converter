# Amazon Price Converter → ETB

A [Tampermonkey](https://www.tampermonkey.net/) userscript that shows Amazon prices converted to **ETB (Ethiopian Birr)** while keeping the original Amazon price visible.

## Install

Click the button below to install directly into Tampermonkey:

[![Install on Tampermonkey](https://img.shields.io/badge/Install%20on-Tampermonkey-blue?style=for-the-badge)](https://tampermonkey.net/?install=https://raw.githubusercontent.com/abd3-13/amazon-price-converter/main/Amazon-price-converter.userscript.js)

Or click the direct userscript link:

[**📥 Install Amazon-price-converter.user.js**](https://raw.githubusercontent.com/abd3-13/amazon-price-converter/main/Amazon-price-converter.userscript.js)

### How to install

You need a userscript manager extension installed first:

| Browser | Extension |
|---------|-----------|
| Chrome / Edge | [Tampermonkey](https://chrome.google.com/webstore/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) or [Violentmonkey](https://chrome.google.com/webstore/detail/violent-monkey/jinjaccalgkegednnccohejagnlnfdag) |
| Firefox | [Tampermonkey](https://addons.mozilla.org/firefox/addon/tampermonkey/) or [Violentmonkey](https://addons.mozilla.org/firefox/addon/violentmonkey/) |
| Safari | [Tampermonkey](https://www.tampermonkey.net/?browser=safari) or [Userscripts](https://apps.apple.com/app/userscripts/id1463298887) |

Once installed, click the **Install on Tampermonkey** button above. Your userscript manager will open and ask you to confirm the install.

If you already have a userscript manager and the button doesn't work, paste this URL into your manager's "Install from URL":

```
https://raw.githubusercontent.com/abd3-13/amazon-price-converter/main/Amazon-price-converter.userscript.js
```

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

Edit `Amazon-price-converter.userscript.js` and push changes to update the installed script for all users.
