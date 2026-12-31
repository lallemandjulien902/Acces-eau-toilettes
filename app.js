"use strict";
const C = window.CONFIG || {};
const URL_API = (C.supabaseUrl || "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const CLE = (C.supabaseCle || "").trim();
const DEMO = !URL_API || !CLE;
const ZONE = { s: -21.45, n: -20.8, o: 55.15, e: 55.9 };
const TYPES = { toilettes: "Toilettes", douche: "Douche", point_eau: "Point d'eau" };
const ETATS = { ok: "Ça fonctionne", probleme: "Problème signalé", hors_service: "Fermé ou hors service" };
const ICONES = {
  toilettes: "WC",
  douche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 21V7a4 4 0 0 1 8 0v2M8 10h9M9 14v1M13 14v1M17 14v1M9 19v1M13 19v1M17 19v1"/></svg>',
  point_eau: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"/></svg>'
};
const $ = s => document.querySelector(s);

let lieux = [], etats = {}, filtre = "tous", pmr = false, moi = null, marqueurMoi = null;

/* ---------- petits outils ---------- */
// Tout texte venant du public passe par textContent : pas d'injection HTML possible.
function el(tag, props, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k in n) n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...enfants.filter(x => x !== null && x !== undefined && x !== false));
  return n;
}
let minuterie;
function toast(t) {
  $("#toast").textContent = t; $("#toast").hidden = false;
  clearTimeout(minuterie); minuterie = setTimeout(() => $("#toast").hidden = true, 5000);
}
function info(t) { $("#info").textContent = t; $("#info").hidden = !t; }
function lireLocal(k, defaut) { try { return JSON.parse(localStorage.getItem(k)) ?? defaut; } catch { return defaut; } }
function ecrireLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
function anciennete(d) {
  const j = Math.floor((Date.now() - new Date(d)) / 864e5);
  return j < 1 ? "aujourd'hui" : j === 1 ? "hier" : j < 60 ? `il y a ${j} jours` : `il y a ${Math.floor(j / 30)} mois`;
}
function nomDe(l) { return l.nom || TYPES[l.type]; }
function distance(l) {
  const c = moi || carte.getCenter();
  return L.latLng(c).distanceTo([l.latitude, l.longitude]);
}

/* ---------- données ---------- */
const DEMO_LIEUX = [
  ["d1", "toilettes", "Exemple : toilettes du front de mer", -20.874, 55.445, true],
  ["d2", "point_eau", "Exemple : robinet du parc", -20.884, 55.456, null],
  ["d3", "douche", "Exemple : douche de plage", -21.085, 55.223, false],
  ["d4", "toilettes", "Exemple : toilettes de l'aire de pique-nique", -21.2, 55.57, null]
].map(([id, type, nom, latitude, longitude, acces_pmr]) => ({ id, type, nom, latitude, longitude, acces_pmr }));

async function api(chemin, corps) {
  const r = await fetch(`${URL_API}/rest/v1/${chemin}`, {
    method: corps ? "POST" : "GET",
    headers: { apikey: CLE, "Content-Type": "application/json", ...(corps && { Prefer: "return=minimal" }) },
    body: corps && JSON.stringify(corps)
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw Object.assign(new Error(e.message || `Erreur ${r.status}`), { refus: r.status >= 400 && r.status < 500 });
  }
  return corps ? null : r.json();
}
async function toutLire(table, ordre) {
  const tout = [];
  for (;;) {
    const page = await api(`${table}?select=*&order=${ordre}&limit=1000&offset=${tout.length}`);
    tout.push(...page);
    if (page.length < 1000) return tout;
  }
}
async function charger() {
  if (DEMO) {
    info("Mode démonstration : lieux fictifs, rien n'est envoyé.");
    lieux = [...DEMO_LIEUX]; etats = lireLocal("demo_etats", {});
    return dessiner();
  }
  const cache = lireLocal("cache", null);
  if (cache) { lieux = cache.lieux; etats = cache.etats; dessiner(); }
  try {
    const [a, b] = await Promise.all([toutLire("lieux", "id"), toutLire("dernier_etat", "lieu_id")]);
    lieux = a; etats = Object.fromEntries(b.map(s => [s.lieu_id, s]));
    ecrireLocal("cache", { lieux, etats });
    info(lieux.length ? "" : "Aucun lieu publié pour l'instant.");
    dessiner();
  } catch (e) {
    console.error(e);
    info(cache ? "Hors connexion : dernières données enregistrées." : "Impossible de charger les lieux. Réessayez plus tard.");
  }
}
// Sans réseau, l'envoi est gardé sur le téléphone puis renvoyé à la prochaine connexion.
async function envoyer(table, corps) {
  if (DEMO) return "demo";
  try { await api(table, corps); return "envoye"; }
  catch (e) {
    if (e.refus) throw e;
    if (!ecrireLocal("attente", [...lireLocal("attente", []), { table, corps }])) throw e;
    return "attente";
  }
}
let vidage = false;
async function viderAttente() {
  if (DEMO || vidage) return;
  vidage = true;
  let envoyes = 0;
  try {
    for (;;) {
      const [premier, ...reste] = lireLocal("attente", []);
      if (!premier) break;
      try { await api(premier.table, premier.corps); envoyes++; }
      catch (e) { if (!e.refus) break; }
      if (!ecrireLocal("attente", reste)) break;
    }
  } finally { vidage = false; }
  if (envoyes) { toast(`${envoyes} envoi(s) en attente transmis. Merci !`); charger(); }
}

/* ---------- carte et liste ---------- */
const carte = L.map("carte", { minZoom: 9, maxZoom: 19 }).setView([-21.13, 55.53], 10);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>'
}).addTo(carte);
const groupe = L.markerClusterGroup({
  showCoverageOnHover: false, maxClusterRadius: 45,
  iconCreateFunction: c => L.divIcon({ className: "", iconSize: [40, 40], html: `<div class="groupe">${c.getChildCount()}</div>` })
}).addTo(carte);

