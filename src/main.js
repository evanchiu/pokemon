import "./styles/site.css";
import { tools, toolFor } from "./tools.js";
import { renderHome, renderArticleList, renderArticle, renderNotFound } from "./pages.js";
import { esc } from "./shared/util.js";

const SITE = "pokemon.evanchiu.com";
const view = document.getElementById("view");
const credits = document.getElementById("credits");

// ── Header: tool switcher ────────────────────────────────────────────────────

const switcher = document.querySelector(".tool-switcher");
const switchButton = switcher.querySelector(".switcher-button");
const menu = document.getElementById("tool-menu");

document.getElementById("tool-list").innerHTML = tools
  .map((t) => `<li><a href="${t.path}" data-tool="${t.id}" style="--a1:${t.accent[0]};--a2:${t.accent[1]}">
      <span class="menu-swatch" aria-hidden="true"></span>
      <span class="menu-text"><span class="menu-name">${esc(t.name)}</span><span class="menu-blurb">${esc(t.blurb)}</span></span>
    </a></li>`)
  .join("");

function setMenuOpen(open, { focus = false } = {}) {
  menu.hidden = !open;
  switchButton.setAttribute("aria-expanded", String(open));
  if (open && focus) (menu.querySelector('[aria-current="page"]') ?? menu.querySelector("a")).focus();
}
switchButton.addEventListener("click", () => setMenuOpen(menu.hidden, { focus: true }));
document.addEventListener("click", (e) => {
  if (!menu.hidden && !switcher.contains(e.target)) setMenuOpen(false);
});
switcher.addEventListener("keydown", (e) => {
  const links = [...menu.querySelectorAll("a")];
  const i = links.indexOf(document.activeElement);
  if (e.key === "Escape" && !menu.hidden) {
    setMenuOpen(false);
    switchButton.focus();
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (menu.hidden) return setMenuOpen(true, { focus: true });
    const step = e.key === "ArrowDown" ? 1 : -1;
    links[(i + step + links.length) % links.length].focus();
  }
});
// Close when keyboard focus moves elsewhere. Safari doesn't focus links or
// buttons on click, so pressing a menu item blurs to nothing (relatedTarget
// null); closing then would swallow the click. Outside clicks are handled above.
switcher.addEventListener("focusout", (e) => {
  if (e.relatedTarget && !switcher.contains(e.relatedTarget)) setMenuOpen(false);
});

function updateHeader(route) {
  const tool = route.tool;
  document.getElementById("switcher-label").textContent = tool ? tool.name : "Tools";
  switcher.classList.toggle("has-tool", !!tool);
  for (const a of menu.querySelectorAll("a")) {
    if (tool && a.dataset.tool === tool.id) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  for (const a of document.querySelectorAll(".site-nav a")) {
    if (route.section === a.dataset.section) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

// ── Router ───────────────────────────────────────────────────────────────────

function resolve(pathname) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return { kind: "page", render: renderHome, title: null };
  if (path === "/articles") return { kind: "page", section: "articles", render: renderArticleList, title: "Articles" };
  const article = path.match(/^\/articles\/([\w-]+)$/);
  if (article) return { kind: "page", section: "articles", render: (el) => renderArticle(el, article[1]), title: null };
  const owned = toolFor(path);
  if (owned) return { kind: "tool", ...owned, title: owned.tool.name };
  return { kind: "page", render: renderNotFound, title: "Not found" };
}

let current = null; // { route, instance, key }
let navToken = 0;

function setLayout(layout) {
  if (layout) document.body.dataset.layout = layout;
  else delete document.body.dataset.layout;
}

const ctxFor = (route) => ({
  subpath: route.subpath,
  navigate,
  replaceUrl,
  setLayout: (layout) => setLayout(layout ?? route.tool.layout),
});

async function render() {
  const token = ++navToken;
  const route = resolve(location.pathname);
  updateHeader(route);
  setMenuOpen(false);
  credits.innerHTML = route.tool?.credits ?? "";
  document.title = route.title ? `${route.title} · ${SITE}` : SITE;

  // Same tool, different subpath or query: let the tool handle it in place.
  if (route.kind === "tool" && current?.route.tool === route.tool) {
    current.route = route;
    if (current.instance?.update) return current.instance.update(route.subpath, ctxFor(route));
  }

  current?.instance?.unmount?.();
  current = { route, instance: null };
  setLayout(route.tool?.layout);
  view.replaceChildren();

  if (route.kind === "page") {
    await route.render(view);
    return;
  }

  // Tools load lazily; only show "Loading" if that takes a moment.
  const slow = setTimeout(() => {
    if (token === navToken) view.innerHTML = `<p class="view-status">Loading ${esc(route.tool.name)}…</p>`;
  }, 150);
  let mod;
  try {
    mod = await route.tool.load();
  } catch (err) {
    clearTimeout(slow);
    if (token !== navToken) return;
    view.innerHTML = `<p class="view-status">Couldn't load ${esc(route.tool.name)}. <a href="${location.pathname}" data-reload>Reload the page</a> to try again.</p>`;
    console.error(err);
    return;
  }
  clearTimeout(slow);
  if (token !== navToken) return; // a later navigation won

  const el = document.createElement("div");
  el.className = `tool tool-${route.tool.id}`;
  view.replaceChildren(el);
  current.instance = mod.mount(el, ctxFor(route)) ?? null;
}

let lastLocation = location.pathname + location.search;

/**
 * Go to a URL in the app, adding a history entry (or replacing the current one).
 * `scroll: false` keeps the scroll position, for a tool changing its own state.
 */
export function navigate(url, { replace = false, scroll = true } = {}) {
  const target = new URL(url, location.href);
  const same = target.pathname + target.search === location.pathname + location.search;
  history[replace ? "replaceState" : "pushState"](null, "", target);
  lastLocation = target.pathname + target.search;
  if (same && target.hash) return document.getElementById(decodeURIComponent(target.hash.slice(1)))?.scrollIntoView();
  if (same) return;
  render().then(() => {
    if (target.hash) document.getElementById(decodeURIComponent(target.hash.slice(1)))?.scrollIntoView();
    else if (scroll) window.scrollTo(0, 0);
  });
}

/** Change the URL without a new history entry or a render, e.g. to spell out a tool's defaults. */
export function replaceUrl(url) {
  const target = new URL(url, location.href);
  history.replaceState(history.state, "", target);
  lastLocation = target.pathname + target.search;
}

window.addEventListener("popstate", () => {
  const now = location.pathname + location.search;
  if (now === lastLocation) return; // only the #hash changed
  lastLocation = now;
  render();
});

// Same-origin links navigate in place; hash-only links scroll as usual.
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest("a[href]");
  if (!a || a.target || a.hasAttribute("download") || a.hasAttribute("data-reload")) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  if (url.pathname + url.search === location.pathname + location.search && url.hash) return;
  if (/\.\w+$/.test(url.pathname)) return; // files such as /img/x.png
  e.preventDefault();
  navigate(url.href);
  a.blur();
});

// First load: once the page is drawn, honor a #hash such as /video-game-history/region#johto.
render().then(() => {
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
});
