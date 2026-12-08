# Alejandro Ramírez: portfolio

A personal portfolio for a software engineer in Berlin. Backend services, automation, and infrastructure. Ex-founder. 42 Berlin.

## Pages

- `/` — short professional summary and contact links.
- `/work` — career timeline with roles, dates, and descriptions.

Both pages support `Accept: text/markdown`.

## Local development

```bash
npm install
npm run bootstrap
npm run dev
```

`npm run bootstrap` applies `seed/seed.json` to the local SQLite database with `--on-conflict skip`: it creates missing records and never overwrites existing ones. Start the site at `http://localhost:4321`.

See [PUBLISHING.md](PUBLISHING.md) for what to edit in the admin UI versus the repository.

## Verification

```bash
npm run typecheck
npm run build
npm test
```

## Technical stack

- Astro + EmDash CMS
- Node.js server adapter
- SQLite and local media storage
- Seeded CMS schema and fixtures in `seed/seed.json`; live content lives in the admin database
