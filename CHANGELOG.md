# Changelog

All notable changes to this project will be documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.4.0] - 2026-12-20

### Fixed

- Supplying a missing coding system preserves the nested edition. Changing the source system or vocabulary clears a stale edition. An explicit `version` still takes precedence.
- FHIR resolvers now validate JavaScript inputs before sending a request. Pass native booleans for flags and an integer from 1 to 20 for `recommendationsLimit`.

### Added

- Use `fhirExpansionProperties` to read properties from R4/R4B expansion extensions or R5 native fields, including repeated properties and typed values.
- Use `fhirConceptMapReference` to read bare or versioned ConceptMap URLs from translation matches. The map version stays separate from the target coding's vocabulary release.

## [1.3.0] - 2026-12-19

### Added

- Set `resolutionMode` to `exact` on any FHIR resolver to disable semantic fallback.
- Use `selectionPolicy: 'contextual'` to rank CodeableConcept candidates. Responses expose selection evidence, resolution reasons and alternative mappings. Existing defaults are unchanged.
- CodeableConcept requests can supply an empty coding list with nonblank text.

### Compatibility

- For users calling raw FHIR `$lookup`, the README covers both legacy and updated property types. The SDK resolvers continue to use the REST response envelope.

## [1.2.0] - 2026-12-19

This release supersedes the GitHub-only 2.0.0 and 2.0.1 builds. It retains the behavior of 2.0.1 and continues the npm 1.x series.

### Autocomplete migration from 1.1.1

- Autocomplete now uses `/search/autocomplete`. Remove `includeContext` and read `suggestion`, `type` and `count` from each entry. Use `search.basic()` when you need concept records or identifiers. The response includes `page_size`.
- Use `domainIds` for filtering. The deprecated `domains` alias still works.

### Security

- Updated the development lockfile to Vite 8.4.4 and semver 7.8.6.
- Updated Vitest and its coverage provider to 4.1.12 or later and enforced
  patched Vite and source-map-js versions in development tooling.
- Added `npm run audit:dependencies` to CI to audit the full lockfile,
  including development and optional dependencies.

### Added

- All three FHIR resolvers accept `vocabRelease` for one request and `version` for the coding's source edition. Results expose `meta.omop_version` and `meta.fhir_id` alongside `meta.vocab_release`.

- `RelationshipFilter.targetVocabularies` restricts an advanced-search
  relationship filter to targets in the given vocabularies (for example,
  concepts that map to SNOMED).

### Fixed

- The SDK version and default User-Agent match the package version.

- The client now sends `vocabVersion` using `X-Vocab-Release`. Explicit request selectors take precedence over the client default. Previously, a request for a historical release could return the current mapping.

- The live exact-match search smoke test now tolerates rate-limit responses
  from its no-retry client, matching the other live API smoke tests.

- Corrected `format:check` to use Biome's supported read-only formatting command.

- `RelationshipFilter.direction` now accepts `'both'`, which the API has
  always supported.

## [1.1.1] - 2026-09-07

### Changed

- Autocomplete now models the API's flat seven-field suggestion entries,
  supports `domainIds` and `includeContext`, and maps the deprecated `domains`
  option to `domain_ids`.
- Similarity search now exposes the API's complete option set, pagination and
  source-concept metadata, score omission, explanations, and degraded/lower-
  bound result indicators. Its documented default algorithm is `semantic`.

### Fixed

- `mappings.map()` now types the API's actual per-source result: required
  `unmapped_sources` and `summary` fields replace the never-emitted
  `failed_mappings` shape. The unsupported `summary` field was removed from
  `mappings.get()` results.

## [1.1.0] - 2026-08-11

### Added

