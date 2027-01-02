"use strict";
const C = window.CONFIG || {};
const URL_API = (C.supabaseUrl || "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const CLE = (C.supabaseCle || "").trim();
const DEMO = !URL_API || !CLE;
const ZONE = { s: -21.45, n: -20.8, o: 55.15, e: 55.9 };
const TYPES = { douche: "Douche", toilettes: "Toilettes", point_eau: "Point d'eau" };
const ETATS = { ok: "Ça fonctionne", probleme: "Problème signalé", hors_service: "Fermé ou hors service" };
const ICONES = {
  toilettes: "WC",
  douche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 21V7a4 4 0 0 1 8 0v2M8 10h9M9 14v1M13 14v1M17 14v1M9 19v1M13 19v1M17 19v1"/></svg>',
  point_eau: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"/></svg>'
};
const $ = s => document.querySelector(s);
const TYPES_QUESTION = ["choix", "boutons", "liste", "cases", "texte"];
let erreurFormulaire = Array.isArray(window.FORMULAIRES) ? "" : "Erreur dans formulaires.js : vérifiez les guillemets, accolades et virgules.";
const QUESTIONS = (Array.isArray(window.FORMULAIRES) ? window.FORMULAIRES : []).filter((q, i, t) => {
  const ok = q && /^[a-z0-9_]+$/.test(q.id || "") && q.question && TYPES_QUESTION.includes(q.type) && Array.isArray(q.lieux) &&
    (q.type === "texte" || (Array.isArray(q.options) && q.options.length)) && t.findIndex(x => x && x.id === q.id) === i;
  if (!ok) erreurFormulaire = `Erreur dans formulaires.js : question n° ${i + 1} (${q?.id || "sans id"}) ignorée.`;
  return ok;
});
const MAX_QUESTIONS = 5; // état compris
// "🤮 Sale" -> { emoji: "🤮", texte: "Sale" }. Seul le texte est enregistré.
function lireOption(o) {
  const i = o.indexOf(" ");
  return i > 0 && !/[\p{L}\p{N}]/u.test(o.slice(0, i)) || i > 0 && /\p{Emoji_Presentation}|\uFE0F/u.test(o.slice(0, i))
    ? { emoji: o.slice(0, i), texte: o.slice(i + 1).trim() } : { emoji: "", texte: o };
}
const avecEmoji = (q, v) => { const o = (q.options || []).map(lireOption).find(x => x.texte === v); return o?.emoji ? `${o.emoji} ${v}` : v; };
const questionsDe = l => QUESTIONS.filter(q => q.lieux.includes(l.type));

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
function info(t) { t = erreurFormulaire || t; $("#info").textContent = t; $("#info").hidden = !t; }
function lireLocal(k, defaut) { try { return JSON.parse(localStorage.getItem(k)) ?? defaut; } catch { return defaut; } }
function ecrireLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
function anciennete(d) {
  const j = Math.floor((Date.now() - new Date(d)) / 864e5);
  return j < 1 ? "aujourd'hui" : j === 1 ? "hier" : j < 60 ? `il y a ${j} jours` : `il y a ${Math.floor(j / 30)} mois`;
}
function nomDe(l) { return l.nom || TYPES[l.type]; }
// Type à préciser seulement si le nom ne commence pas déjà par lui
const typeUtile = l => l.nom && !l.nom.startsWith(TYPES[l.type]) && TYPES[l.type];
function distance(l) {
  const c = moi || carte.getCenter();
  return L.latLng(c).distanceTo([l.latitude, l.longitude]);
}

/* ---------- communes ---------- */
const communes = new Map(); // mémorise le résultat pour chaque lieu
function communeDe(l) {
  if (communes.has(l.id)) return communes.get(l.id);
  const x = l.longitude, y = l.latitude, k = Math.cos(y * Math.PI / 180);
  let nom = "", proche = Infinity;
  for (const [n, zones] of window.COMMUNES || []) for (const z of zones) {
    let dedans = false;
    for (let i = 0, j = z.length - 1; i < z.length; j = i++) {
      const [xi, yi] = z[i], [xj, yj] = z[j];
      if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) dedans = !dedans;
      const d = ((xi - x) * k) ** 2 + (yi - y) ** 2;
      if (d < proche) { proche = d; nom = n; } // bord de mer : commune la plus proche
    }
    if (dedans) { communes.set(l.id, n); return n; }
  }
  communes.set(l.id, nom || "Autres lieux");
  return communes.get(l.id);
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
/* ---------- photos ---------- */
const stockage = (chemin, options) => fetch(`${URL_API}/storage/v1/object/photos/${chemin}`,
  { ...options, headers: { apikey: CLE, Authorization: `Bearer ${CLE}`, ...options?.headers } });
// Réduit l'image et retire ses données cachées (dont la position GPS) en la redessinant.
async function reduire(fichier) {
  const img = new Image(), url = URL.createObjectURL(fichier);
  try {
    img.src = url; await img.decode();
    const e = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = el("canvas", { width: Math.round(img.naturalWidth * e), height: Math.round(img.naturalHeight * e) });
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.75, 0.5, 0.3]) {
      const b = await new Promise(r => c.toBlob(r, "image/jpeg", q));
      if (b && b.size < 1e6) return b;
    }
    throw new Error("photo trop lourde");
  } finally { URL.revokeObjectURL(url); }
}
async function envoyerPhotos(lieuId, fichiers) {
  let echecs = 0;
  for (const f of fichiers) {
    try {
      const image = await reduire(f), chemin = uuid() + ".jpg";
      const r = await stockage(chemin, { method: "POST", body: image, headers: { "Content-Type": "image/jpeg" } });
      if (!r.ok) throw new Error(await r.text());
      await api("photos", { lieu_id: lieuId, chemin });
    } catch (e) { console.error(e); echecs++; }
  }
  return echecs;
}
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  return [...b].map(x => x.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
let imagesOuvertes = [];
async function montrerPhotos(l, zone) {
  if (DEMO) return;
  try {
    for (const p of await api(`photos?select=chemin&lieu_id=eq.${encodeURIComponent(l.id)}&statut=eq.publie&order=cree_le.desc&limit=6`)) {
      const r = await stockage(p.chemin);
      if (!r.ok || !zone.isConnected) continue;
      const url = URL.createObjectURL(await r.blob()); imagesOuvertes.push(url);
      zone.append(el("img", { src: url, alt: "Photo de " + nomDe(l) }));
    }
  } catch (e) { console.error(e); }
}
const champPhotos = () => el("div", {},
  el("label", { className: "lab", htmlFor: "pho" }, "Photos (facultatif, 2 maximum)"),
  el("input", { type: "file", id: "pho", name: "photos", accept: "image/*", multiple: true,
    onchange: e => { if (e.target.files.length > 2) { e.target.value = ""; toast("Deux photos au maximum."); } } }),
  el("p", { className: "doux" }, "Montrez le lieu, jamais des personnes. Les photos sont publiées après vérification par l'association."));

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
const carte = L.map("carte", { minZoom: 9, maxZoom: 19, zoomControl: false }).setView([-21.13, 55.53], 10);
L.control.zoom({ position: "bottomright", zoomInTitle: "Zoomer", zoomOutTitle: "Dézoomer" }).addTo(carte);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">contributeur·ices OpenStreetMap</a>'
}).addTo(carte);
const groupe = L.markerClusterGroup({
  showCoverageOnHover: false, maxClusterRadius: 45,
  iconCreateFunction: c => L.divIcon({ className: "", iconSize: [40, 40], html: `<div class="groupe">${c.getChildCount()}</div>` })
}).addTo(carte);