function pin(l) { return `<div class="pin ${etats[l.id]?.etat || ""}">${ICONES[l.type]}</div>`; }
function visibles() {
  return lieux.filter(l => (filtre === "tous" || l.type === filtre) && (!pmr || l.acces_pmr === true));
}
function dessiner() {
  groupe.clearLayers();
  groupe.addLayers(visibles().map(l =>
    L.marker([l.latitude, l.longitude], { alt: nomDe(l), title: nomDe(l), icon: L.divIcon({ className: "", iconSize: [36, 36], html: pin(l) }) })
      .on("click", () => ouvrir(l))));
  if (!$("#liste").hidden) dessinerListe();
}
function dessinerListe() {
  const v = visibles().map(l => ({ l, d: distance(l) })).sort((a, b) => a.d - b.d).slice(0, 50);
  $("#liste").replaceChildren(...(v.length ? v.map(({ l, d }) => {
    const e = etats[l.id], icone = el("span", { ariaHidden: "true" });
    icone.innerHTML = pin(l); // uniquement du balisage interne, aucun texte du public
    return el("li", {}, el("button", { onclick: () => ouvrir(l) }, icone, el("span", {}, nomDe(l),
      el("small", {}, `${TYPES[l.type]}, à ${d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1).replace(".", ",") + " km"} ${moi ? "de vous" : "du centre de la carte"}`),
      el("small", {}, e ? `${ETATS[e.etat]}, ${anciennete(e.cree_le)}` : "Aucun signalement"))));
  }) : [el("li", { className: "doux" }, "Aucun lieu pour ce filtre.")]));
}

/* ---------- fenêtres ---------- */
function montrer(...n) {
  $("#contenu").replaceChildren(...n.filter(Boolean));
  if (!$("#fiche").open) $("#fiche").showModal();
  $("#fiche").scrollTop = 0;
}
const fermer = () => $("#fiche").close();
$("#fiche .x").onclick = fermer;
$("#fiche").onclick = e => { if (e.target === $("#fiche")) fermer(); };

