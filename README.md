# micahmusser.com

Personal website of Micah R. Musser, served by GitHub Pages at <https://micahmusser.com>.

## Pages

| File | Address |
|---|---|
| `index.html` | micahmusser.com |
| `publications.html` | micahmusser.com/publications |
| `seven-sonnets.html` | micahmusser.com/seven-sonnets |

Images live in `images/`, the site icon is `favicon.svg`, and `CNAME` tells GitHub Pages to serve the site at micahmusser.com.

## Editing

Each page has three parts:

1. **`<div id="dc-app">`**: a pre-rendered copy of the page. It's there for search engines and for visitors without JavaScript, and it is replaced as soon as the page loads. You don't need to edit it.
2. **`<template id="dc-root">`**: the page's markup. `{{name}}` fills in a value, `<sc-for>` repeats a block for each item in a list, and `<sc-if>` shows a block only when a value is true.
3. **The last `<script>`**: the page's content and logic. For example, the publication list is the `PUBS` array in `publications.html`, and the preview cards are the `CARDS` object below it.

To add a publication, copy an entry in `PUBS` (and, for a preview card, an entry in `CARDS`), edit it, and commit. GitHub Pages republishes the site within a minute or two.

`js/dc-lite.js` is the small runtime that renders the templates and handles the filters, the annotations toggle, and the map highlights.