function pin(l) { return `<div class="pin ${etats[l.id]?.etat || ""}">${ICONES[l.type]}</div>`; }
function visibles() {
  return lieux.filter(l => (filtre === "tous" || l.type === filtre) && (!pmr || estPmr(l) === true));
}
// Le dernier signalement prime sur l'information d'origine. null : non renseigné
function estPmr(l) {
  const v = etats[l.id]?.reponses?.pmr;
  return v === "Oui" ? true : v === "Non" ? false : l.acces_pmr ?? null;
}
function notePmr() {
  const base = lieux.filter(l => filtre === "tous" || l.type === filtre);
  const oui = base.filter(l => estPmr(l) === true).length, inconnu = base.filter(l => estPmr(l) === null).length;
  $("#note").hidden = !pmr;
  $("#note").textContent = `${oui} lieux indiqués accessibles. Pour ${inconnu} autres, l'accessibilité n'est pas encore connue.`;
}
function dessiner() {
  groupe.clearLayers();
  groupe.addLayers(visibles().map(l =>
    L.marker([l.latitude, l.longitude], { alt: nomDe(l), title: nomDe(l), icon: L.divIcon({ className: "", iconSize: [36, 36], html: pin(l) }) })
      .on("click", () => ouvrir(l))));
  notePmr();
  if (!$("#liste").hidden) dessinerListe();
  if (!$("#bord").hidden) dessinerBord();
}
// Lieux de même nom, comme « parc du Colosse (2) » : on précise le côté
let cotes = null, cotesDe = null;
function cote(l) {
  if (cotesDe !== lieux) {
    cotes = new Map(); cotesDe = lieux;
    const g = new Map();
    for (const x of lieux) {
      const b = x.nom?.match(/^[^,]+, (.+) \(\d+\)$/)?.[1];
      if (b) { const c = b + "|" + communeDe(x); g.set(c, [...(g.get(c) || []), x]); }
    }
    for (const a of g.values()) {
      if (a.length < 2) continue;
      const la = somme(a.map(x => x.latitude)) / a.length, lo = somme(a.map(x => x.longitude)) / a.length;
      for (const x of a) {
        const n = (x.latitude - la) * 111000, e = (x.longitude - lo) * 104000;
        if (Math.hypot(n, e) < 20) continue;
        const i = Math.round(Math.atan2(e, n) / (Math.PI / 4) + 8) % 8;
        cotes.set(x.id, ["côté nord", "côté nord-est", "côté est", "côté sud-est", "côté sud", "côté sud-ouest", "côté ouest", "côté nord-ouest"][i]);
      }
    }
  }
  return cotes.get(l.id);
}
const ouvertes = new Set(); // communes dépliées
function ligne({ l, d }) {
  const e = etats[l.id], icone = el("span", { ariaHidden: "true" });
  icone.innerHTML = pin(l); // uniquement du balisage interne, aucun texte du public
  const loin = moi && `à ${d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1).replace(".", ",") + " km"} de vous`;
  const detail = [typeUtile(l), l.precisions?.length <= 60 && l.precisions, cote(l), loin].filter(Boolean).join(", ");
  return el("button", { onclick: () => ouvrir(l) }, icone, el("span", {}, nomDe(l), detail && el("small", {}, detail),
    el("small", {}, e ? `${ETATS[e.etat]}, ${anciennete(e.cree_le)}` : "Aucun signalement")));
}
const sansArticle = n => n.replace(/^(L'|Les |Le |La )/, "");
function dessinerListe() {
  const groupes = new Map();
  for (const l of visibles()) {
    const c = communeDe(l);
    if (!groupes.has(c)) groupes.set(c, []);
    groupes.get(c).push({ l, d: distance(l) });
  }
  const ici = moi && communeDe({ id: `moi ${moi.lat} ${moi.lng}`, latitude: moi.lat, longitude: moi.lng });
  if (ici && !ouvertes.size) ouvertes.add(ici);
  const noms = [...groupes.keys()].sort((a, b) => (b === ici) - (a === ici) || sansArticle(a).localeCompare(sansArticle(b), "fr"));
  $("#liste").replaceChildren(...(noms.length ? noms.map(c => {
    const g = groupes.get(c).sort((a, b) => moi ? a.d - b.d : !a.l.nom - !b.l.nom || nomDe(a.l).localeCompare(nomDe(b.l), "fr", { numeric: true }));
    const d = el("details", { open: ouvertes.has(c) }, el("summary", {}, c, c === ici && el("small", {}, "votre commune"), el("b", {}, String(g.length))));
    const remplir = () => { if (d.children.length === 1) d.append(...g.map(ligne)); };
    if (d.open) remplir();
    d.ontoggle = () => { if (d.open) { remplir(); ouvertes.add(c); } else ouvertes.delete(c); };
    return d;
  }) : [el("p", { className: "doux" }, "Aucun lieu pour ce filtre.")]));
}

/* ---------- fenêtres ---------- */
function montrer(...n) {
  $("#contenu").replaceChildren(...n.filter(Boolean));
  if (!$("#fiche").open) $("#fiche").showModal();
  $("#fiche").scrollTop = 0;
}
$("#fiche").onclose = () => { imagesOuvertes.forEach(u => URL.revokeObjectURL(u)); imagesOuvertes = []; };
const fermer = () => $("#fiche").close();
$("#fiche .x").onclick = fermer;
$("#fiche").onclick = e => { if (e.target === $("#fiche")) fermer(); };

function ouvrir(l) {
  const e = etats[l.id], faits = [];
  for (const q of questionsDe(l)) {
    const v = e?.reponses?.[q.id];
    if (v && q.type !== "texte") faits.push(`${q.titre || q.question} : ${[].concat(v).map(x => avecEmoji(q, x)).join(", ")}`);
  }
  const zonePhotos = el("div", { className: "photos" });
  const p = estPmr(l), acces = [p === true ? "Accessible PMR" : p === false ? "Non accessible PMR" : "Accès PMR non renseigné",
    l.payant === true && "Payant", l.horaires && "Horaires : " + l.horaires].filter(Boolean).join(". ");
  montrer(
    el("h2", {}, nomDe(l)), el("p", { className: "doux" }, [typeUtile(l), communeDe(l), cote(l), acces].filter(Boolean).join(". ")),
    l.precisions && el("p", { className: "doux" }, l.precisions),
    el("p", { className: "etat " + (e?.etat || "") }, e ? ETATS[e.etat] : "État inconnu"),
    !e && el("p", { className: "doux" }, "Vous y êtes ? Soyez la première personne à signaler son état."),
    e && el("p", { className: "doux" }, "Signalé " + anciennete(e.cree_le)),
    zonePhotos,
    faits.length > 0 && el("ul", { className: "faits" }, ...faits.map(f => el("li", {}, f))),
    l.type === "point_eau" && el("p", { className: "doux" }, "L'application ne garantit pas que l'eau est potable. Fiez-vous à l'affichage sur place."),
    el("div", { className: "deux" },
      el("button", { className: "b", onclick: () => itineraire(l) }, "Itinéraire"),
      el("button", { className: "b p", onclick: () => formulaire(l) }, "Signaler l'état")),
    el("div", { className: "liens" },
      el("button", { onclick: () => { fermer(); basculer(false); carte.setView([l.latitude, l.longitude], 18); } }, "Voir sur la carte"),
      el("button", { onclick: () => formulaireErreur(l) }, "Signaler une erreur"))
  );
  montrerPhotos(l, zonePhotos);
}
/* Itinéraire : ouvre l'application GPS choisie */
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(navigator.userAgent);
function itineraire(l) {
  const c = `${l.latitude},${l.longitude}`;
  const apps = [
    ["Google Maps", `https://www.google.com/maps/dir/?api=1&destination=${c}`],
    APPLE && ["Plans (Apple)", `https://maps.apple.com/?daddr=${c}`],
    ["Waze", `https://waze.com/ul?ll=${c}&navigate=yes`],
    ANDROID && ["Autre application GPS", `geo:${c}?q=${c}(${encodeURIComponent(nomDe(l).replace(/[()]/g, ""))})`]
  ].filter(Boolean);
  montrer(el("h2", {}, "Y aller avec…"), el("p", { className: "doux" }, nomDe(l)),
    ...apps.map(([nom, lien]) => el("a", { className: "b lien choixgps", href: lien, target: lien.startsWith("geo:") ? "" : "_blank", rel: "noopener" }, nom)),
    el("button", { className: "retour", onclick: () => ouvrir(l) }, "‹ Retour au lieu"));
}
/* Les lieux les plus proches */
let typeProche = null;
const metres = d => d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1).replace(".", ",") + " km";
function montrerProches(centre, deMoi) {
  typeProche ??= filtre;
  const zone = el("div", {}), boutons = [];
  const remplir = () => {
    boutons.forEach(([b, t]) => b.setAttribute("aria-pressed", t === typeProche));
    const v = lieux.filter(l => (typeProche === "tous" || l.type === typeProche) && (!pmr || estPmr(l) === true) && etats[l.id]?.etat !== "hors_service")
      .map(l => ({ l, d: centre.distanceTo([l.latitude, l.longitude]) })).sort((a, b) => a.d - b.d).slice(0, 3);
    zone.replaceChildren(...(v.length ? v.map(({ l, d }) => {
      const icone = el("span", { ariaHidden: "true" }), e = etats[l.id];
      icone.innerHTML = pin(l); // uniquement du balisage interne
      return el("article", { className: "proche" },
        el("button", { className: "nom", onclick: () => ouvrir(l) }, icone, el("span", {}, nomDe(l),
          el("small", {}, [`à ${metres(d)}`, cote(l)].filter(Boolean).join(", ")), el("small", {}, e ? `${ETATS[e.etat]}, ${anciennete(e.cree_le)}` : "État inconnu"))),
        el("button", { className: "b p", onclick: () => itineraire(l) }, "Y aller"));
    }) : [el("p", {}, "Aucun lieu de ce type.")]));
  };
  boutons.push(...[["douche", "Douches"], ["toilettes", "Toilettes"], ["point_eau", "Points d'eau"], ["tous", "Tous"]]
    .map(([t, n]) => [el("button", { onclick: () => { typeProche = t; remplir(); } }, n), t]));
  remplir();
  montrer(el("h2", {}, deMoi ? "Le plus proche de vous" : "Le plus proche du centre de la carte"),
    el("div", { className: "choixtype", role: "group", ariaLabel: "Type d'équipement" }, ...boutons.map(b => b[0])), zone,
    pmr && el("p", { className: "doux" }, "Seuls les lieux indiqués accessibles PMR sont affichés."),
    el("p", { className: "doux" }, "Distances à vol d'oiseau : le trajet réel peut être plus long. Les lieux signalés hors service sont écartés."));
}
$("#proche").onclick = async () => {
  if (!lieux.length) return toast("Les lieux ne sont pas encore chargés.");
  typeProche = null;
  try { await localiser(); montrerProches(moi, true); }
  catch (e) {
    montrer(el("h2", {}, "Position introuvable"), el("p", {}, e.message),
      el("p", { className: "doux" }, "Vous pouvez aussi chercher une adresse avec la loupe, puis revenir ici."),
      el("button", { className: "b p", style: "width:100%", onclick: () => montrerProches(carte.getCenter(), false) }, "Chercher autour du centre de la carte"));
  }
};
/* Erreur sur un lieu : lue par l'association, jamais publiée */
function formulaireErreur(l) {
  const f = el("form", {}, el("h2", {}, "Signaler une erreur"), el("p", { className: "doux" }, nomDe(l)),
    el("fieldset", { className: "cases" }, el("legend", {}, "Quel est le problème ?"),
      ...[["disparu", "Ce lieu n'existe plus"], ["mal_place", "Il est mal placé sur la carte"], ["nom", "Le nom est incorrect"],
        ["type", "Le type est incorrect"], ["prive", "L'accès est privé"], ["autre", "Autre"]]
        .map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "motif", value: v, required: true }), t))),
    el("label", { className: "lab", htmlFor: "det" }, "Précisions (facultatif)"),
    el("textarea", { id: "det", name: "detail", maxLength: 500, placeholder: "Ex. : il se trouve de l'autre côté du parking" }),
    el("p", { className: "doux" }, "Lu par l'association, non publié. N'indiquez aucune donnée personnelle."),
    el("button", { type: "submit", className: "b p", style: "width:100%" }, "Envoyer"));
  f.onsubmit = ev => {
    ev.preventDefault();
    const d = new FormData(f);
    soumettre(f, "erreurs", { lieu_id: l.id, motif: d.get("motif"), detail: d.get("detail").trim() || null }, l.id, "Merci, l'association va vérifier.");
  };
  montrer(f);
}
function choix(titre, nom, options, requis) {
  return el("fieldset", {}, el("legend", {}, titre), el("div", { className: "choix" },
    ...options.map(([v, t]) => el("label", {}, el("input", { type: "radio", name: nom, value: v, required: !!requis }), el("span", {}, t)))));
}
const OUI_NON = [["true", "Oui"], ["false", "Non"], ["", "Je ne sais pas"]];
const bool = v => v === "true" ? true : v === "false" ? false : null;