function ouvrir(l) {
  const e = etats[l.id], faits = [];
  if (e) {
    if (e.proprete) faits.push("Propreté : " + ["", "sale", "moyenne", "propre"][e.proprete]);
    for (const [k, t] of [["eau", "Eau"], ["papier", "Papier"], ["savon", "Savon"], ["pmr", "Accès fauteuil utilisable"]])
      if (typeof e[k] === "boolean") faits.push(`${t} : ${e[k] ? "oui" : "non"}`);
  }
  const acces = [l.acces_pmr === true && "Accessible PMR", l.acces_pmr === false && "Non accessible PMR",
    l.payant === true && "Payant", l.horaires && "Horaires : " + l.horaires].filter(Boolean).join(". ");
  montrer(
    el("h2", {}, nomDe(l)), el("p", { className: "doux" }, TYPES[l.type] + (acces ? ". " + acces : "")),
    l.precisions && el("p", { className: "doux" }, l.precisions),
    el("p", { className: "etat " + (e?.etat || "") }, e ? ETATS[e.etat] : "Aucun signalement pour l'instant"),
    e && el("p", { className: "doux" }, "Signalé " + anciennete(e.cree_le)),
    faits.length > 0 && el("ul", { className: "faits" }, ...faits.map(f => el("li", {}, f))),
    l.type === "point_eau" && el("p", { className: "doux" }, "L'application ne garantit pas que l'eau est potable. Fiez-vous à l'affichage sur place."),
    el("div", { className: "deux" },
      el("a", { className: "b lien", target: "_blank", rel: "noopener", href: `https://www.google.com/maps/dir/?api=1&destination=${l.latitude},${l.longitude}` }, "Itinéraire"),
      el("button", { className: "b p", onclick: () => formulaire(l) }, "Signaler l'état"))
  );
}
function choix(titre, nom, options, requis) {
  return el("fieldset", {}, el("legend", {}, titre), el("div", { className: "choix" },
    ...options.map(([v, t]) => el("label", {}, el("input", { type: "radio", name: nom, value: v, required: !!requis }), el("span", {}, t)))));
}
const OUI_NON = [["true", "Oui"], ["false", "Non"], ["", "Je ne sais pas"]];
const bool = v => v === "true" ? true : v === "false" ? false : null;

async function soumettre(form, table, corps, merci) {
  const b = form.querySelector("[type=submit]");
  b.disabled = true; b.textContent = "Envoi…";
  try {
    const r = await envoyer(table, corps);
    fermer();
    toast(r === "attente" ? "Pas de réseau : ce sera envoyé à la prochaine ouverture avec connexion." : r === "demo" ? "Démonstration : rien n'a été envoyé." : merci);
    return r;
  } catch (e) {
    toast(/^Trop de/.test(e.message) ? e.message + ". Réessayez plus tard." : "L'envoi a été refusé. Réessayez plus tard.");
    b.disabled = false; b.textContent = "Envoyer";
  }
}
function formulaire(l) {
  const wc = l.type === "toilettes";
  const f = el("form", {},
    el("h2", {}, "Signaler l'état"), el("p", { className: "doux" }, nomDe(l)),
    choix("État général", "etat", [["ok", "Fonctionne"], ["probleme", "Problème"], ["hors_service", "Fermé ou hors service"]], true),
    choix("Propreté", "proprete", [["3", "Propre"], ["2", "Moyen"], ["1", "Sale"]]),
    choix("L'eau coule ?", "eau", OUI_NON),
    wc && choix("Papier disponible ?", "papier", OUI_NON),
    wc && choix("Savon disponible ?", "savon", OUI_NON),
    choix("Utilisable en fauteuil roulant ?", "pmr", OUI_NON),
    el("label", { className: "lab", htmlFor: "com" }, "Commentaire (facultatif)"),
    el("textarea", { id: "com", name: "commentaire", maxLength: 500 }),
    el("p", { className: "doux" }, "Lu par l'association, non publié. N'indiquez aucun nom ni donnée personnelle."),
    el("button", { type: "submit", className: "b p", style: "width:100%" }, "Envoyer"));
  f.onsubmit = async ev => {
    ev.preventDefault();
    const d = new FormData(f);
    const corps = {
      lieu_id: l.id, etat: d.get("etat"), proprete: d.get("proprete") ? +d.get("proprete") : null,
      eau: bool(d.get("eau")), papier: bool(d.get("papier")), savon: bool(d.get("savon")), pmr: bool(d.get("pmr")),
      commentaire: d.get("commentaire").trim() || null
    };
    const r = await soumettre(f, "signalements", corps, "Merci, votre signalement est en ligne.");
    if (r) {
      const { commentaire, ...visible } = corps;
      etats[l.id] = { ...visible, cree_le: new Date().toISOString() };
      ecrireLocal(DEMO ? "demo_etats" : "cache", DEMO ? etats : { lieux, etats });
      dessiner();
    }
  };
  montrer(f);
}
function formulaireLieu(p) {
  const f = el("form", {},
    el("h2", {}, "Ajouter un lieu"),
    choix("Type", "type", Object.entries(TYPES), true),
    el("label", { className: "lab", htmlFor: "nom" }, "Nom ou repère"),
    el("input", { type: "text", id: "nom", name: "nom", required: true, maxLength: 120, placeholder: "Ex. : toilettes du parking de la plage" }),
    choix("Accessible en fauteuil roulant ?", "acces_pmr", OUI_NON),
    el("label", { className: "lab", htmlFor: "pre" }, "Précisions (facultatif)"),
    el("textarea", { id: "pre", name: "precisions", maxLength: 300 }),
    el("p", { className: "doux" }, "Le lieu apparaîtra sur la carte après vérification par l'association. N'indiquez aucune donnée personnelle."),
    el("button", { type: "submit", className: "b p", style: "width:100%" }, "Envoyer"));
  f.onsubmit = ev => {
    ev.preventDefault();
    const d = new FormData(f);
    soumettre(f, "lieux", {
      type: d.get("type"), nom: d.get("nom").trim(), latitude: +p.lat.toFixed(6), longitude: +p.lng.toFixed(6),
      acces_pmr: bool(d.get("acces_pmr")), precisions: d.get("precisions").trim() || null
    }, "Merci, le lieu sera publié après vérification.");
  };
  montrer(f);
}

