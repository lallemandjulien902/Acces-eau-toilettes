/* ====================================================================
   LES QUESTIONS DU FORMULAIRE « SIGNALER L'ÉTAT »
   C'est le seul fichier à modifier pour changer les questions.

   Chaque question est un bloc { ... }, suivi d'une virgule :

   id          Nom technique : minuscules, sans accent ni espace, unique.
               Ne le changez plus ensuite, et ne le réutilisez pas pour une autre question.
   titre       Libellé court, affiché sur la fiche du lieu
   question    Texte affiché dans le formulaire
   type        "boutons"  : une seule réponse, en boutons (2 ou 3 choix)
               "liste"    : menu déroulant, une seule réponse
               "cases"    : plusieurs réponses possibles
               "texte"    : réponse libre (lue par l'association, jamais publiée)
   options     Les réponses proposées (inutile pour "texte")
   lieux       Où poser la question : "toilettes", "douche", "point_eau"
   si          Facultatif : poser la question seulement pour certains états,
               par exemple ["probleme", "hors_service"] (ou "ok")
   obligatoire true ou false (facultatif, false par défaut)

   Pour retirer une question : supprimez son bloc entier, de { à },
   L'état général, le commentaire et la photo sont toujours présents.
   ==================================================================== */
window.FORMULAIRES = [
  {
    id: "probleme",
    si: ["probleme", "hors_service"],
    titre: "Problème constaté",
    question: "Problème principal",
    type: "liste",
    options: ["Eau coupée", "Fuite", "Bouché", "Porte ou verrou cassé", "Pas de lumière", "Matériel dégradé", "Autre"],
    lieux: ["toilettes", "douche", "point_eau"]
  },
  {
    id: "proprete",
    titre: "Propreté",
    question: "Propreté",
    type: "boutons",
    options: ["Propre", "Moyen", "Sale"],
    lieux: ["toilettes", "douche", "point_eau"]
  },
  {
    id: "eau",
    titre: "Eau",
    question: "L'eau coule ?",
    type: "boutons",
    options: ["Oui", "Non"],
    lieux: ["toilettes", "douche", "point_eau"]
  },
  {
    id: "papier",
    titre: "Papier",
    question: "Papier disponible ?",
    type: "boutons",
    options: ["Oui", "Non"],
    lieux: ["toilettes"]
  },
  {
    id: "savon",
    titre: "Savon",
    question: "Savon disponible ?",
    type: "boutons",
    options: ["Oui", "Non"],
    lieux: ["toilettes"]
  },
  {
    id: "pmr",
    titre: "Utilisable en fauteuil roulant",
    question: "Utilisable en fauteuil roulant ?",
    type: "boutons",
    options: ["Oui", "Non"],
    lieux: ["toilettes", "douche", "point_eau"]
  }
];