async function soumettre(form, table, corps, lieuId, merci) {
  const b = form.querySelector("[type=submit]"), fichiers = [...(form.querySelector("[name=photos]")?.files || [])];
  b.disabled = true; b.textContent = "Envoi…";
  try {
    const r = await envoyer(table, corps);
    if (r === "envoye" && fichiers.length) {
      b.textContent = "Envoi des photos…";
      if (await envoyerPhotos(lieuId, fichiers)) merci += " En revanche, une photo n'a pas pu être envoyée.";
    }
    fermer();
    toast(r === "attente" ? "Pas de réseau : ce sera envoyé à la prochaine ouverture avec connexion" + (fichiers.length ? ", sans les photos." : ".")
      : r === "demo" ? "Démonstration : rien n'a été envoyé." : merci);
    return r;
  } catch (e) {
    toast(/^Trop de/.test(e.message) ? e.message + ". Réessayez plus tard." : "L'envoi a été refusé. Réessayez plus tard.");
    b.disabled = false; b.textContent = "Envoyer";
  }
}
/* Signalement : une question par écran */
const CHOIX_ETAT = [["ok", "Ça fonctionne"], ["probleme", "Il y a un problème"], ["hors_service", "Fermé ou hors service"]];
function formulaire(l) {
  let etat = null, n = 0; // n : 0 = état, puis les questions, puis l'envoi
  const reponses = {}, prive = {};
  const suite = () => questionsDe(l).filter(q => !q.si || q.si.includes(etat)).slice(0, MAX_QUESTIONS - 1);
  const aller = i => { n = i; afficher(); };
  const carteChoix = (contenu, active, action) => el("button", { type: "button", className: "carte" + (active ? " active" : ""), ariaPressed: String(!!active), onclick: action }, ...contenu);
  const emoji = t => t && el("span", { className: "emoji", ariaHidden: "true" }, t);

  function afficher() {
    const qs = etat ? suite() : [], total = etat ? qs.length + 1 : MAX_QUESTIONS, fin = n > qs.length;
    const titre = el("h2", { tabIndex: -1 }, n === 0 ? "Dans quel état est ce lieu ?" : fin ? "C'est presque fini !" : qs[n - 1].question);
    const haut = [
      el("div", { className: "etapes" }, n > 0 && el("button", { type: "button", className: "retour", onclick: () => aller(n - 1) }, "‹ Retour"),
        el("span", {}, fin ? "Dernière étape" : etat ? `${n + 1} sur ${total}` : "")),
      el("div", { className: "barre", ariaHidden: "true" }, el("i", { style: `width:${fin ? 100 : n / (etat ? total : MAX_QUESTIONS) * 100}%` })),
      titre, el("p", { className: "doux" }, nomDe(l))];
    montrer(...haut, ...(n === 0 ? pageEtat() : fin ? pageEnvoi() : pageQuestion(qs[n - 1])));
    titre.focus({ preventScroll: true });
  }
  const pageEtat = () => CHOIX_ETAT.map(([v, t]) => carteChoix([el("i", { className: "pin " + v, ariaHidden: "true" }), t], etat === v, () => {
    etat = v;
    const gardees = suite().map(q => q.id); // les réponses d'un autre état ne sont pas envoyées
    for (const o of [reponses, prive]) for (const id of Object.keys(o)) if (!gardees.includes(id)) delete o[id];
    aller(1);
  }));
  function pageQuestion(q) {
    const passer = el("button", { type: "button", className: "passer", onclick: () => { delete reponses[q.id]; delete prive[q.id]; aller(n + 1); } }, "Je ne sais pas, passer");
    if (q.type === "texte") {
      const t = el("textarea", { maxLength: 300, value: prive[q.id] || "", ariaLabel: q.question });
      return [t, el("p", { className: "doux" }, "Lu par l'association, non publié."),
        el("button", { type: "button", className: "b p large", onclick: () => { const v = t.value.trim(); if (v) prive[q.id] = v; else delete prive[q.id]; aller(n + 1); } }, "Suivant"), passer];
    }
    const options = q.options.map(lireOption);
    if (q.type !== "cases") return [...options.map(o => carteChoix([emoji(o.emoji), o.texte], reponses[q.id] === o.texte, () => { reponses[q.id] = o.texte; aller(n + 1); })), passer];
    const choisies = new Set(reponses[q.id] || []), seule = t => /^(Rien|Aucun)/.test(t);
    const suivant = el("button", { type: "button", className: "b p large", onclick: () => { reponses[q.id] = [...choisies]; aller(n + 1); } }, "Suivant");
    const cartes = options.map(o => carteChoix([emoji(o.emoji), o.texte], false, () => {
      if (choisies.has(o.texte)) choisies.delete(o.texte);
      else { for (const t of [...choisies]) if (seule(t) || seule(o.texte)) choisies.delete(t); choisies.add(o.texte); }
      maj();
    }));
    const maj = () => {
      cartes.forEach((c, i) => { const a = choisies.has(options[i].texte); c.classList.toggle("active", a); c.setAttribute("aria-pressed", a); });
      suivant.disabled = !choisies.size;
    };
    maj();
    return [el("p", { className: "doux" }, "Plusieurs réponses possibles."), ...cartes, suivant, passer];
  }
  function pageEnvoi() {
    const f = el("form", {}, champPhotos(),
      el("label", { className: "lab", htmlFor: "com" }, "Commentaire (facultatif)"),
      el("textarea", { id: "com", name: "commentaire", maxLength: 500 }),
      el("p", { className: "doux" }, "Lu par l'association, non publié. N'indiquez aucun nom ni donnée personnelle."),
      el("button", { type: "submit", className: "b p large" }, "Envoyer"));
    f.onsubmit = async ev => {
      ev.preventDefault();
      const r = await soumettre(f, "signalements",
        { lieu_id: l.id, etat, reponses, prive, commentaire: f.commentaire.value.trim() || null }, l.id, "Merci, votre signalement est en ligne.");
      if (r) {
        etats[l.id] = { lieu_id: l.id, etat, reponses, cree_le: new Date().toISOString() };
        ecrireLocal(DEMO ? "demo_etats" : "cache", DEMO ? etats : { lieux, etats });
        dessiner();
      }
    };
    return [f];
  }
  afficher();
}
function formulaireLieu(p) {
  const f = el("form", {},
    el("h2", {}, "Ajouter un lieu"),
    choix("Type", "type", Object.entries(TYPES), true),
    el("label", { className: "lab", htmlFor: "nom" }, "Nom ou repère"),
    el("input", { type: "text", id: "nom", name: "nom", required: true, maxLength: 120, placeholder: "Ex. : lycée, supermarché ou parc, avec son nom" }),
    choix("Accessible en fauteuil roulant ?", "acces_pmr", OUI_NON),
    champPhotos(),
    el("label", { className: "lab", htmlFor: "pre" }, "Précisions (facultatif)"),
    el("textarea", { id: "pre", name: "precisions", maxLength: 300 }),
    el("p", { className: "doux" }, "Le lieu apparaîtra sur la carte après vérification par l'association. N'indiquez aucune donnée personnelle."),
    el("button", { type: "submit", className: "b p", style: "width:100%" }, "Envoyer"));
  const id = uuid();
  f.onsubmit = ev => {
    ev.preventDefault();
    const d = new FormData(f);
    soumettre(f, "lieux", {
      id, type: d.get("type"), nom: d.get("nom").trim(), latitude: +p.lat.toFixed(6), longitude: +p.lng.toFixed(6),
      acces_pmr: bool(d.get("acces_pmr")), precisions: d.get("precisions").trim() || null
    }, id, "Merci, le lieu sera publié après vérification.");
  };
  montrer(f);
}

