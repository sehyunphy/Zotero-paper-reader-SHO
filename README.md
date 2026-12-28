<h1 align="center">Paper Reader SHO for Zotero</h1>

<p align="center">Keep your place in the paper while you check its references.</p>

<p align="center">
<a href="https://raw.githubusercontent.com/sehyunphy/Zotero-paper-reader-SHO/main/Zotero-paper-reader-SHO-1.1.0.xpi"><img alt="Download version 1.1.0 for Zotero" src="https://img.shields.io/badge/Download-1.1.0%20.xpi-087367?style=for-the-badge"></a>
<img alt="Zotero Desktop 10.0.x" src="https://img.shields.io/badge/Zotero-10.0.x-B82C37?style=for-the-badge">
</p>

When a paper cites **[1], [7], and [12]** in one sentence, what connects those studies? Open the bibliography alongside the passage, group those three entries, and write down what they have in common. Later, build a map of the groups you marked.

![Illustrated reading workflow with three references connected to a single passage](workflow.svg)

## Get started

1. [Download the XPI installer](https://raw.githubusercontent.com/sehyunphy/Zotero-paper-reader-SHO/main/Zotero-paper-reader-SHO-1.1.0.xpi). In Firefox, right-click and choose **Save Link As**.
2. In Zotero Desktop, open **Tools → Plugins → gear → Install Plugin From File…** and choose the downloaded file.
3. Open a PDF in a tab and click **SHO** on the reader toolbar. The paper stays on the left. The right pane opens near the bibliography.

Reading and annotation work locally without a GitHub account. Install 1.1.0 over any 1.0.x build; the plugin ID and local files are unchanged, so your marks carry over.

## Try it on a paper

| Control | What you can do |
| --- | --- |
| **Text** | Place a memo on either page. Choose its font size and colors. |
| **Link** | Enter `[1]–[9]` for a bracket or `[1], [7], [12]` for separate arms. Choose **Match references** or click each anchor manually. |
| **Notes** | Return to the source page, edit a memo, or delete it. |
| **References** | Check detected entries and record author roles, title, journal, year, material, technique, and measurement conditions. |
| **Map → Generate map** | Explore references mentioned together in your marked groups. Select a node to see the supporting passages. |
| **Review** | Write a daily log and prepare a public review: figures, AI key findings, reference annotations, a link map and what to read next. GitHub sync and publishing are optional. |

For example, a spectroscopy reference might record **Bi2212-OP78** as the material, **time-resolved ARPES** as the technique, and **10 K, 70 meV pump** as the conditions. You supply the experimental details and verify author roles.

### What the map means

An edge joins two reference numbers you marked in the same group. Thicker lines indicate repeated pairings. This is a map of your reading of one paper. It cannot establish whether the cited papers cite each other. Regenerate the map after editing groups or references.

### Public reviews

A published review has five parts, in this order:

1. **Figures.** Draw a box around a figure with Zotero's **Select Area** tool, then click **Refresh figures** in the Review tab. The annotation comment becomes the caption. Images are uploaded to your GitHub Pages site with a source credit line.
2. **Key findings.** Drafted by the AI, citing figure numbers.
3. **Reference annotations (AI generated & by myself).** The AI's reference themes and your own linked groups, numbered together and tagged *AI* or *Mine, p. N*. For example: `2. Momentum, temperature and doping dependence of gaps [9] [10] [11] … Gaps show a nodal-antinodal dichotomy… (AI)`.
4. **Reference link map.** One cluster per annotation. Your groups are outlined hubs; dashed lines mark references that sit in more than one group.
5. **Read next.** Three references from the paper chosen for your research focus, plus the most-cited newer papers that cite it (OpenAlex).

Click **Generate AI draft** (one request to your own AI account, usually a few cents), then edit the plain-text preview before publishing. The map is drawn from the numbered lines, so editing the references in a line changes the map. The AI uses the provider, model, key and research focus saved by [Paper Annotation SHO](https://github.com/sehyunphy/Zotero-paper-annotation-SHO); without it, the plugin asks once for a Claude API key and stores it in Zotero's password manager.

Figures in most journal papers are the publisher's copyright, and a credit line is not permission. Publish figures from open-access (for example CC BY) papers or with permission.

### Where your data goes

- **Local by default.** Overlays and drafts live in your Zotero profile. The plugin leaves the PDF unchanged. Back up your `sho-*.json` files.
- **Optional private sync.** Daily entries and visited pages go to your own private repository. Finalizing also saves a private copy of the review, map and passage memos.
- **Explicit public publishing.** Check the title, preview, selected figures and optional map before choosing **Generate & publish publicly**. Daily entries stay private. Your linked groups and their memos appear in the preview so you can edit or remove them first; nothing is public until you publish. Publishing again replaces the same review when the paper identifier is unchanged.
- **AI drafts.** Generating a draft sends the paper text, its reference list and your linked groups to the AI provider you configured.

[Set up optional GitHub sync and publishing](GITHUB.md) · [Report an issue](https://github.com/sehyunphy/Zotero-paper-reader-SHO/issues/new)

## Compatibility and testing

Tested in headless Zotero 10.0.11 on Linux with a synthetic PDF. The test detected 12 references, connected three nonconsecutive entries, added a range and a text box, and restored all three marks after reopening. GitHub operations were tested with simulated responses. The 1.1.0 review builder (draft, parsing of your edits, page layout, link map, AI reply checks and HTML escaping) is covered by `node test/review.test.js` and was rendered with the site layout; the AI request and figure export have not yet been run inside Zotero. Windows, macOS and live end-to-end publishing still need testing.

Numbered references work best with a PDF text layer. For scanned pages, unusual numbering or complex columns, use **References → Set right page** and **Link → Place manually**. Marks are specific to a PDF layout and pane. The reader uses Zotero internals that may change in later versions.

## Build locally

The installer contains only [bootstrap.js](bootstrap.js) and [manifest.json](manifest.json). From the repository root, run the following with Python 3.

```sh
python3 -m zipfile -c Paper-Reader-SHO-local.xpi manifest.json bootstrap.js
```

The [update manifest](updates.json) points to the downloadable package and its SHA-256 digest.
