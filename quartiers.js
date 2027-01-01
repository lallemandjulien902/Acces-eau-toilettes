// Quartiers (IRIS) d'une commune : contours de l'IGN et population de l'Insee, chargés à la demande
// puis gardés sur l'appareil. Une petite commune non découpée par l'Insee renvoie un seul quartier.
window.QUARTIERS = (() => {
  const CODES = {
    "Les Avirons": "97401", "Bras-Panon": "97402", "L'Entre-Deux": "97403", "L'Étang-Salé": "97404", "Petite-Île": "97405",
    "La Plaine-des-Palmistes": "97406", "Le Port": "97407", "La Possession": "97408", "Saint-André": "97409",
    "Saint-Benoît": "97410", "Saint-Denis": "97411", "Saint-Joseph": "97412", "Saint-Leu": "97413", "Saint-Louis": "97414",
    "Saint-Paul": "97415", "Saint-Pierre": "97416", "Saint-Philippe": "97417", "Sainte-Marie": "97418", "Sainte-Rose": "97419",
    "Sainte-Suzanne": "97420", "Salazie": "97421", "Le Tampon": "97422", "Les Trois-Bassins": "97423", "Cilaos": "97424"
  };
  const memoire = new Map(), VERSION = "iris2023a";
  // Simplifie un contour : garde les points qui s'écartent de plus de 12 m environ
  function simplifier(pts, tol = 0.00011) {
    if (pts.length < 5) return pts;
    const garde = new Uint8Array(pts.length); garde[0] = garde[pts.length - 1] = 1;
    // Un contour fermé commence et finit au même point : on coupe au point le plus éloigné
    let loin = 0, dm = -1;
    pts.forEach((p, i) => { const d = (p[0] - pts[0][0]) ** 2 + (p[1] - pts[0][1]) ** 2; if (d > dm) { dm = d; loin = i; } });
    garde[loin] = 1;
    const pile = [[0, loin], [loin, pts.length - 1]];
    while (pile.length) {
      const [a, b] = pile.pop(), [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, n = Math.hypot(dx, dy) || 1e-12;
      let m = 0, k = -1;
      for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * (pts[i][0] - x1) - dx * (pts[i][1] - y1)) / n; if (d > m) { m = d; k = i; } }
      if (m > tol) { garde[k] = 1; pile.push([a, k], [k, b]); }
    }
    return pts.filter((_, i) => garde[i]).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]);
  }
  async function json(url) {
    const c = new AbortController(), m = setTimeout(() => c.abort(), 25000);
    try {
      const r = await fetch(url, { headers: { Accept: "application/json" }, signal: c.signal });
      if (!r.ok) throw new Error(`${r.status} ${new URL(url).host}`);
      return await r.json();
    } finally { clearTimeout(m); }
  }
  async function charger(commune) {
    const code = CODES[commune];
    if (!code) throw new Error("commune inconnue");
    if (memoire.has(code)) return memoire.get(code);
    const cle = `${VERSION}-${code}`;
    try { const g = JSON.parse(localStorage.getItem(cle)); if (g) { memoire.set(code, g); return g; } } catch {}
    const [geo, pop] = await Promise.all([
      json("https://data.geopf.fr/wfs/ows?" + new URLSearchParams({ SERVICE: "WFS", VERSION: "2.0.0", REQUEST: "GetFeature",
        TYPENAMES: "STATISTICALUNITS.IRIS:contours_iris", OUTPUTFORMAT: "application/json", CQL_FILTER: `code_insee='${code}'` })),
      json(`https://api.insee.fr/melodi/data/DS_RP_POPULATION_PRINC_IRIS?GEO=COM-${code}*IRIS&AGE=_T&SEX=_T&IMMI=_T&NATIONALITY_TYPE=_T&HAR=_T&maxResult=200`)
        .catch(() => null) // commune non découpée, ou Insee indisponible : on garde au moins les contours
    ]);
    const hab = {};
    for (const o of pop?.observations || []) hab[o.dimensions.GEO.split("-").pop()] = Math.round(o.measures.OBS_VALUE_NIVEAU.value);
    const q = geo.features.map(f => {
      const c = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates], p = f.properties;
      return { code: p.code_iris, nom: p.nom_iris, type: p.type_iris, hab: hab[p.code_iris] ?? null, zones: c.map(a => simplifier(a[0])) };
    }).sort((a, b) => a.code.localeCompare(b.code));
    if (!q.length) throw new Error("aucun contour");
    memoire.set(code, q);
    if (q.length === 1 || q.some(x => x.hab !== null)) try { localStorage.setItem(cle, JSON.stringify(q)); } catch {}
    return q;
  }
  return { charger, CODES };
})();