/* ---------- boutons ---------- */
function majFiltres() {
  document.querySelectorAll("[data-f]").forEach(x => x.setAttribute("aria-pressed", x.dataset.f === filtre && !(filtre === "tous" && pmr)));
  $("[data-pmr]").setAttribute("aria-pressed", pmr);
}
$("#filtres").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  if ("pmr" in b.dataset) pmr = !pmr;
  else if (b.dataset.f === "tous") { filtre = "tous"; pmr = false; }
  else filtre = b.dataset.f === filtre ? "tous" : b.dataset.f;
  majFiltres();
  dessiner();
};
// Trois affichages : "carte", "liste" (par commune) et "bord" (tableau de bord)
function changerVue(v) {
  choixVue(false);
  $("#liste").hidden = v !== "liste"; $("#bord").hidden = v !== "bord";
  $("#position").hidden = $("#logo").hidden = v !== "carte";
  $("#filtres").hidden = v === "bord"; $("#note").hidden = v === "bord" || !pmr;
  for (const x of ["#proche", "#aide"]) $(x).hidden = v !== "carte";
  if (v !== "carte") $("#legende").hidden = true;
  document.querySelectorAll("[data-vue]").forEach(b => b.setAttribute("aria-pressed", b.dataset.vue === v));
  if (v === "liste") dessinerListe(); else if (v === "bord") { dessinerBord(); $("#bord").scrollTop = 0; } else carte.invalidateSize();
}
const basculer = liste => changerVue(liste ? "liste" : "carte");
function choixVue(ouvert) { $("#vues").hidden = !ouvert; $("#vue").setAttribute("aria-expanded", ouvert); }
$("#vue").onclick = () => choixVue($("#vues").hidden);
$("#vues").onclick = e => { const b = e.target.closest("[data-vue]"); if (b) { placer(false); changerVue(b.dataset.vue); } };
document.addEventListener("pointerdown", e => { if (!e.target.closest("#vue, #vues")) choixVue(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") choixVue(false); });
function localiser() {
  return new Promise((bon, mauvais) => {
    if (!navigator.geolocation) return mauvais(new Error("La géolocalisation n'est pas disponible sur cet appareil."));
    const b = $("#position"), p = $("#proche"); b.classList.add("cherche"); p.classList.add("cherche");
    const fin = () => { b.classList.remove("cherche"); p.classList.remove("cherche"); };
    navigator.geolocation.getCurrentPosition(x => {
      fin();
      const pos = L.latLng(x.coords.latitude, x.coords.longitude);
      if (pos.lat < ZONE.s || pos.lat > ZONE.n || pos.lng < ZONE.o || pos.lng > ZONE.e) return mauvais(new Error("Vous semblez être en dehors de La Réunion."));
      moi = pos; b.classList.add("situe");
      marqueurMoi?.remove();
      marqueurMoi = L.marker(moi, { interactive: false, icon: L.divIcon({ className: "", iconSize: [18, 18], html: '<div class="moi"></div>' }) }).addTo(carte);
      if (!$("#liste").hidden) dessinerListe();
      bon(moi);
    }, () => { fin(); mauvais(new Error("Autorisez la localisation dans les réglages du navigateur, puis réessayez.")); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}
$("#position").onclick = () => localiser().then(p => carte.setView(p, 16), e => toast(e.message));
function placer(oui) { $("#viseur").hidden = $("#placer").hidden = !oui; $("main").classList.toggle("placement", oui); if (oui) $("#legende").hidden = true; }
$("#ajouter").onclick = () => {
  basculer(false); placer(true);
  if (carte.getZoom() >= 16) return; // la personne a déjà choisi l'endroit
  if (moi) return carte.setView(moi, 18);
  localiser().then(p => { if (!$("#placer").hidden && carte.getZoom() < 16) carte.setView(p, 18); }, () => {});
};
$("#annuler").onclick = () => placer(false);
$("#valider").onclick = () => {
  if (carte.getZoom() < 16) { carte.setZoom(17); return toast("Ajustez la croix, puis touchez de nouveau « C'est ici »."); }
  const p = carte.getCenter();
  if (p.lat < ZONE.s || p.lat > ZONE.n || p.lng < ZONE.o || p.lng > ZONE.e) return toast("Cet emplacement est en dehors de La Réunion.");
  placer(false); formulaireLieu(p);
};

/* ---------- recherche d'adresse (IGN, Géoplateforme) ---------- */
let attenteRecherche, requete, marqueurRecherche = null;
const simple = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function ouvrirRecherche(oui) {
  $("#recherche").hidden = !oui;
  if (oui) { placer(false); $("#q").focus(); } else {
    clearTimeout(attenteRecherche); requete?.abort();
    $("#resultats").hidden = true; $("#resultats").replaceChildren(); $("#q").value = ""; $("#q").blur();
  }
}
async function rechercher() {
  const q = $("#q").value.trim();
  requete?.abort(); clearTimeout(attenteRecherche);
  if (q.length < 3) { $("#resultats").hidden = true; return; }
  const mots = simple(q).split(/\s+/);
  const nosLieux = lieux.filter(l => l.nom && mots.every(m => simple(`${l.nom} ${l.precisions || ""}`).includes(m))).slice(0, 4)
    .map(l => resultat(l.nom, `Dans Dolo, ${communeDe(l)}`, () => { carte.setView([l.latitude, l.longitude], 18); ouvrir(l); }));
  const montrerResultats = (...n) => { $("#resultats").replaceChildren(...nosLieux, ...n); $("#resultats").hidden = false; };
  montrerResultats(el("li", {}, el("p", {}, "Recherche…")));
  const c = requete = new AbortController();
  try {
    const r = await fetch("https://data.geopf.fr/geocodage/search?" + new URLSearchParams({ q, index: "address,poi", limit: 30, lat: -21.13, lon: 55.53, autocomplete: 1 }), { signal: c.signal });
    if (!r.ok) throw new Error(r.status);
    const vus = new Set(), trouves = [];
    for (const f of (await r.json()).features || []) {
      const [lon, lat] = f.geometry.coordinates, p = f.properties;
      const titre = p._type === "poi" ? p.toponym : p.name, ville = [].concat(p.city || [])[0] || "";
      const cle = titre + ville;
      if (!titre || lat < ZONE.s || lat > ZONE.n || lon < ZONE.o || lon > ZONE.e || vus.has(cle) || trouves.length === 8) continue;
      vus.add(cle);
      trouves.push(resultat(titre, ville === titre ? "Commune" : ville || [].concat(p.category || [])[0] || "", () => {
        marqueurRecherche?.remove();
        marqueurRecherche = L.marker([lat, lon], { interactive: false, icon: L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 36], html: '<div id="cherche"></div>' }) }).addTo(carte);
        carte.setView([lat, lon], p.type === "municipality" || ville === titre ? 14 : 16);
      }));
    }
    montrerResultats(...(trouves.length || nosLieux.length ? trouves : [el("li", {}, el("p", {}, "Aucun résultat à La Réunion. Essayez avec le nom de la commune."))]));
  } catch (e) {
    if (e.name !== "AbortError") montrerResultats(el("li", {}, el("p", {}, "La recherche d'adresse ne répond pas. Vérifiez votre connexion.")));
  }
}
function resultat(titre, detail, action) {
  return el("li", {}, el("button", { type: "button", onclick: () => { ouvrirRecherche(false); basculer(false); action(); } }, titre, detail && el("small", {}, detail)));
}
$("#loupe").onclick = () => ouvrirRecherche(true);
$("#fermerRecherche").onclick = () => ouvrirRecherche(false);
$("#q").oninput = () => { clearTimeout(attenteRecherche); attenteRecherche = setTimeout(rechercher, 350); };
$("#q").onkeydown = e => { if (e.key === "Escape") ouvrirRecherche(false); };
$("#recherche").onsubmit = e => { e.preventDefault(); rechercher(); };

/* ---------- menu et pages ---------- */
const lienExterne = (href, texte, className = "") => el("a", { href, className, target: "_blank", rel: "noopener" }, texte);
function avecLiens(t) {
  t = t.replaceAll("{association}", C.association || "").replaceAll("{contact}", C.contact || "");
  return t.split(/(https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/).map((m, i) =>
    i % 2 ? (m.includes("@") ? el("a", { href: "mailto:" + m }, m) : lienExterne(m, m.replace(/^https?:\/\//, "")))
      : m.split(/\*\*(.+?)\*\*/).map((x, j) => j % 2 ? el("strong", {}, x) : x)).flat();
}
const SPECIAUX = {
  "{soutenir}": () => C.soutien && lienExterne(C.soutien, "Nous soutenir", "b p lien"),
  "{blog}": () => C.blog && el("p", {}, lienExterne(C.blog, "Découvrir le blog de " + C.association)),
  "{installer}": () => invite
    ? el("button", { className: "b p", style: "width:100%", onclick: () => { invite.prompt(); invite = null; fermer(); } }, "Installer sur ce téléphone")
    : matchMedia("(display-mode: standalone)").matches && el("p", {}, "L'application est déjà installée sur cet appareil."),
  "{legende}": () => el("div", { className: "legende" }, ...[["ok", "Fonctionne"], ["probleme", "Problème signalé"], ["hors_service", "Fermé ou hors service"], ["", "État inconnu : aucun signalement"]]
    .map(([c, t]) => el("div", {}, el("span", { className: "pin " + c, ariaHidden: "true" }, "WC"), t)))
};
function miseEnPage(texte) {
  const n = []; let ul = null, p = null;
  for (const brut of String(texte || "").split("\n")) {
    const l = brut.trim();
    if (l.startsWith("- ")) { if (!ul) n.push(ul = el("ul")); ul.append(el("li", {}, ...avecLiens(l.slice(2)))); p = null; continue; }
    ul = null;
    if (!l) p = null;
    else if (SPECIAUX[l]) { const x = SPECIAUX[l](); if (x) n.push(x); p = null; }
    else if (l.startsWith("## ")) { n.push(el("h3", {}, l.slice(3))); p = null; }
    else if (p) p.append(" ", ...avecLiens(l));
    else n.push(p = el("p", {}, ...avecLiens(l)));
  }
  return n;
}
/* ---------- tableau de bord ----------
   Chaque page de PAGES_BORD est un onglet. Pour ajouter un tableau : une entrée de plus, avec ses colonnes.
   Chaque colonne compte les lieux qui passent son test ; « Total » est ajoutée toute seule.
   parHabitants : 1000 affiche un taux au lieu d'un nombre. */
const PAR_TYPE = [["Douches", l => l.type === "douche"], ["Toilettes", l => l.type === "toilettes"], ["Points d'eau", l => l.type === "point_eau"]];
const PAGES_BORD = [
  { onglet: "Résumé", contenu: resumeBord },
  { onglet: "Communes", contenu: () => tableau({
    titre: "Nombre d'équipements", colonnes: PAR_TYPE,
    note: "Lieux recensés dans Dolo. Une commune peut avoir d'autres équipements, pas encore signalés." }) },
  { onglet: "Densité", contenu: () => tableau({
    titre: "Équipements pour 1 000 habitant·es", colonnes: PAR_TYPE, parHabitants: 1000,
    note: "Permet de comparer les communes entre elles, quelle que soit leur taille. Les communes touristiques ou de randonnée ressortent plus haut : elles équipent aussi leurs visiteur·euses." }) },
  { onglet: "Carte", contenu: carteChaleur }
];
let pageBord = 0;
const HABITANTS = window.POPULATION?.communes || {};
const somme = v => v.reduce((a, b) => a + b, 0);
const nombre = n => Math.round(n).toLocaleString("fr-FR");
const taux = n => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const alpha = (a, b) => sansArticle(a.nom).localeCompare(sansArticle(b.nom), "fr");
// Une ligne par commune : { nom, hab, n: [nombre par colonne..., total] }
function compter(colonnes) {
  const lignes = new Map((window.COMMUNES || []).map(([n]) => [n, colonnes.map(() => 0)]));
  for (const l of lieux) {
    const c = communeDe(l);
    if (!lignes.has(c)) lignes.set(c, colonnes.map(() => 0));
    colonnes.forEach(([, test], i) => { if (test(l)) lignes.get(c)[i]++; });
  }
  return [...lignes].map(([nom, v]) => ({ nom, hab: HABITANTS[nom] || 0, n: [...v, somme(v)] }));
}
function tableau(t) {
  const par = t.parHabitants, donnees = compter(t.colonnes);
  for (const d of donnees) d.v = par ? d.n.map(n => d.hab ? n / d.hab * par : null) : d.n;
  const titres = [...t.colonnes.map(c => c[0]), "Total"], dernier = titres.length - 1;
  const max = Math.max(...donnees.map(d => d.v[dernier] || 0)) || 1;
  const texte = n => n === null ? "–" : par && n ? taux(n) : String(n);
  const corps = el("tbody"), entetes = [];
  let tri = dernier; // -1 : ordre alphabétique
  const remplir = () => {
    entetes.forEach((h, i) => h.setAttribute("aria-sort", i - 1 === tri ? (tri < 0 ? "ascending" : "descending") : "none"));
    corps.replaceChildren(...donnees.sort((a, b) => tri < 0 ? alpha(a, b) : (b.v[tri] ?? -1) - (a.v[tri] ?? -1) || alpha(a, b)).map(d => el("tr", {},
      el("th", { scope: "row" },
        d.n[dernier] ? el("button", { title: "Voir la liste", onclick: () => voirCommune(d.nom) }, d.nom) : d.nom,
        par && d.hab && el("small", {}, nombre(d.hab) + " hab."),
        el("i", { ariaHidden: "true", style: `width:${(d.v[dernier] || 0) / max * 100}%` })),
      ...d.v.map(n => el("td", { className: n ? "" : "zero" }, texte(n))))));
  };
  ["Commune", ...titres].forEach((h, i) => entetes.push(el("th", { scope: "col" }, el("button", { onclick: () => { tri = i - 1; remplir(); } }, h))));
  remplir();
  const hab = somme(donnees.map(d => d.hab));
  const totaux = titres.map((_, i) => somme(donnees.map(d => d.n[i]))).map(n => par ? (hab ? n / hab * par : null) : n);
  return [el("h2", {}, t.titre), el("p", { className: "doux" }, t.note),
    el("table", { className: "tableau" }, el("thead", {}, el("tr", {}, ...entetes)), corps,
      el("tfoot", {}, el("tr", {}, el("th", { scope: "row" }, "La Réunion"), ...totaux.map(n => el("td", {}, texte(n)))))),
    el("p", { className: "doux" }, "Touchez un titre de colonne pour trier, ou une commune pour voir ses lieux."),
    par && el("p", { className: "doux" }, `Population : Insee, 1er janvier ${window.POPULATION?.annee}.`)];
}
function resumeBord() {
  const d = compter(PAR_TYPE), hab = somme(d.map(x => x.hab)), dernier = PAR_TYPE.length;
  const total = i => somme(d.map(x => x.n[i]));
  const unPour = n => n && hab ? `1 pour ${nombre(Math.round(hab / n / 100) * 100)} habitant·es` : "";
  const classe = d.filter(x => x.hab).map(x => ({ ...x, t: x.n[dernier] / x.hab * 1000 })).sort((a, b) => a.t - b.t || alpha(a, b));
  const moyenne = hab ? total(dernier) / hab * 1000 : 0;
  const rang = x => el("li", {}, x.n[dernier] ? el("button", { onclick: () => voirCommune(x.nom) }, x.nom) : el("span", {}, x.nom),
    el("b", {}, x.t ? taux(x.t) : "0"));
  return [
    el("p", { className: "chiffre" }, el("strong", {}, nombre(total(dernier))), " équipements recensés à La Réunion"),
    el("div", { className: "tuiles" }, ...PAR_TYPE.map(([nom], i) => el("div", {}, el("strong", {}, nombre(total(i))), el("span", {}, nom), el("small", {}, unPour(total(i)))))),
    classe.length > 0 && el("h2", {}, "L'équipement des communes"),
    classe.length > 0 && el("p", { className: "doux" }, `Communes avec le moins d'équipements recensés pour 1 000 habitant·es. Moyenne de l'île : ${taux(moyenne)}.`),
    el("ol", { className: "rangs" }, ...classe.slice(0, 6).map(rang)),
    el("p", { className: "doux" }, "Un chiffre bas peut aussi vouloir dire que les lieux n'ont pas encore été recensés."),
    el("button", { className: "b", style: "width:100%", onclick: () => allerBord(2) }, "Comparer toutes les communes")
  ];
}
/* Carte de chaleur : communes plus ou moins foncées selon le nombre d'équipements */
const TEINTES = ["#d6ece8", "#a5d4cc", "#6cb2a6", "#3b8175", "#1e4e46"];
const svg = (tag, props, ...enfants) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) n.setAttribute(k, v);
  n.append(...enfants); return n;
};
const X = x => (x - 55.21) * Math.cos(21.13 * Math.PI / 180) * 1000, Y = y => (-20.865 - y) * 1000; // degrés -> repère du dessin
let formes = null; // tracés et position du chiffre, calculés une seule fois
function formesCommunes() {
  if (formes) return formes;
  return formes = (window.COMMUNES || []).map(([nom, zones]) => {
    const z = zones.map(a => a.map(([x, y]) => [X(x), Y(y)]));
    const g = z.reduce((a, b) => b.length > a.length ? b : a); // plus grande zone
    const xs = g.map(p => p[0]), ys = g.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    let centre = [(x0 + x1) / 2, (y0 + y1) / 2], mieux = -1;
    for (let a = 1; a < 24; a++) for (let b = 1; b < 24; b++) { // point le plus loin des bords
      const px = x0 + (x1 - x0) * a / 24, py = y0 + (y1 - y0) * b / 24;
      let dedans = false, d = Infinity;
      for (let i = 0, j = g.length - 1; i < g.length; j = i++) {
        const [xi, yi] = g[i], [xj, yj] = g[j];
        if (yi > py !== yj > py && px < (xj - xi) * (py - yi) / (yj - yi) + xi) dedans = !dedans;
        d = Math.min(d, (xi - px) ** 2 + (yi - py) ** 2);
      }
      if (dedans && d > mieux) { mieux = d; centre = [px, py]; }
    }
    return { nom, centre, boite: [Math.min(...z.flat().map(p => p[0])), Math.min(...z.flat().map(p => p[1])), Math.max(...z.flat().map(p => p[0])), Math.max(...z.flat().map(p => p[1]))], trace: z.map(a => "M" + a.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L") + "Z").join("") };
  });
}
let typeChaleur = PAR_TYPE.length;            // le dernier choix : tous les équipements
const mesure = { ile: "nombre", commune: "densite" }; // chaque échelle garde son réglage
let communeZoom = null;                        // commune affichée en détail, null : toute l'île
let quartierZoom = null;                       // code du quartier choisi
const PETIT = 500;                             // sous ce nombre d'habitant·es, la densité n'a pas de sens
const VUE_ILE = [-8, -8, 612, 556];

function dansZone(x, y, z) {
  let d = false;
  for (let i = 0, j = z.length - 1; i < z.length; j = i++) {
    const [xi, yi] = z[i], [xj, yj] = z[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}
// Range les lieux d'une commune par quartier. Hors de tout contour (bord de mer) : quartier le plus proche.
function parQuartier(commune, quartiers) {
  const res = new Map(quartiers.map(q => [q.code, []]));
  for (const l of lieux) {
    if (communeDe(l) !== commune) continue;
    let q = quartiers.find(q => q.zones.some(z => dansZone(l.longitude, l.latitude, z)));
    if (!q) {
      let m = Infinity;
      for (const x of quartiers) for (const z of x.zones) for (const p of z) {
        const d = (p[0] - l.longitude) ** 2 + (p[1] - l.latitude) ** 2; if (d < m) { m = d; q = x; }
      }
    }
    res.get(q.code).push(l);
  }
  return res;
}
// Échelle de couleurs : { fond(valeur), legende: [[couleur, texte]...] }
function echelle(valeurs, enDensite) {
  const max = Math.max(...valeurs.filter(v => v !== null), 0);
  if (enDensite) { // paliers fixes, pour comparer les communes entre elles
    const p = max && max <= 0.5 ? [0.05, 0.1, 0.2, 0.3] : [0.5, 1, 2, 5], f = n => n.toLocaleString("fr-FR");
    return {
      fond: v => v === null ? "#dcdcdc" : !v ? "#fff" : TEINTES[p.findIndex(x => v <= x) < 0 ? 4 : p.findIndex(x => v <= x)],
      legende: [["#fff", "0"], [TEINTES[0], "jusqu'à " + f(p[0])], ...p.slice(1).map((x, i) => [TEINTES[i + 1], `${f(p[i])} à ${f(x)}`]), [TEINTES[4], "plus de " + f(p[3])]]
    };
  }
  const m = Math.max(1, max);
  const p = [...new Set(TEINTES.map((_, i) => Math.max(i + 1, Math.round(m * ((i + 1) / TEINTES.length) ** 2))).map(v => Math.min(v, m)))];
  const t = i => TEINTES[TEINTES.length - p.length + i];
  return { fond: v => v ? t(p.findIndex(x => v <= x)) : "#fff",
    legende: [["#fff", "0"], ...p.map((x, i) => { const de = i ? p[i - 1] + 1 : 1; return [t(i), de === x ? String(x) : `${de} à ${x}`]; })] };
}
function carteChaleur() {
  const TOUS = PAR_TYPE.length, noms = [...PAR_TYPE.map(c => c[0]), "Tous"];
  const duType = l => typeChaleur === TOUS || PAR_TYPE[typeChaleur][1](l);
  const quoi = n => typeChaleur === TOUS ? (n > 1 ? "équipements" : "équipement") : typeChaleur === 0 ? (n > 1 ? "douches" : "douche") : typeChaleur === 1 ? "toilettes" : n > 1 ? "points d'eau" : "point d'eau";
  const compte = n => n ? `${n} ${quoi(n)}` : `${typeChaleur < 2 ? "Aucune" : "Aucun"} ${quoi(0)}`;
  const densite = (n, hab) => hab !== null && hab >= PETIT ? n / hab * 1000 : null;
  const phrase = (n, hab) => hab === null ? "Population inconnue." : hab < PETIT ? `${nombre(hab)} habitant·es : densité non calculée sous ${PETIT}.`
    : !n ? `${nombre(hab)} habitant·es.` : `${nombre(hab)} habitant·es, soit ${taux(n / hab * 1000)} pour 1 000.`;

  const titre = el("h2", {}), retour = el("button", { className: "b retourile", onclick: () => { communeZoom = quartierZoom = null; dessinerCarte(true); } }, "‹ Toute l'île");
  const dessin = svg("svg", { class: "chaleur", role: "group" }), legende = el("div", { className: "echelle" });
  const detail = el("div", { className: "detail", role: "status" }), note = el("p", { className: "doux" }), boutonsType = [], boutonsMesure = [];
  let vue = [...VUE_ILE], jeton = 0, mouvement = 0, aCadrer = !!quartierZoom;

  /* Zoom libre dans une commune : deux doigts, glisser, molette ou boutons + et − */
  const bouton = (texte, nom, action) => el("button", { type: "button", ariaLabel: nom, title: nom, onclick: action }, texte);
  const plus = bouton("+", "Zoomer", () => zoomer(1.7, true)), moins = bouton("−", "Dézoomer", () => zoomer(1 / 1.7, true));
  const entiere = el("button", { type: "button", className: "entiere", onclick: () => { quartierZoom = null; cadrer(base(), true); dessinerCarte(false); } }, "‹ Toute la commune");
  const outils = el("div", { className: "zoomcarte" }, moins, plus), zone = el("div", { className: "zonecarte" }, dessin, entiere, outils);
  const base = () => communeZoom ? cadre(formesCommunes().find(x => x.nom === communeZoom).boite) : [...VUE_ILE];

  function poser(v) {
    vue = v;
    dessin.setAttribute("viewBox", v.join(" "));
    dessin.querySelectorAll("circle").forEach(c => c.setAttribute("r", v[2] / 130)); // même taille à l'écran
    const b = base(), zoome = !!communeZoom && v[2] < b[2] * 0.98;
    dessin.classList.toggle("zoome", zoome); // au repos, le doigt fait défiler la page
    entiere.hidden = !zoome; outils.hidden = !communeZoom;
    moins.disabled = !zoome; plus.disabled = v[2] <= b[2] / 39;
  }
  // Garde la vue dans la commune, entre l'échelle de la commune et 40 fois plus près
  function borner([x, y, l, h]) {
    const b = base(), cx = x + l / 2, cy = y + h / 2;
    l = Math.min(b[2], Math.max(b[2] / 40, l)); h = l * b[3] / b[2];
    const dans = (c, d, t, m) => Math.min(d + t - m / 2, Math.max(d + m / 2, c));
    return [dans(cx, b[0], b[2], l) - l / 2, dans(cy, b[1], b[3], h) - h / 2, l, h];
  }
  function zoomer(f, anime, p = { x: vue[0] + vue[2] / 2, y: vue[1] + vue[3] / 2 }) {
    f = Math.min(f, vue[2] / (base()[2] / 40));
    cadrer(borner([p.x - (p.x - vue[0]) / f, p.y - (p.y - vue[1]) / f, vue[2] / f, vue[3] / f]), anime);
  }
  function cadrer(cible, anime) {
    const depart = [...vue], t0 = performance.now(), m = ++mouvement;
    if (!anime || matchMedia("(prefers-reduced-motion: reduce)").matches) return poser(cible);
    setTimeout(() => { if (m === mouvement) poser(cible); }, 450); // si l'animation est freinée
    requestAnimationFrame(function pas(t) {
      if (m !== mouvement) return;
      const a = Math.min(1, Math.max(0, (t - t0) / 380)), e = 1 - (1 - a) ** 3;
      poser(depart.map((v, i) => v + (cible[i] - v) * e));
      if (a < 1) requestAnimationFrame(pas);
    });
  }
  const doigts = new Map();
  let glisse = false;
  const surCarte = (x, y) => new DOMPoint(x, y).matrixTransform(dessin.getScreenCTM().inverse());
  const milieu = () => { const p = [...doigts.values()]; return { x: somme(p.map(q => q.x)) / p.length, y: somme(p.map(q => q.y)) / p.length, e: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }; };
  dessin.addEventListener("pointerdown", e => {
    if (!communeZoom) return;
    if (!doigts.size) glisse = false;
    if (doigts.size < 2) doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  });
  dessin.addEventListener("pointermove", e => {
    const d = doigts.get(e.pointerId);
    if (!d) return;
    if (!glisse && doigts.size < 2 && (!dessin.classList.contains("zoome") || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8)) return;
    if (!glisse) { glisse = true; try { dessin.setPointerCapture(e.pointerId); } catch {} }
    const avant = milieu(); d.x = e.clientX; d.y = e.clientY; const apres = milieu();
    const p = surCarte(avant.x, avant.y), q = surCarte(apres.x, apres.y), f = avant.e && apres.e ? apres.e / avant.e : 1;
    const l = vue[2] / f, h = vue[3] / f; // le point sous les doigts reste sous les doigts
    mouvement++;
    poser(borner([p.x - (q.x - vue[0]) / f, p.y - (q.y - vue[1]) / f, l, h]));
  });
  const lever = e => doigts.delete(e.pointerId);
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) dessin.addEventListener(t, lever);
  dessin.addEventListener("click", e => { if (glisse) { e.stopPropagation(); glisse = false; } }, true); // fin de glissement, pas un choix
  dessin.addEventListener("wheel", e => {
    if (!communeZoom || !(e.ctrlKey || dessin.classList.contains("zoome"))) return;
    e.preventDefault(); zoomer(Math.exp(-e.deltaY / 400), false, surCarte(e.clientX, e.clientY));
  }, { passive: false });
  const cadre = ([x0, y0, x1, y1]) => { // même proportion que la carte de l'île, avec une marge
    let l = (x1 - x0) * 1.08, h = (y1 - y0) * 1.08; const r = VUE_ILE[2] / VUE_ILE[3];
    if (l / h > r) h = l / r; else l = h * r;
    return [(x0 + x1) / 2 - l / 2, (y0 + y1) / 2 - h / 2, l, h];
  };
  const forme = (trace, fond, libelle, action) => {
    const p = svg("path", { d: trace, fill: fond, ...(action && { tabindex: 0, role: "button", "aria-label": libelle }) });
    if (action) { p.onclick = () => action(p); p.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); action(p); } }; }
    return p;
  };
  const choisir = p => { dessin.querySelector(".choisie")?.classList.remove("choisie"); p.classList.add("choisie"); p.parentNode.append(p); };
  const montrerDetail = (nom, texte, bouton) => detail.replaceChildren(el("p", {}, el("strong", {}, nom), el("span", {}, texte)), ...(bouton ? [bouton] : []));
  const montrerLegende = l => legende.replaceChildren(...l.map(([c, t]) => el("span", {}, el("i", { ariaHidden: "true", style: "background:" + c }), t)));

  function dessinerIle() {
    const d = mesure.ile === "densite";
    const donnees = compter(PAR_TYPE).map(x => ({ ...x, v: d ? densite(x.n[typeChaleur], x.hab) : x.n[typeChaleur] }));
    const par = new Map(donnees.map(x => [x.nom, x])), e = echelle(donnees.map(x => x.v), d);
    const contours = svg("g", {}), chiffres = svg("g", { class: "chiffres" });
    for (const f of formesCommunes()) {
      const x = par.get(f.nom) || { v: 0 }, fond = e.fond(x.v), texte = x.v === null ? "–" : d && x.v ? taux(x.v) : String(x.v);
      contours.append(forme(f.trace, fond, `${f.nom} : ${texte}. Voir les quartiers`, () => { communeZoom = f.nom; quartierZoom = null; dessinerCarte(true); }));
      chiffres.append(svg("text", { x: f.centre[0], y: f.centre[1], "font-size": d ? 20 : 24, fill: TEINTES.indexOf(fond) > 2 ? "#fff" : "#23302e" }, texte));
    }
    dessin.replaceChildren(contours, chiffres);
    montrerLegende(e.legende);
    detail.replaceChildren(el("p", { className: "doux" }, "Touchez une commune pour voir ses quartiers."));
    note.textContent = d ? `Équipements recensés pour 1 000 habitant·es. Population : Insee, ${window.POPULATION?.annee}.`
      : "Plus la commune est foncée, plus elle a de lieux recensés dans Dolo. Les couleurs s'adaptent au type choisi.";
  }
  function points(liste, large) {
    return svg("g", { class: "points" }, ...liste.map(l => svg("circle", { cx: X(l.longitude), cy: Y(l.latitude), r: large / 130 })));
  }
  function dessinerCommune(quartiers, erreur) {
    const d = mesure.commune === "densite", f = formesCommunes().find(x => x.nom === communeZoom), large = vue[2];
    const ici = lieux.filter(l => communeDe(l) === communeZoom && duType(l)), hab = HABITANTS[communeZoom] || null;
    const voisines = svg("g", { class: "voisines" }, ...formesCommunes().filter(x => x !== f)
      .map(x => forme(x.trace, "#eef2f1", "Voir " + x.nom, () => { communeZoom = x.nom; quartierZoom = null; dessinerCarte(true); })));
    const resume = () => montrerDetail(communeZoom, ` : ${compte(ici.length).toLowerCase()}. ${phrase(ici.length, hab)}`,
      ici.length ? el("button", { className: "b", onclick: () => voirCommune(communeZoom, ["douche", "toilettes", "point_eau"][typeChaleur] || "tous") }, "Voir la liste") : null);
    if (!quartiers) {
      dessin.replaceChildren(voisines, svg("g", {}, forme(f.trace, "#dff0ec")), points(ici, large));
      legende.replaceChildren();
      if (erreur) montrerDetail(communeZoom, " : les quartiers n'ont pas pu être chargés. Vérifiez votre connexion.", el("button", { className: "b", onclick: () => dessinerCarte(false) }, "Réessayer"));
      else detail.replaceChildren(el("p", { className: "doux" }, "Chargement des quartiers…"));
      note.textContent = "";
      return;
    }
    const seul = quartiers.length === 1, rang = parQuartier(communeZoom, quartiers);
    const donnees = quartiers.map(q => {
      const l = rang.get(q.code).filter(duType), h = q.hab ?? (seul ? hab : null);
      return { q, l, h, v: d ? densite(l.length, h) : l.length };
    });
    let choisi = null;
    const e = echelle(donnees.map(x => x.v), d), contours = svg("g", {});
    for (const x of donnees) {
      const trace = x.q.zones.map(z => "M" + z.map(([a, b]) => X(a).toFixed(2) + " " + Y(b).toFixed(2)).join("L") + "Z").join("");
      const pts = x.q.zones.flat(), xs = pts.map(p => X(p[0])), ys = pts.map(p => Y(p[1]));
      const cible = () => { // avec de la marge, pour garder les quartiers voisins en vue
        const [bx, by, bl, bh] = cadre([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
        return borner([bx - bl * 0.2, by - bh * 0.2, bl * 1.4, bh * 1.4]);
      };
      const p = forme(trace, e.fond(x.v), `${x.q.nom} : ${compte(x.l.length)}`, p => { presenter(p); quartierZoom = x.q.code; cadrer(cible(), true); });
      contours.append(p);
      if (x.q.code === quartierZoom) choisi = () => { presenter(p); if (aCadrer) cadrer(cible(), false); };
      function presenter(p) {
        choisir(p);
        montrerDetail(x.q.nom, ` : ${compte(x.l.length).toLowerCase()}. ${phrase(x.l.length, x.h)}`,
          x.l.length ? el("button", { className: "b", onclick: () => montrer(el("h2", {}, x.q.nom), el("p", { className: "doux" }, `${communeZoom}. ${compte(x.l.length)}.`),
            el("div", { className: "lignes" }, ...x.l.map(l => ligne({ l, d: moi ? distance(l) : 0 })))) }, "Voir les lieux") : null);
      }
    }
    dessin.replaceChildren(voisines, contours, points(ici, large));
    montrerLegende([...e.legende, ...(donnees.some(x => x.v === null) ? [["#dcdcdc", donnees.some(x => x.h !== null) ? `moins de ${PETIT} habitant·es` : "population inconnue"]] : [])]);
    poser(vue);
    if (choisi) choisi(); else resume();
    aCadrer = false;
    note.textContent = (seul ? "L'Insee ne découpe pas cette commune en quartiers. " : "Touchez un quartier pour l'agrandir et voir ses chiffres. Chaque point est un équipement. ")
      + (d && !seul ? `En gris, moins de ${PETIT} habitant·es : la densité n'y est pas calculée. ` : "")
      + (seul ? `Population : Insee, ${window.POPULATION?.annee}.` : "Quartiers : Iris, Insee et IGN. Population : Insee, 2023.");
  }
  async function dessinerCarte(anime) {
    const moiJeton = ++jeton, ile = !communeZoom, echelleVue = ile ? "ile" : "commune";
    dessin.classList.toggle("ile", ile); detail.classList.toggle("court1", ile);
    titre.textContent = ile ? "Équipements par commune" : communeZoom;
    retour.hidden = ile;
    boutonsType.forEach((b, i) => b.setAttribute("aria-pressed", i === typeChaleur));
    boutonsMesure.forEach(([b, m]) => b.setAttribute("aria-pressed", mesure[echelleVue] === m));
    dessin.setAttribute("aria-label", ile ? "Carte de La Réunion par commune" : communeZoom + " : carte par quartier");
    if (ile) { if (anime) cadrer([...VUE_ILE], true); return dessinerIle(); }
    if (anime) cadrer(base(), true);
    let q = null, erreur = false;
    const attente = setTimeout(() => { if (moiJeton === jeton) dessinerCommune(null); }, 60); // déjà en mémoire : pas de clignotement
    try { q = await QUARTIERS.charger(communeZoom); } catch (e) { console.error(e); erreur = true; }
    clearTimeout(attente);
    if (moiJeton === jeton) dessinerCommune(q, erreur); // on a pu changer de commune entre-temps
  }
  boutonsType.push(...noms.map((n, i) => el("button", { onclick: () => { typeChaleur = i; dessinerCarte(false); } }, n)));
  boutonsMesure.push(...[["nombre", "Nombre"], ["densite", "Pour 1 000 habitant·es"]].map(([m, t]) =>
    [el("button", { onclick: () => { mesure[communeZoom ? "commune" : "ile"] = m; dessinerCarte(false); } }, t), m]));
  poser(base());
  dessinerCarte(false);
  return [el("div", { className: "titrecarte" }, titre, retour),
    el("div", { className: "choixtype", role: "group", ariaLabel: "Type d'équipement" }, ...boutonsType),
    el("div", { className: "choixtype mesure", role: "group", ariaLabel: "Mesure affichée" }, ...boutonsMesure.map(b => b[0])),
    zone, detail, legende, note];
}
function allerBord(i) { pageBord = i; dessinerBord(); $("#bord").scrollTop = 0; }
function voirCommune(nom, type = "tous") {
  filtre = type; pmr = false;
  majFiltres();
  ouvertes.clear(); ouvertes.add(nom); dessiner(); basculer(true);
  [...document.querySelectorAll("#liste details")].find(d => d.open)?.scrollIntoView();
}
const retourMenu = () => el("button", { className: "retour", onclick: () => { fermer(); ouvrirMenu(); } }, "‹ Menu");
function dessinerBord() {
  $("#bord").replaceChildren(
    el("div", { className: "onglets", role: "tablist", ariaLabel: "Pages du tableau de bord" }, ...PAGES_BORD.map((p, i) =>
      el("button", { role: "tab", ariaSelected: String(i === pageBord), onclick: () => allerBord(i) }, p.onglet))),
    ...(lieux.length ? PAGES_BORD[pageBord].contenu().filter(Boolean)
      : [el("p", {}, "Les données ne sont pas encore chargées. Vérifiez votre connexion.")]));
}

const fermerMenu = () => $("#tiroir").close();
function ouvrirMenu() {
  $("#tiroir").replaceChildren(
    el("div", { className: "haut" }, el("img", { src: "logo-sillages.png", alt: "" }), el("span", {}, C.association || "Menu"),
      el("button", { className: "ic", ariaLabel: "Fermer le menu", onclick: fermerMenu }, "✕")),
    ...(Array.isArray(window.PAGES) ? window.PAGES : []).map(p => el("button", { className: "e", onclick: () => {
      fermerMenu();
      montrer(retourMenu(), el("h2", {}, p.titre), ...miseEnPage(p.texte));
    } }, p.titre)),
    ...(C.blog ? [lienExterne(C.blog, "Blog de " + C.association, "e")] : []),
    ...(C.contact ? [el("a", { className: "e", href: "mailto:" + C.contact }, "Nous écrire")] : []),
    ...(C.soutien ? [lienExterne(C.soutien, "Nous soutenir", "b p lien don")] : []));
  $("#tiroir").showModal(); $("#tiroir").scrollTop = 0;
}
$("#menu").onclick = ouvrirMenu;
$("#tiroir").onclick = e => { if (e.target === $("#tiroir")) fermerMenu(); };

/* ---------- légende : ouverte à la première visite ---------- */
const LEGENDE = [["ok", "Fonctionne"], ["probleme", "Problème"], ["hors_service", "Hors service"], ["", "État inconnu"]];
$("#legende").prepend(el("strong", {}, "Les couleurs"), ...LEGENDE.map(([c, t]) => el("span", {}, el("i", { className: "pin " + c, ariaHidden: "true" }), t)),
  el("p", {}, "Gris : personne n'a encore signalé ce lieu. Touchez-le pour être la première personne à le faire."));
$("#legende").hidden = lireLocal("legende_vue", false);
$("#legende button").onclick = () => { $("#legende").hidden = true; ecrireLocal("legende_vue", true); };
$("#aide").onclick = () => $("#legende").hidden = !$("#legende").hidden;

/* ---------- démarrage ---------- */
if (!Array.isArray(window.PAGES)) erreurFormulaire ||= "Erreur dans pages.js : vérifiez les accents graves, accolades et virgules.";
let invite = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); invite = e; });
if (C.blog) $("#logo").href = C.blog; else $("#logo").removeAttribute("href");
if (C.soutien) $("#don").href = C.soutien; else $("#don").hidden = true;
charger().then(viderAttente);
addEventListener("online", viderAttente);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(console.error);
