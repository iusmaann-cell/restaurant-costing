# Restaurant Costing

Costing and price-setting app for multiple restaurants. Ingredient prices drive
recipe costs, recipe costs drive menu prices. See the 5-phase plan for the
roadmap; this repo currently contains **phase 1**.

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
