# Optional GitHub integration

Start with the local reader. Only configure this workflow if you want private daily records on GitHub or public reviews on your own GitHub Pages website.

## Repositories

1. Create a **private** repository named `sho-research-log` in your personal GitHub account. Initialize it with a README. Only grant access to people who may read your notes. The plugin checks repository ownership and private visibility before syncing.
2. For public reviews, use a GitHub Pages user site named `username.github.io`, replacing username with your GitHub login. This build assumes a Jekyll site at the domain root, published from the default branch. It writes HTML files under `_reviews/` and expects a `review` layout.
3. Merge this collection into your site's existing `_config.yml`. Keep your other collections.

```yaml
collections:
  reviews:
    output: true
    permalink: /reviews/:title/
```

A minimal `_layouts/review.html` for a site that already has a default layout is shown below.

```html
---
layout: default
---
<article>
  <h1>{{ page.title | escape }}</h1>
  {{ content }}
</article>
```

To enable the optional web panel, copy the [research-log](research-log/) directory to your own user site's root. The panel derives the owner from the username.github.io hostname. It does not support custom domains. Add a link to `/research-log/` in your navigation. The login page is public. The records are retrieved from the private repository after authentication.

## Connect from Zotero

Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) with an expiration. Under **Only select repositories**, select the private log repository. Include your user site only if publishing or unpublishing. Grant **Contents → Read and write**. This permits writes throughout the selected repositories.

Open **SHO → Review → Connect GitHub**. Enter the token in the password prompt. Check both destinations before confirming. The token is kept in memory until you disconnect or quit. Restart Zotero before switching accounts. Never commit a token or include it in a bug report.

For the web panel, prefer a separate read-only token scoped to your private log. Editing or deleting private entries requires write access. Unpublishing also needs website write access. Only enter a token on your own trusted site after inspecting the deployed code. The panel locks after 15 minutes of inactivity.

## Review and deletion

- **Sync private log** uploads visited pages and daily text. A page visit is a progress indicator. Web edits do not restore PDF overlays to another machine.
- **Generate & publish publicly** saves a private copy first, then publishes the title, preview and selected map to your website. The preview is assembled from your own summary and optional reference index. Check it for sensitive content. If you edited it manually, use **Rebuild preview** to incorporate later changes.
- The same normalized DOI maps to the same file. Items without a DOI use the Zotero library ID and item key. Changing the DOI can create a second record.
- **Unpublish** removes the generated public file. Delete daily entries and private records separately. Git history retains earlier versions. Later uploads can recreate records.
- If publishing fails, verify repository permissions and the Pages build. A private copy may have succeeded even if the public upload failed.
