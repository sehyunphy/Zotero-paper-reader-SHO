<h1 align="center">Paper Reader SHO for Zotero</h1>

<p align="center">Keep your place in the paper while you check its references.</p>

<p align="center">
<a href="https://raw.githubusercontent.com/sehyunphy/Zotero-paper-reader-SHO/main/Zotero-paper-reader-SHO-1.3.0.xpi"><img alt="Download version 1.3.0 for Zotero" src="https://img.shields.io/badge/Download-1.3.0%20.xpi-087367?style=for-the-badge"></a>
<img alt="Zotero Desktop 10.0.x" src="https://img.shields.io/badge/Zotero-10.0.x-B82C37?style=for-the-badge">
</p>

When a paper cites **[1], [7], and [12]** in one sentence, what connects those studies? Select the sentence on the left and the bibliography on the right zooms to those entries. Type `[1], [7], [12] same sample` and a bracket appears beside them in the margin. Later, compare the groups you marked with the connections Claude finds when it reads the paper.

![Illustrated reading workflow with three references connected to a single passage](workflow.svg)

## Get started

1. [Download the XPI installer](https://raw.githubusercontent.com/sehyunphy/Zotero-paper-reader-SHO/main/Zotero-paper-reader-SHO-1.3.0.xpi). In Firefox, right-click and choose **Save Link As**.
2. In Zotero Desktop, open **Tools → Plugins → gear → Install Plugin From File…** and choose the downloaded file.
3. Open a PDF in a tab and click **SHO** on the reader toolbar. The paper stays on the left. The right pane opens near the bibliography.

Reading and annotation work locally without a GitHub account. Installing 1.3.0 over 1.0.x or 1.2.x keeps your notes; the plugin ID and local file naming are unchanged. Earlier links and notes switch to the plain ink style, and the reference list is read again once.

## Try it on a paper

| Control | What you can do |
| --- | --- |
| **Select text on the left** | Drag over a sentence with citations. The right pane jumps to the cited entries, zooms into them and highlights them. Works with `[3]`, `[1–5]`, Science-style `(1–4)` and hyperlinked citations, including superscript numbers. Turn it off with **Follow on/off**; restore the zoom with **Reset zoom**. |
| **Quick link box** | Type `[1]-[5] note` or `[1], [4], [8] note` in the toolbar and press Enter. A thin bracket appears left of those reference numbers on the page, with your note written in the margin beside it. A dash draws one bracket over the range; commas draw a line to each entry. |
| **References** | The detected reference list, one entry per row: authors, title, journal, volume, pages and year, each linked to its DOI or a Google Scholar search. Your links are drawn as brackets on the left with their notes beside them; click a note to write or change it. **Find DOIs** looks each entry up on Crossref and fills in DOIs and missing titles. |
| **Text** | Click a spot on either page and write. A small editor opens next to the spot while the words appear on the page as you type, as if written on the paper. Set size, letter spacing, line height, width, bold and serif. Drag a saved note to move it. |
| **Arrow** | Drag between two points, for example between panels of a figure. Choose one end, both ends or a plain line, add a label in the middle, curve it, or make it dashed. |
| **Notes** | Return to the source page, edit a mark or delete it. |
| **Map** | Build a circular map of your own links. Optionally let Claude read the paper and connect its references the way the text discusses them, as a second layer you can switch on and off. |
| **Review** | Write a daily log and prepare a public review: figures, key findings, reference annotations by Claude and by you, a link map and what to read next. GitHub sync and publishing are optional. |

Everything drawn on the PDF is plain ink with no boxes or colors: black on a white page, and white when Zotero shows the PDF in dark mode.

### Reference detection

SHO reads the paper's own numbered list (`[1]` or `1.` style, one or two columns) and joins each entry's lines. If the PDF continues with supplementary material that has its own reference list, that list is left out. Use **References → Rescan PDF** after changing a PDF, and **Link → Place manually** for entries the scan could not find.

### Writing math without `$`

Notes, link notes and arrow labels format as you type. `B_1g` becomes B<sub>1g</sub>, `k_F` becomes k<sub>F</sub>, `cm^-1` becomes cm<sup>-1</sup>, and `e^(iωt)` puts the whole bracket in the superscript. Greek names such as `alpha`, `Delta_0` and `Gamma` become α, Δ<sub>0</sub> and Γ, and `->`, `<->`, `<=`, `>=`, `+-`, `~=` become →, ↔, ≤, ≥, ±, ≈. `hbar`, `nabla`, `partial`, `infty`, `deg`, `angstrom`, `uparrow` and `downarrow` work too. A row of symbol buttons inserts the rest. Switch off **Math** in the editor for a note that should stay literal.

### What the map means

A solid line joins two reference numbers you marked in the same group. Thicker lines indicate repeated pairings. A dashed line is a connection Claude found in the main text, colored by type: same point, supports, contrasts, builds on, theory for, same method, same system, reviews. Directed types carry an arrowhead. Node colors show the themes Claude found in the paper's argument. Select a node to see what the paper cites it for, the pages where it is cited, and for each connection the passage Claude quoted, with a button to open that page.

### Reading the paper with Claude (optional)

Choose **Map → Read the paper with Claude** and enter an [Anthropic API key](https://console.anthropic.com/settings/keys). SHO collects the main text up to the reference list, writes linked citations such as superscripts as `[n]`, and sends it with the reference list to Claude. Claude returns what the paper cites each reference for, the pairs of references the text connects, themes that follow the paper's argument, the paper's key findings, and three cited references worth reading next. Every connection comes with a quoted passage and its page.

SHO checks each quote against the paper. A connection whose quote cannot be found word for word is drawn faint, marked in the details, and left out of the public page. The **References** list shows what the paper cites each entry for.

Requests go straight from Zotero to `api.anthropic.com` and are billed to your Anthropic account. The request contains the paper title, the reference list, your reference details and the main text, plus your research focus if Paper Annotation SHO is installed; supplementary material, your notes and your daily log are not sent. The key is kept in memory unless you choose to remember it, in which case it is stored unencrypted in Zotero preferences. **Forget API key** removes it. The model name next to the button defaults to `claude-sonnet-5-6` and can be changed.

### Public reviews

A published review has these parts, in order:

1. **Figures.** Draw a box around a figure with Zotero's **Select Area** tool, then click **Refresh figures** in the Review tab. The annotation comment becomes the caption. Images are uploaded to your GitHub Pages site with a source credit line.
2. **Key findings** from the Claude reading, citing figure numbers.
3. **Reference annotations (AI generated & by myself).** Claude's themes and your own links, numbered together and tagged *AI* or *Mine, p. N*, for example `2. Momentum, temperature and doping dependence of gaps [9] [10] [11] … (AI)`.
4. **Reference link map.** One cluster per annotation, for any number of references. Your links are outlined hubs; dashed lines mark references that sit in more than one group.
5. **Read next.** Three cited references chosen for your research focus, plus the most-cited newer papers that cite this one (OpenAlex).
6. Optionally, the **AI-suggested relations** with their pages, and the **reference index**. Both are off by default.

Run **Map → Read the paper with Claude** once, then edit the plain-text preview under **Review** before publishing. The link map is drawn from the numbered lines, so editing the references in a line changes the map.

Figures in most journal papers are the publisher's copyright, and a credit line is not permission. Publish figures from open-access (for example CC BY) papers or with permission.

### Where your data goes

- **Local by default.** Overlays and drafts live in your Zotero profile. The plugin leaves the PDF unchanged. Back up your `sho-*.json` files.
- **Optional private sync.** Daily entries and visited pages go to your own private repository. Finalizing also saves a private copy of the review, both maps and passage memos.
- **Crossref lookups on request.** **Find DOIs** sends each reference entry's text to `api.crossref.org`. Nothing is sent until you choose it.
- **Explicit public publishing.** Check the title, preview, selected figures and the options you tick before choosing **Generate & publish publicly**. AI relations are only published if you tick them, and they are labelled as AI-suggested. Daily entries stay private. Your links and their notes appear in the preview so you can edit or remove them first; nothing is public until you publish. Figure images are uploaded to your GitHub Pages repository. Publishing again replaces the same review when the paper identifier is unchanged.

[Set up optional GitHub sync and publishing](GITHUB.md) · [Report an issue](https://github.com/sehyunphy/Zotero-paper-reader-SHO/issues/new)

## Compatibility and testing

1.0.1 was tested in headless Zotero 10.0.11 on Linux with a synthetic PDF.

1.2.1 has been tested in a simulated reader: the plugin code ran against a mock of Zotero's reader, PDF.js and file APIs with a Science-style two-column bibliography followed by a supplementary list. The test covers reference detection, quick links, the References list with notes and Crossref lookups, the note editor, dragging, arrows, selection-driven focus through `(1–4)` text and hyperlink destinations, both map layers with a mocked Claude reading of the main text and its quote checks, and the review preview. It has not yet been checked in a live Zotero window. Please report anything that looks off.

1.3.0 adds `test/review.test.js` (`node test/review.test.js`): the review draft, parsing of your edits, the public page and its link map, the extended Claude reply and HTML escaping. The page was rendered with the site layout; figure export has not yet been run inside Zotero.

Selection follow uses Zotero's text selection popup event and the PDF's own link annotations. Numbered references work best with a PDF text layer. For scanned pages, unusual numbering or complex columns, use **References → Rescan PDF** and **Link → Place manually**. Marks are specific to a PDF layout and pane. The reader uses Zotero internals that may change in later versions.

## Build locally

The installer contains only [bootstrap.js](bootstrap.js) and [manifest.json](manifest.json). From the repository root, run the following with Python 3.

```sh
python3 -m zipfile -c Paper-Reader-SHO-local.xpi manifest.json bootstrap.js
```

The [update manifest](updates.json) points to the downloadable package and its SHA-256 digest.