/* ---------- boutons ---------- */
$("#filtres").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  if ("pmr" in b.dataset) { pmr = !pmr; b.setAttribute("aria-pressed", pmr); }
  else { filtre = b.dataset.f; document.querySelectorAll("[data-f]").forEach(x => x.setAttribute("aria-pressed", x === b)); }
  dessiner();
};
function basculer(liste) {
  $("#liste").hidden = !liste; $("#vue").textContent = liste ? "Carte" : "Liste";
  if (liste) dessinerListe(); else carte.invalidateSize();
}
$("#vue").onclick = () => { placer(false); basculer($("#liste").hidden); };
$("#position").onclick = () => {
  if (!navigator.geolocation) return toast("La géolocalisation n'est pas disponible sur cet appareil.");
  toast("Recherche de votre position…");
  navigator.geolocation.getCurrentPosition(p => {
    $("#toast").hidden = true;
    const pos = L.latLng(p.coords.latitude, p.coords.longitude);
    if (pos.lat < ZONE.s || pos.lat > ZONE.n || pos.lng < ZONE.o || pos.lng > ZONE.e) return toast("Vous semblez être en dehors de La Réunion.");
    moi = pos;
    marqueurMoi?.remove();
    marqueurMoi = L.marker(moi, { interactive: false, icon: L.divIcon({ className: "", iconSize: [18, 18], html: '<div class="moi"></div>' }) }).addTo(carte);
    carte.setView(moi, 16);
    if (!$("#liste").hidden) dessinerListe();
  }, () => toast("Position indisponible. Autorisez la localisation dans les réglages du navigateur."), { enableHighAccuracy: true, timeout: 15000 });
};
function placer(oui) { $("#viseur").hidden = $("#placer").hidden = !oui; }
$("#ajouter").onclick = () => { basculer(false); placer(true); };
$("#annuler").onclick = () => placer(false);
$("#valider").onclick = () => {
  if (carte.getZoom() < 15) return toast("Zoomez davantage pour être précis.");
  const p = carte.getCenter();
  if (p.lat < ZONE.s || p.lat > ZONE.n || p.lng < ZONE.o || p.lng > ZONE.e) return toast("Cet emplacement est en dehors de La Réunion.");
  placer(false); formulaireLieu(p);
};
$("#apropos").onclick = () => montrer(
  el("h2", {}, "À propos"),
  el("p", {}, `Application participative proposée par ${C.association || "l'association"}. Contact : ${C.contact || "à compléter"}.`),
  el("p", {}, "Couleurs et formes : rond vert, fonctionne. Carré arrondi orange, problème. Carré rouge, fermé ou hors service. Rond gris, aucun signalement."),
  el("h2", {}, "Installer l'application"),
  el("p", {}, "iPhone : dans Safari, touchez Partager puis « Sur l'écran d'accueil ». Android : dans Chrome, ouvrez le menu puis « Ajouter à l'écran d'accueil » ou « Installer »."),
  el("h2", {}, "Vos données"),
  el("p", {}, "Aucun compte n'est demandé. Votre position sert à centrer la carte et n'est pas enregistrée. Seuls l'état du lieu, la date, votre commentaire ou l'emplacement du lieu proposé sont conservés. Les hébergeurs (site, base de données, fond de carte) reçoivent votre adresse IP pour des raisons techniques. Pour toute demande, écrivez au contact ci-dessus."),
  el("p", { className: "doux" }, "Carte et lieux d'origine : © contributeurs OpenStreetMap, licence ODbL."));

/* ---------- démarrage ---------- */
charger().then(viderAttente);
addEventListener("online", viderAttente);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(console.error);
