# Restaurant Costing

Costing and price-setting app for multiple restaurants. Ingredient prices drive
recipe costs, recipe costs drive menu prices. See the 5-phase plan for the
roadmap; this repo currently contains **phases 1 to 3**.

## Phase 1 features

- Owner login (single password)
- Restaurants (branches) with currency, GST % and target food cost %
- Units with automatic conversion (mg, g, kg, lb, oz, ml, l, gal, pcs, dozen)
- Suppliers
- Shared ingredient catalog: purchase unit + pack size, recipe unit, yield %
- Per-restaurant ingredient prices with full history (append-only)
- Quick price entry screen (type many prices, save at once)
- Excel bulk upload for ingredients and prices, with a row-by-row preview
  and validation before anything is saved
- Excel export of the catalog with current prices and unit costs

## Phase 2 features

- Prep items (sub-recipes made in batches: gravies, sauces, dough), nestable
  to any depth, with circular-recipe protection
- Menu items with per-serving recipes and the restaurants that sell them
- Recipe builder with live cost per line, share of cost, and missing-price
  warnings; costs use the selected restaurant's prices
- Cost per serving at every restaurant that sells an item
- Excel upload for prep items, menu items and recipes (one workbook, three
  sheets), plus download of current recipes for edit-and-reupload
- Menu cost export per restaurant (summary, line breakdown, prep costs)

## Unit conversions

Each ingredient has a purchase unit holding N items of a size (a carton of
10 × 1.5 kg), a recipe unit in any kind of unit, a density (g per ml, default
1) for weight ↔ volume, and an optional piece size (1 pcs = 150 g) for
count ↔ weight/volume. For a pack of several items, one piece defaults to one
item. Prep items have the same density and piece settings.

## Phase 3 features

- Per-restaurant GST %, whether menu prices include GST, and a rounding rule
  (round up / nearest / end in 9, to a step such as 10 or 100)
- Target food cost % per restaurant, per menu category, and per item
- Menu pricing screen: cost now, current price, food cost %, cost change since
  the price was set, suggested price, and bulk price entry
- Every saved price keeps a frozen snapshot of the recipe cost and the
  ingredient prices used; snapshot page compares it with today
- Price history per item; dashboard list of items above target
- Excel template/export and upload for menu prices

## Stack

Next.js 15 (App Router, server actions) · PostgreSQL · Prisma 7 (pg driver
adapter) · Tailwind CSS 4 · ExcelJS · Vitest

## Local development

```bash
cp .env.example .env.local     # set DATABASE_URL, ADMIN_PASSWORD, AUTH_SECRET
npm install
npx prisma migrate dev         # create tables
npm run seed                   # optional sample data
npm run dev
```

Tests: `npm test`

## Railway

One web service (this repo) plus a PostgreSQL database. Service variables:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `ADMIN_PASSWORD` | your login password |
| `AUTH_SECRET` | long random string |

`railway.json` builds with `npm run build` and starts with
`npm run start:prod`, which applies pending migrations before starting.

## How costs are calculated

A price is for **one purchase unit** (e.g. one 25 kg bag).

- recipe units per pack = pack size converted to the recipe unit (25 kg → 25,000 g)
- cost per recipe unit = price ÷ recipe units per pack
- cost per usable unit = cost per recipe unit ÷ (yield % ÷ 100)
- prep item cost per unit = batch cost ÷ batch yield
- recipe line cost = quantity (converted) × cost per usable unit of the component
