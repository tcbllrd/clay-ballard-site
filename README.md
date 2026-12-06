# clay-ballard.com

A small, fast personal website.

## Editing the site (the easy way)

Go to [app.pagescms.org](https://app.pagescms.org), sign in with GitHub and open this repo. You'll see:

- **Projects**: add, change or remove projects, with a picture and buttons.
- **Home page**: greeting, tagline and intro.
- **What I'm up to now** and **Year by year**: plain text boxes, one line per item.
- **CV page** and **Site settings** (email, social links, photo, category names).

Each save goes straight to GitHub, and GitHub Pages rebuilds the live site in a minute or two. You can watch builds under the Actions tab. You can also edit any file in `content/` directly on github.com with the pencil icon.

## How it works
 Everything you'd want to change lives in `content/`. A tiny build script turns it into plain HTML in `dist/`, which works on any static host.

## Add a new project

1. Copy `content/projects/_template.md` and give it a short file name, like `content/projects/my-new-show.md`. The file name becomes the web address (`/projects/my-new-show.html`).
2. Fill in the lines at the top:
   - `title`, `role`, `summary` (one sentence for the card)
   - `date` as `YYYY-MM` (projects are sorted newest first) and `years` as you want it shown, like `2026–now`
   - `category`: one of `comedy`, `comms`, `film`, `games` (names are set in `content/site.json`, and you can add more there)
   - `image` (optional): put a JPG in `assets/img/` and point to it. Landscape 16:9 pictures fit the cards best. The `poster` text sits on top of the picture in a dark label; with no image, it fills a coloured tile. `hide_image_on_page: true` shows the picture on the card only
   - `featured: true` puts it on the home page (the newest six featured projects show)
   - `links` (optional): `Label | https://...`, separated by `;`
3. Write the story underneath in plain text. `**bold**`, `*italic*`, `[link](https://...)`, `- ` lists, `> ` quotes and `![alt text](assets/img/photo.jpg)` all work. Put several pictures on back-to-back lines to show them side by side (pictures from `assets/img/laurels/` sit in a row at their own size, for festival laurels), and put a YouTube link on a line of its own to embed the video.
4. Save it. On GitHub the site rebuilds by itself; on your own computer run `node build.js` to preview.

Or ask Claude: "Add a project to my site about…" and it can do all of this for you.

## Other things you can edit

- `content/home.md`: the hello, tagline and intro
- `content/now.md`: the "What I'm up to now" boxes
- `content/timeline.md`: the year-by-year list (one line per year, `- 'YY: text`)
- `content/cv.md`: the CV page
- `content/site.json`: name, email, social links, project categories
- `assets/style.css`: colours and fonts (the colours are at the top)

## Build

You need Node 18 or newer. `npm install` adds one small package (`yaml`) for reading files saved by Pages CMS; the build also runs without it.

```
node build.js
```

This writes the whole site to `dist/`: home, projects, a page per project, CV, a 404 page and an RSS feed (`feed.xml`) so people can follow new projects.

## Hosting

The site is hosted on GitHub Pages. `.github/workflows/pages.yml` runs `npm ci` and `node build.js` on every change to `main` and publishes `dist/`. Pages CMS settings are in `.pages.yml`.

`dist/` is plain HTML, CSS and images, so it would also work on Netlify, Cloudflare Pages or any old-school web host.