- `GetMappingsOptions` extends `PaginationOptions`, so `mappings.get()` accepts `page` and `pageSize`. `GET /v1/concepts/{id}/mappings` became paginated on 2026-08-04; before that it applied a fixed `LIMIT 100` server-side with no total and no `has_next`, so a concept with 1,500 mappings returned 100 of them and nothing said so. `pageSize` defaults to 100 server-side, matching the old cap, so an existing call returns exactly the page it returned before - now with `meta.pagination` alongside it.
- `mappings.getIter()` and `mappings.getAll()`, matching the `basicIter` / `basicAll` pattern on the search resource. Prefer these when assembling a code list: they follow `has_next` to the end rather than trusting one page. `getIter` throws `OMOPHubIteratorError` on a failed page; `getAll` accumulates errors as values so a partial result is distinguishable from a complete one.

- `GetMappingsOptions.relationshipIds` - relationship types to return, comma-joined onto the query string. The server defaults to `['Maps to']`, so a composite concept returns only half its decomposition unless `'Maps to value'` is asked for too: "Allergy to penicillin G" maps to "Allergy to drug" via `Maps to` and to "penicillin G" via `Maps to value`. The parameter existed on the endpoint but was ignored server-side until 2026-08-11, so there was nothing to expose before now.

### Fixed

- `mappings.getIter()` / `getAll()` no longer loop forever against a deployment that omits `meta.pagination`. Such a server predates 2026-08-04, when the query was `LIMIT 100` with **no OFFSET** — it ignores `page` and returns the same first rows for every request. The fallback inferred "a full page means there is more", so a concept with 100+ mappings re-fetched the identical page indefinitely, yielding duplicates and, in `getAll`, growing the array without bound. A response with no pagination metadata is now treated as the whole of what that server will give us.
- `mappings.getIter()` / `getAll()` clamp `pageSize` to the endpoint's 200 ceiling before requesting. The server clamps silently, so asking for 500 and receiving 200 read as a short page — i.e. the end — and truncated the walk on servers that omit pagination metadata.
- `search.semanticIter()` / `semanticAll()` clamp `pageSize` to the endpoint's ceiling of 100. `/v1/search/semantic` validates `page_size` at `max: 100` and **rejects** rather than clamping — unlike every other paginated endpoint, where the router-wide middleware silently clamps to 200. So `semanticAll('diabetes', { pageSize: 200 })` 400'd on its first page and returned zero results with one error, rather than walking with a smaller page. `basicIter` / `basicAll` are deliberately not clamped — that endpoint returns a truthful `meta.pagination`, so a server-side clamp only yields smaller pages and the walk still terminates correctly.

### Changed

- `derivePagination` and `ITER_DEFAULT_PAGE_SIZE` hoisted from `src/search/search.ts` into `src/common/utils/paginate.ts` and shared by both resources, replacing a verbatim copy. What to assume when `meta.pagination` is absent is now an explicit `MissingMetaPolicy` argument rather than a hardcoded guess: search keeps `'more-if-page-full'`, mappings uses `'single-page'`. The two are not interchangeable, and the failure is asymmetric — guessing "there is more" against a server that ignores `page` never terminates, while guessing "that was everything" only stops early.
- `derivePagination`'s `policy` argument is **required**, not defaulted. A default hands out `'more-if-page-full'` — the option that never terminates against a server ignoring `page` — so a new resource would inherit the unsafe behaviour silently, which is how the mappings loop happened. Every call site now states its assumption and the compiler enforces it. Search passes `'more-if-page-full'` explicitly: `/v1/search/concepts` has returned real pagination since the initial commit and `/v1/search/semantic` passes `page` through to the search service.

- `PaginateOptions` moved from `src/search/interfaces/` to `src/common/interfaces/` now that more than one resource iterates. The exported type name and its export from the package root are unchanged; only the internal path moved.

### Notes

- The server clamps `page_size` to 200 on this endpoint and does not report having done so, so a larger value silently yields a smaller page.

## [1.0.3] - 2026-06-13

### Changed

- Unified the SDK `User-Agent` header with the Python and R SDKs. Outgoing requests now send `OMOPHub-SDK-Node/<version>` (e.g. `OMOPHub-SDK-Node/1.0.3`).

## [1.0.2] - 2026-06-02

### Changed

- Bumped `vitest` and `@vitest/coverage-v8` devDependencies from `^4.1.7` to `^4.1.8`. 

