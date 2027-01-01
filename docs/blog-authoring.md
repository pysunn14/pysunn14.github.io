# Blog authoring deployment

The public site runs as an Astro Cloudflare Worker. Blog posts are Markdown files in `src/content/blog`. Publishing creates a new file on `main`; `.github/workflows/deploy-worker.yml` then builds and deploys that commit. The local `/write` page saves files directly during development.

## Deployment

1. In the Cloudflare account, create an API token with **Individual Workers: Editor** scoped only to `pysunn-portfolio`. Store it as the repository secret `CLOUDFLARE_API_TOKEN`. Add the account ID as `CLOUDFLARE_ACCOUNT_ID`. The token expires after one year and must be renewed before then.
2. Register a GitHub OAuth app with homepage `https://pysunn.me/` and callback `https://pysunn.me/auth/github/callback`. The app needs no OAuth scopes: GitHub still returns the authenticated account's numeric ID. GitHub OAuth is used only for owner identity; it cannot write blog posts.
3. Set Worker secrets `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `BLOG_OWNER_GITHUB_ID`, and `BLOG_SESSION_SECRET`. The owner ID is the numeric GitHub account ID. Generate a random session secret of at least 32 bytes and do not commit any of these values.
4. Create a fine-grained GitHub personal access token limited to this repository with **Contents: Read and write**. Store it as the Worker secret `BLOG_GITHUB_TOKEN`. This token is used only by the write API to add posts to `main`. The token expires after 90 days and must be renewed before then.
5. Attach `pysunn.me` to `pysunn-portfolio` as a Custom Domain in Cloudflare. The domain is deliberately omitted from `wrangler.jsonc`: subsequent code deployments leave the existing connection in place and need only Worker Editor permission. Deploy and verify public pages at `https://pysunn.me/`, then visit `/write` and sign in. After publishing a real post, confirm the resulting GitHub Actions deployment and public article.

The login flow uses a short-lived signed state cookie and PKCE. The owner session is a signed, HTTP-only, secure cookie valid for 12 hours. The write API validates that cookie again, requires a same-origin JSON request, and refuses to overwrite an existing slug. Without the configured secrets, login and writing fail closed. The blog's Write link opens `/write`, which requires owner authentication in production.

GitHub Discussions and the giscus GitHub app are required for comments. The blog uses the repository's Announcements category and maps one discussion to each post pathname. A discussion is created when its first comment is submitted.

## Categories

Each post has one frontmatter `category`: `Algorithm` or `Daily`. Unclassified posts and drafts default to `Daily`. The writer saves the selected category in both Markdown and browser drafts. Local and remote publication use the same `createPostSource` validation.

The blog's `All`, `Algorithm`, and `Daily` filters use `/blog?category=algorithm` and `/blog?category=daily`. Page links retain that filter; selecting a category starts at page one. The prerendered page sends all post metadata to the React island, which filters before pagination and follows query changes and browser Back/Forward. Article paths and giscus mappings do not depend on category.

For development inspection, `node tools/agentctl.mjs categories` lists the categories. `list --search '?category=algorithm&page=2'` accepts an array of post metadata on stdin and returns the selected page as JSON. `source` accepts a new-post payload; `draft --today YYYY-MM-DD` accepts a saved draft. These commands use the application core and are excluded from browser and Worker bundles.

## Paper reading list

The owner's same `/write?tab=papers` screen offers paper lookup, editable preview, and explicit registration. The public `/papers` page renders one JSON record per paper under `src/content/papers`. Records have a broad category (ML Systems, Post-Training, Multimodal AI, Other) and a specific research topic. Both are suggested during lookup and editable before registering. Category filters are shareable URL query parameters. Existing papers were migrated without changing their displayed title, author line, venue, or links.

- Supported inputs: arXiv IDs and abs/pdf/html URLs (including version suffixes), arXiv DOI aliases, and Crossref DOI identifiers/URLs.
- Lookup calls arXiv Atom or Crossref JSON through fixed HTTPS endpoints, with bounded responses, a timeout, and no automatic redirects. Unknown domains are not fetched. No LLM or additional credentials are needed. The single-owner UI waits for a lookup to finish and enforces a three-second cooldown before the next lookup. Do not use it for bulk or concurrent arXiv requests; the provider requires one request every three seconds and a single connection (https://info.arxiv.org/help/api/tou.html).
- Titles, authors, and dates are collected from the source. The topic, author-comment venue, and code URL are suggestions for review; missing optional data can stay empty. Abstract text is not republished.
- Both production endpoints require the existing owner cookie, JSON, and same-origin requests. The local dev writer only permits same-origin loopback requests.
- Paper files use a canonical arXiv ID or a hash of the normalized DOI. The GitHub create operation omits the existing SHA to reject attempts to overwrite the same paper. Versions and arXiv DOI aliases resolve to the same identity. A different publisher DOI and arXiv ID may still describe the same paper; cross-identifier matching is not automatic.
- Registering a paper commits only that paper's JSON to main and triggers the existing deployment workflow. A successful save does not imply that the deployment has already completed. Local development writes a new file locally using the same validation.

Official metadata docs: [arXiv API](https://info.arxiv.org/help/api/user-manual.html), [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/).
