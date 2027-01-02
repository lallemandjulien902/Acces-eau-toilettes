/* ====================================================================
   LES PAGES DU MENU
   Modifiez librement les textes entre les accents graves ( ` ).

   Une ligne vide        nouveau paragraphe
   ## Titre              sous-titre
   - Texte               élément de liste
   **Texte**             gras
   {association} {contact}                 repris de config.js
   {legende} {installer} {soutenir} {blog} blocs spéciaux, seuls sur leur ligne
   Les adresses web et e-mail deviennent des liens automatiquement.
   ==================================================================== */
window.PAGES = [
  {
    titre: "Qui sommes-nous ?",
    texte: `
Sillages est une association loi 1901 de La Réunion, engagée pour la justice sociale et environnementale et un développement soutenable.

Elle accompagne des projets concrets au plus près des habitant·es, et produit des études et des outils utiles au territoire, notamment sur l'accès à l'eau et à l'hygiène.

## Pourquoi Dolo ?

Trouver des toilettes, une douche ou un point d'eau en état de marche devrait être simple. Avec Dolo, chaque signalement aide les autres usager·ères et alimente une base de données pour toute l'île.

{blog}

{soutenir}`
  },
  {
    titre: "Mode d'emploi",
    texte: `
## Trouver un lieu

- **« Le plus proche »** montre les 3 lieux les plus proches de vous. « Y aller » ouvre l'itinéraire dans votre application GPS (Google Maps, Waze…).
- Touchez la cible, en bas à droite de la carte, pour vous situer.
- Touchez la loupe pour chercher une adresse, une plage ou un quartier.
- Dans le tableau de bord, onglet Carte, touchez une commune pour voir ses quartiers, puis un quartier pour l'agrandir. Vous pouvez aussi zoomer avec deux doigts. « Toute l'île » ramène à la carte complète.
- Touchez un nombre sur la carte pour voir les lieux regroupés.
- « Affichage », en bas à gauche, permet de passer de la carte à la liste par commune ou au tableau de bord.

## Comprendre les couleurs

{legende}

## Signaler l'état d'un lieu

- Touchez le lieu, puis « Signaler l'état ».
- Répondez aux questions, qui s'affichent une par une (5 au maximum). Vous pouvez passer celles dont vous ne connaissez pas la réponse.
- À la fin, ajoutez une photo ou un commentaire si vous le souhaitez, puis touchez « Envoyer ».
- Votre signalement est visible tout de suite. Les photos le sont après vérification.

## Corriger une erreur

- Un lieu n'existe plus ou est mal placé ? Touchez-le, puis « Signaler une erreur ».

## Ajouter un lieu manquant

- Touchez « Ajouter un lieu » et placez la croix au bon endroit.
- Remplissez le formulaire. Le lieu apparaît après vérification par l'association.

## Les limites de Dolo

- **Liste incomplète.** Les lieux viennent d'OpenStreetMap et des signalements du public. Un lieu absent de la carte peut exister, et un lieu affiché peut avoir disparu.
- **État à vérifier.** Dolo montre le dernier signalement reçu, avec sa date. La situation a pu changer depuis. Un rond gris veut dire que personne n'a encore signalé l'état.
- **Eau non garantie potable.** Fiez-vous toujours à l'affichage sur place. En randonnée, partez avec assez d'eau.
- **Accès non garanti.** Un lieu peut être fermé, payant ou réservé à certain·es usager·ères. Les horaires sont rarement connus.
- **Accessibilité peu renseignée.** Le filtre PMR n'affiche que les lieux indiqués comme accessibles. D'autres peuvent l'être sans que ce soit précisé.
- **Noms et positions approximatifs.** Beaucoup de noms sont calculés d'après la rue ou le lieu public le plus proche.
- **Chiffres du tableau de bord.** Ils comptent les lieux recensés dans Dolo, pas tous ceux qui existent. Un chiffre bas peut venir d'un recensement incomplet. La densité n'est pas calculée dans les quartiers de moins de 500 habitant·es, affichés en gris.
- **Sans réseau.** Le fond de carte et la recherche d'adresse ne fonctionnent pas. Votre signalement est gardé puis envoyé à la prochaine ouverture avec connexion, mais sans les photos.

Une question ou une remarque ? Écrivez-nous : {contact}`
  },
  {
    titre: "Installer Dolo",
    texte: `
{installer}

## Sur Android

- Ouvrez cette page dans Chrome.
- Touchez le menu à trois points, puis « Ajouter à l'écran d'accueil » ou « Installer ».

## Sur iPhone

- Ouvrez cette page dans Safari.
- Touchez Partager, puis « Sur l'écran d'accueil ».`
  },
  {
    titre: "Vos données",
    texte: `
Aucun compte n'est demandé pour utiliser l'application.

## Ce qui est enregistré

- L'état du lieu, la date, vos réponses et votre commentaire
- Vos photos, sans leurs données cachées : la position GPS est retirée avant l'envoi
- L'emplacement des lieux que vous proposez
- Les erreurs que vous signalez sur un lieu

Les commentaires sont lus par l'association et ne sont jamais publiés. N'indiquez aucune donnée personnelle.

## Ce qui n'est pas enregistré

Votre position sert seulement à centrer la carte et à calculer les distances, sur votre téléphone. Si vous demandez un itinéraire, l'application GPS choisie applique ses propres règles.

## Services utilisés

Pour fonctionner, l'application contacte GitHub (site), Supabase (base de données, hébergée à Londres), OpenStreetMap (fond de carte), l'IGN (recherche d'adresse et contours des quartiers) et l'Insee (population des quartiers). Ces services reçoivent votre adresse IP. L'IGN reçoit aussi le texte de vos recherches.

Pour toute question ou demande de suppression : {contact}`
  },
  {
    titre: "Mentions légales",
    texte: `
## Édition

Dolo est une application de {association}, association loi 1901, La Réunion.

Contact : {contact}

L'adresse du siège, le numéro d'enregistrement et le nom de la personne responsable de la publication seront ajoutés prochainement.

## Hébergement

Site : GitHub, Inc., États-Unis (https://github.com)

Base de données et photos : Supabase (https://supabase.com)

## Sources

Carte et lieux d'origine : © contributeur·ices OpenStreetMap, licence ODbL (https://www.openstreetmap.org/copyright)

Recherche d'adresse et limites des communes : IGN

Population des communes : Insee, populations de référence 2025

Noms des établissements et des parcs : IGN, BD TOPO

Quartiers : Contours Iris, Insee et IGN. Population des quartiers : Insee, recensement 2023

## Responsabilité

Les signalements viennent du public. L'association les modère mais ne garantit ni leur exactitude, ni la potabilité de l'eau.`
  }
];