## [1.0.1] - 2026-06-01

### Changed

- `client.search.semantic()` now calls the canonical path `GET /v1/search/semantic` instead of `GET /v1/concepts/semantic-search`. The legacy path remains a permanent server-side alias, so older SDK installations continue to work - no breaking change. The `User-Agent` and `__version__` are bumped to `1.0.1`.

### Fixed

- Corrected `sortBy` enum values across three options interfaces to match what the API actually accepts. TypeScript users were previously offered values that the server rejects with `validation_error`:
  - `ListVocabulariesOptions.sortBy`: was `'name' | 'concept_count' | 'last_updated'`, now `'name' | 'priority' | 'updated'`.
  - `VocabularyConceptsOptions.sortBy`: was `'name' | 'concept_count' | 'last_updated'`, now `'name' | 'concept_id' | 'concept_code'`.
  - `BasicSearchOptions.sortBy`: was `'relevance' | 'name' | 'concept_count' | 'last_updated'`, now `'relevance' | 'name' | 'code' | 'date'`.

## [1.0.0] - 2026-05-31

### Added

- Initial scaffolding: `OMOPHub` client skeleton with API key + base URL resolution, env-var precedence, and constructor-time validation.
- TypeScript build (ES2022, NodeNext, strict mode).
- Biome v2 lint + format.
- Vitest test runner with v8 coverage and a 90% statements threshold.
- CI workflow on Node 22 and 24 (`build`, `lint`, `typecheck`, `test`).
- npm publish workflow triggered by GitHub release, with provenance attestation.
- HTTP layer: `get` / `post` / `patch` / `put` / `delete` methods on `OMOPHub` with retry on 429 + 502/503/504 + network errors. Full-jitter exponential backoff (500ms → 8s), `Retry-After` honoured up to 60s.
- Discriminated `Response<T> = { data, error, meta, headers }` return type - errors never throw from network paths.
- 16-code `OMOPHUB_ERROR_CODE_KEY` union with stable codes mapped from HTTP status + server-provided error codes.
- `OMOPHubError` (thrown only on constructor misuse) and `OMOPHubIteratorError` (thrown from future async iterators).
- Common request-option interfaces: `PerCallOptions`, `GetOptions`, `PostOptions` (with `idempotencyKey`), `PatchOptions`, `PutOptions`, `DeleteOptions`.
- Pagination types: `PaginationOptions`, `PaginationMeta`, `PaginatedData<T>`.
- Vocab-release mixin + utility types (`RequireAtLeastOne`, `RequireExactlyOne`).
- Query builder: camelCase → snake_case, array → comma-join, null/undefined dropped.
- Envelope unwrap: tolerates both `{ success, data, meta }` and raw payload bodies.
- AbortSignal composition: client timeout + caller signal merged via `AbortSignal.any`; caller aborts propagate as thrown `AbortError`, timeouts return `timeout_error`.
- `X-Vocab-Version` header injection when `vocabVersion` option is set.
- First resource: `client.vocabularies.list()` with snake_case query serialisation, pagination, and error mapping.
- Test fixtures (`DIABETES_CONCEPT_ID` etc.) and mock-fetch helpers for `vi.fn`-based testing without external mock libraries.

### Added (resources)

