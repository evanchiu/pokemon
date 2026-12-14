import { articles } from "virtual:articles";
import { tools } from "./tools.js";
import { esc, formatDate } from "./shared/util.js";

const SITE = "pokemon.evanchiu.com";

const hero = (title, accent, subtitle, { small = false } = {}) => `
  <header class="hero${small ? " hero-small" : ""}">
    <div class="hero-inner">
      ${small ? "" : `<div class="pokeball-icon" aria-hidden="true"><div class="pokeball-band"></div></div>`}
      <h1>${title}${accent ? `<br><span>${accent}</span>` : ""}</h1>
      ${subtitle ? `<p class="subtitle">${subtitle}</p>` : ""}
    </div>
  </header>`;

const articleItem = (a) => `
  <li><a class="article-item" href="/articles/${a.slug}">
    ${a.date ? `<time datetime="${esc(a.date)}">${esc(formatDate(a.date))}</time>` : ""}
    <span class="article-title">${esc(a.title)}${a.draft ? ` <span class="draft-tag">Draft</span>` : ""}</span>
    ${a.summary ? `<span class="article-summary">${esc(a.summary)}</span>` : ""}
  </a></li>`;

export function renderHome(el) {
  const latest = articles.slice(0, 5);
  el.innerHTML = `
    ${hero("POKÉMON", "TOOLS &amp; ARTICLES", "by Evan Chiu")}
    <main class="page">
      <section aria-labelledby="tools-heading">
        <h2 class="section-label" id="tools-heading">Tools</h2>
        <ul class="tool-grid">
          ${tools.map((t, i) => `
            <li><a class="tool-card" href="${t.path}" style="--a1:${t.accent[0]};--a2:${t.accent[1]}">
              <span class="tool-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
              <span class="tool-name">${esc(t.name)}</span>
              <span class="tool-blurb">${esc(t.blurb)}</span>
              <span class="tool-open" aria-hidden="true">Open →</span>
            </a></li>`).join("")}
        </ul>
      </section>
      <section aria-labelledby="articles-heading">
        <h2 class="section-label" id="articles-heading">Latest articles</h2>
        ${latest.length
          ? `<ul class="article-list">${latest.map(articleItem).join("")}</ul>
             ${articles.length > latest.length ? `<p class="more-link"><a href="/articles">All ${articles.length} articles →</a></p>` : ""}`
          : `<p class="empty">No articles yet.</p>`}
      </section>
    </main>`;
}

export function renderArticleList(el) {
  el.innerHTML = `
    ${hero("ARTICLES", "", `${articles.length} article${articles.length === 1 ? "" : "s"}`, { small: true })}
    <main class="page page-narrow">
      ${articles.length ? `<ul class="article-list">${articles.map(articleItem).join("")}</ul>` : `<p class="empty">No articles yet.</p>`}
    </main>`;
}

export async function renderArticle(el, slug) {
  const article = articles.find((a) => a.slug === slug);
  if (!article) return renderNotFound(el);
  const { default: html } = await article.load();
  document.title = `${article.title} · ${SITE}`;
  el.innerHTML = `
    <main class="page page-narrow">
      <p class="crumbs"><a href="/articles">← Articles</a></p>
      <article class="prose">
        <header class="article-header">
          <h1>${esc(article.title)}</h1>
          ${article.date ? `<time datetime="${esc(article.date)}">${esc(formatDate(article.date))}</time>` : ""}
          ${article.draft ? `<span class="draft-tag">Draft: not published by yarn build</span>` : ""}
        </header>
        ${html}
      </article>
    </main>`;
}

export function renderNotFound(el) {
  document.title = `Not found · ${SITE}`;
  el.innerHTML = `
    ${hero("NOT FOUND", "", "Nothing lives at this address", { small: true })}
    <main class="page page-narrow">
      <p>Try one of the tools:</p>
      <ul class="plain-list">${tools.map((t) => `<li><a href="${t.path}">${esc(t.name)}</a></li>`).join("")}</ul>
      <p>Or head <a href="/">home</a>.</p>
    </main>`;
}
