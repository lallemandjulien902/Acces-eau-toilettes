/* ====================================================================
   LES QUESTIONS DU SIGNALEMENT
   Elles s'affichent une par une, après « Dans quel état est ce lieu ? ».
   C'est le seul fichier à modifier pour changer les questions.

   Chaque question est un bloc { ... }, suivi d'une virgule :

   id          Nom technique : minuscules, sans accent ni espace, unique.
               Ne le changez plus ensuite, et ne le réutilisez pas pour une autre question.
   titre       Libellé court, affiché sur la fiche du lieu
   question    Texte affiché en grand
   type        "choix"  : une seule réponse, on passe tout de suite à la suivante
               "cases"  : plusieurs réponses possibles, puis « Suivant »
               "texte"  : réponse libre (lue par l'association, jamais publiée)
   options     Les réponses. Commencez par un emoji et une espace : "🤮 Sale"
               Dans "cases", une réponse qui commence par « Rien » décoche les autres.
   lieux       Où poser la question : "toilettes", "douche", "point_eau"
   si          Facultatif : seulement pour certains états,
               "ok" (fonctionne), "probleme", "hors_service"

   5 questions au maximum par signalement, état compris : au-delà,
   les suivantes ne sont pas posées. L'ordre du fichier est l'ordre d'affichage.
   L'id "pmr" est utilisé par le filtre Accès PMR : gardez ses réponses Oui et Non.
   ==================================================================== */
window.FORMULAIRES = [
  /* ----- Quand il y a un problème ----- */
  {
    id: "probleme",
    si: ["probleme"],
    titre: "Problème",
    question: "Quel est le problème ?",
    type: "choix",
    options: ["💧 Fuite", "🚱 Eau coupée", "🪠 Bouché", "🚪 Porte ou verrou cassé", "💡 Pas de lumière", "🔧 Autre chose"],
    lieux: ["toilettes", "douche"]
  },
  {
    id: "probleme_eau",
    si: ["probleme"],
    titre: "Problème",
    question: "Quel est le problème ?",
    type: "choix",
    options: ["💧 Fuite", "🔧 Robinet cassé ou bloqué", "🟤 Eau trouble", "👃 Odeur ou goût étrange", "🤷 Autre chose"],
    lieux: ["point_eau"]
  },
  {
    id: "raison",
    si: ["hors_service"],
    titre: "Raison",
    question: "Pourquoi ne peut-on pas l'utiliser ?",
    type: "choix",
    options: ["🔒 Fermé à clé", "🚧 En travaux", "🚱 Eau coupée", "🔨 Cassé ou dégradé", "🤷 Raison inconnue"],
    lieux: ["toilettes", "douche", "point_eau"]
  },

  /* ----- Toilettes et douches ----- */
  {
    id: "proprete",
    si: ["ok", "probleme"],
    titre: "Propreté",
    question: "Est-ce que c'est propre ?",
    type: "choix",
    options: ["✨ Propre", "😐 Moyen", "🤮 Sale"],
    lieux: ["toilettes", "douche"]
  },
  {
    id: "manque",
    si: ["ok", "probleme"],
    titre: "Il manque",
    question: "Que manque-t-il ?",
    type: "cases",
    options: ["🧻 Papier", "🧼 Savon", "🚰 Eau pour les mains", "🗑️ Poubelle", "👍 Rien ne manque"],
    lieux: ["toilettes"]
  },
  {
    id: "acces",
    si: ["ok"],
    titre: "Accès",
    question: "Comment y accède-t-on ?",
    type: "choix",
    options: ["✅ Librement", "🔑 Il faut demander la clé", "💶 C'est payant", "🛍️ Clientèle uniquement"],
    lieux: ["toilettes"]
  },

  /* ----- Douches et points d'eau ----- */
  {
    id: "debit",
    si: ["ok", "probleme"],
    titre: "Débit",
    question: "Comment l'eau coule-t-elle ?",
    type: "choix",
    options: ["💦 Bien", "💧 Faiblement", "🚱 Pas du tout"],
    lieux: ["douche", "point_eau"]
  },
  {
    id: "intimite",
    si: ["ok"],
    titre: "Intimité",
    question: "Est-on à l'abri des regards ?",
    type: "choix",
    options: ["🚪 Oui, cabine fermée", "👀 Non, à la vue de tout le monde"],
    lieux: ["douche"]
  },
  {
    id: "panneau",
    si: ["ok", "probleme"],
    titre: "Panneau sur place",
    question: "Que dit le panneau ?",
    type: "choix",
    options: ["🚰 Eau potable", "🚫 Eau non potable", "🤷 Pas de panneau"],
    lieux: ["point_eau"]
  },
  {
    id: "abords",
    si: ["ok"],
    titre: "Abords",
    question: "Les abords sont-ils propres ?",
    type: "choix",
    options: ["✨ Propres", "😐 Moyens", "🤮 Sales"],
    lieux: ["point_eau"]
  },

  /* ----- Partout ----- */
  {
    id: "pmr",
    si: ["ok", "probleme"],
    titre: "Accessible en fauteuil roulant",
    question: "Peut-on y aller en fauteuil roulant ?",
    type: "choix",
    options: ["♿ Oui", "⛔ Non"],
    lieux: ["toilettes", "douche", "point_eau"]
  }
];