- `client.concepts` - 7 methods: `get`, `getByCode`, `batch`, `suggest`, `related`, `relationships`, `recommended`. `concepts.get(0)` accepts the OMOP unmapped sentinel (R-SDK bug fix). `batch` validates 1–100 IDs synthetically; `recommended` validates `conceptIds` ≤ 100, `relationshipTypes` ≤ 20, `vocabularyIds`/`domainIds` ≤ 50.
- `client.vocabularies` extended with 6 methods: `get`, `stats`, `domainStats`, `domains` (vocab-scoped), `conceptClasses`, `concepts`.
- `client.domains` - 2 methods: `list`, `concepts`.
- `client.search` - 11 methods: `basic`, `basicIter`, `basicAll`, `advanced`, `autocomplete`, `semantic`, `semanticIter`, `semanticAll`, `bulkBasic`, `bulkSemantic`, `similar`. `bulkBasic` validates 1–50 searches; `bulkSemantic` validates 1–25; `similar` enforces XOR of `conceptId`/`conceptName`/`query` both at the TS type level (discriminated union) and at runtime.
- `client.hierarchy` - 3 methods: `get` (flat or graph format), `ancestors`, `descendants`. Server caps `maxLevels` at 20.
- `client.relationships` - 2 methods: `get` (shares wire endpoint with `concepts.relationships` - kept as parallel discoverable surface), `types`.
- `client.mappings` - 2 methods: `get` and `map`. `map` enforces XOR of `sourceConcepts` vs `sourceCodes` at both type and runtime levels. `vocabRelease` is routed to the `?vocab_release=` query parameter rather than the JSON body (matches Python SDK convention). JSDoc documents the Procedure-domain vocabulary priority chain (SNOMED → LOINC → CPT4 → HCPCS → ICD10PCS → ICD9Proc → OPCS4 → OMOP Extension).
- `ConceptHierarchyNode` extended with `domain_id`, `concept_class_id`, `standard_concept` optional fields - now matches Python's `HierarchyConcept` and is re-exported as `HierarchyConcept`/`Ancestor`/`Descendant` from the hierarchy module.
- `ConceptRelationship` re-exported as `Relationship` from the relationships module - kept in sync via type alias.
- `client.fhir` - 3 methods: `resolve` (accepts both flat `{ system, code }` and nested `{ coding: {...} }` forms, mirroring the Python SDK's `_extract_coding`), `resolveBatch` (1–100 codings), `resolveCodeableConcept` (1–20 codings). All three validate synthetically before issuing requests.
- Standalone helpers (no client required):
  - `omophubFhirUrl(version)` - returns the URL of OMOPHub's hosted FHIR Terminology Service (`'r4'` default, also `'r4b'`, `'r5'`, `'r6'`).
  - `getApiKey()`, `setApiKey(key)`, `hasApiKey()` - env-backed helpers reading `OMOPHUB_API_KEY` from `process.env`. `setApiKey` throws `OMOPHubError` on edge runtimes that lack a writable `process.env`.
- FHIR `Coding` type uses camelCase (`userSelected`, `vocabularyId`) to match the FHIR JSON spec - converted to snake_case at the wire via `toSnakeCaseKeys`.
- README polish: install + config table + per-resource usage examples for all 8 resources + error-handling guide + async-iterator guide + Python/R migration table.

### SDK surface at v1.0.0 - 37 methods across 8 resources

```
client.concepts      - get, getByCode, batch, suggest, related, relationships, recommended   (7)
client.search        - basic, basicIter, basicAll, advanced, autocomplete, semantic,
                       semanticIter, semanticAll, bulkBasic, bulkSemantic, similar           (11)
client.vocabularies  - list, get, stats, domainStats, domains, conceptClasses, concepts      (7)
client.domains       - list, concepts                                                        (2)
client.hierarchy     - get, ancestors, descendants                                           (3)
client.relationships - get, types                                                            (2)
client.mappings      - get, map                                                              (2)
client.fhir          - resolve, resolveBatch, resolveCodeableConcept                         (3)
                                                                                          Σ = 37

Standalone: omophubFhirUrl, getApiKey, setApiKey, hasApiKey
```

<!-- Reference-style version links. -->
[Unreleased]: https://github.com/OMOPHub/omophub-node/compare/v1.4.0...HEAD
[1.4.0]: https://github.com/OMOPHub/omophub-node/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/OMOPHub/omophub-node/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/OMOPHub/omophub-node/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/OMOPHub/omophub-node/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/OMOPHub/omophub-node/releases/tag/v1.1.0
[1.0.1]: https://github.com/OMOPHub/omophub-node/releases/tag/v1.0.1
[1.0.0]: https://github.com/OMOPHub/omophub-node/releases/tag/v1.0.0
