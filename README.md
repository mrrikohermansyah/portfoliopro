# Personal Portfolio CMS

Static, modular vanilla-JavaScript portfolio with Firebase-backed content and a private administration dashboard.

## Phase status

- Phase 0: repository foundation and Firebase placeholders complete.
- Phase 1: shared editorial design tokens, components, layouts, and responsive foundations complete.
- Phase 2: public page layouts, project filtering/search/sorting, and project detail navigation complete.
- Phase 3: Firebase Authentication and Firestore services implemented; App Check initialization is ready but awaits its site key. Storage service boundaries are present but uploads are disabled on Spark.
- Phase 4: administrator sign-in, guarded `/admin/` routes, responsive dashboard shell, and Firestore overview cards implemented.
- Phase 5: Firestore CRUD pages for projects, experience, skills, education, certifications, profile, and settings implemented. Public pages render published Firestore content.
- Phase 6: public contact-message persistence and the protected administrator inbox are implemented.

## Structure

- `assets/` - shared public and admin visual assets
- `js/data/` - clearly marked sample portfolio content for the public UI phase
- `js/public/` - public-page rendering and interactions
- `js/components/` - reusable interface behavior
- `js/firebase/` - Firebase SDK initialization and configuration
- `js/services/` - authentication, Firestore, and Storage domain operations
- `js/utils/` - validation, sanitization, and URL safety helpers
- `admin/` - independent dashboard pages and modules
- `firestore.rules` - production-deny-by-default Firestore authorization
- `storage.rules` - production-deny-by-default Storage authorization
- `firestore.indexes.json` - indexes for published-content pagination

## Public pages

- `index.html` - home
- `about.html` - biography
- `projects.html` - searchable, filterable, sortable project list
- `project.html?slug=...` - project case study
- `experience.html`, `skills.html`, `education.html`, `certifications.html`
- `contact.html` - validated form preview; persistence will be added in the contact-system phase
- `admin/` - administrator entry, sign-in, and protected overview pages
- `admin/projects.html`, `admin/experience.html`, `admin/skills.html`, `admin/education.html`, `admin/certifications.html` - paginated CMS lists
- `admin/profile.html`, `admin/settings.html` - singleton profile and site settings forms
- `js/admin/cms-config.js` - CMS fields and collection schemas
- `js/admin/cms-list.js`, `js/admin/cms-form.js` - shared Firestore CRUD UI

`js/data/sample-content.js` contains development examples only and is not used by the public pages. Publish the profile document from the admin CMS before the public pages display portfolio content; publish each content entry you want visitors to see. The public `settings/site` document controls the site title, metadata, contact email, canonical URL, and optional announcement. Do not store secrets in this document; its fields are public.

Public-page links use client-side navigation with browser history, while direct URLs and admin routes continue to load normally. Published Firestore data is cached in memory for two minutes and invalidated across tabs after related CMS writes. The admin inbox and dashboard use Firestore listeners only while those pages are open. For each code deployment, update both `APP_VERSION` in `js/public/public-site.js` and `version` in `app-version.json`; visitors with an older app receive a reload prompt.

## Firebase plan constraints

The configured project uses Firebase Spark-compatible Authentication and Firestore. Keep `cloudStorageEnabled` set to `false` in `js/firebase/firebase-config.js` on Spark. Cloud Storage for Firebase is not available on Spark; enabling it requires Blaze billing. The Storage module fails explicitly before attempting an upload while disabled.

Firestore and Firebase Authentication have no-cost usage/quotas on Spark. If a Firestore no-cost quota is exceeded, that product's usage may be paused for the remainder of the month. See the [Firebase pricing-plan documentation](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) and [Cloud Storage plan requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024).

## Before deployment

1. The administrator UID is configured in `firebase-config.js` and matched in both security rule files. Re-check these values if the administrator account changes.
2. Create the administrator account manually in Firebase Authentication and enable Email/Password sign-in; the application intentionally provides no public sign-up operation.
3. Configure the reCAPTCHA v3 site key in `firebase-config.js` to enable App Check.
4. Deploy reviewed Firestore rules and indexes with the Firebase CLI before relying on dashboard counts or public site settings.
5. Do not deploy Storage rules or enable uploads on Spark. CMS image upload fields are intentionally unavailable on this plan.
6. Add the GitHub Pages custom domain and DNS configuration.
7. Do not rely on client-side validation or rate limiting as the only protection.

## Conventions

- HTML pages remain static and support direct navigation.
- Application code uses ES Modules.
- Public and admin JavaScript stay separated.
- Firebase services are centralized in service modules.
- Firestore timestamps use `Timestamp`; date-only fields use ISO strings.
- User-provided text must be escaped or rendered with text nodes, never unsafe `innerHTML`.
