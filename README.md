# Dolo : guide de mise en ligne

Comptez un ordinateur, une adresse e-mail de l'association et environ une heure. Aucune carte bancaire n'est nécessaire.
Les intitulés des menus peuvent changer légèrement.

## Étape 1. Mettre en ligne la démonstration (GitHub Pages)
1. Dézippez le dossier sur un ordinateur.
2. Créez un compte sur https://github.com avec l'e-mail de l'association, puis un dépôt **public**, par exemple `toilettes-974`.
3. **Add file > Upload files** : glissez tous les fichiers du dossier (pas le dossier lui-même), puis **Commit changes**.
4. **Settings > Pages** : source **Deploy from a branch**, branche **main**, dossier **/ (root)**, puis **Save**.
5. Après quelques minutes, ouvrez `https://VOTRE-COMPTE.github.io/toilettes-974/` sur votre téléphone.

Les lieux affichés sont fictifs et rien n'est envoyé. N'ouvrez pas `index.html` directement depuis l'ordinateur : le fond de carte peut alors être refusé.

## Étape 2. Créer la base de données (Supabase)
1. Créez un compte sur https://supabase.com avec l'e-mail de l'association.
2. Créez un projet, offre gratuite. Choisissez une région de l'Union européenne (Paris ou Francfort, par exemple).
3. Gardez le mot de passe de la base dans un endroit sûr. Il ne sert pas dans l'application.
4. Ouvrez **SQL Editor**, collez tout le contenu de `schema.sql`, puis cliquez sur **Run**.
5. Dans **Table Editor**, vous devez voir les tables `lieux` et `signalements`.

## Étape 3. Relier l'application à la base
1. Dans Supabase, ouvrez **Connect** ou **Settings > API Keys**.
2. Copiez l'adresse du projet (`https://xxxx.supabase.co`) et la clé **publishable** (`sb_publishable_...`).
3. Sur GitHub, ouvrez `config.js`, cliquez sur le crayon, remplissez les quatre lignes entre les guillemets, puis **Commit changes**.
4. Après quelques minutes, rechargez l'application : le bandeau « Mode démonstration » disparaît et « Aucun lieu publié » s'affiche.

La clé *publishable* est faite pour être publique. La clé *secret* ne doit jamais être mise dans ces fichiers ni envoyée à quiconque.

## Étape 4. Importer les lieux d'OpenStreetMap
1. Ouvrez `https://VOTRE-COMPTE.github.io/toilettes-974/import.html`, cliquez sur **Préparer le fichier**, puis téléchargez `lieux.csv`.
2. Dans Supabase : **Table Editor > lieux > Insert > Import data from CSV**, et choisissez ce fichier.
3. Rechargez l'application : les lieux apparaissent sur la carte.

À faire une seule fois : une deuxième importation du même fichier serait refusée (doublons).

## Étape 5. Tester sur téléphone
Avec un iPhone et un Android : se situer, signaler un lieu, ajouter un lieu, installer sur l'écran d'accueil.
- iPhone : Safari > Partager > Sur l'écran d'accueil.
- Android : Chrome > menu > Ajouter à l'écran d'accueil ou Installer.

Vérifiez dans **Table Editor** que vos envois sont bien arrivés.

## Étape 6. Ouvrir au public
Testez d'abord sur une commune, avec quelques bénévoles, puis faites des QR codes vers l'adresse.

## Installer la mise à jour 2 (photos, modération, questions modifiables)
1. Supabase > **Authentication > Users > Add user > Create new user** : e-mail `contact.sillages@gmail.com`, un mot de passe solide, case **Auto Confirm User** cochée.
2. Supabase > **SQL Editor** : collez tout `mise-a-jour-2.sql`, puis **Run**. Le résultat doit être **1**. S'il est 0, l'utilisateur n'existe pas avec cet e-mail : créez-le et relancez.
3. GitHub > **Add file > Upload files** : déposez tous les fichiers, puis **Commit changes**. Ils remplacent les anciens.
4. Attendez une dizaine de minutes, puis fermez et rouvrez l'application.

## Modifier les questions
1. Sur GitHub, ouvrez `formulaires.js`, puis le **crayon**.
2. Modifiez, ajoutez ou supprimez un bloc `{ ... },` en suivant les explications en haut du fichier.
3. **Commit changes**. Rien à changer dans Supabase.

Si un bandeau « Erreur dans formulaires.js » apparaît dans l'application, il manque souvent une virgule ou un guillemet.
Pour revenir en arrière : dans `formulaires.js`, **History**, ouvrez la version précédente et recopiez son contenu.

## Modifier les pages du menu
Textes de « Qui sommes-nous », « Mode d'emploi », « Mentions légales »… : fichier `pages.js`, même méthode que pour les questions.

## Modérer
Page `moderation.html` de l'application : photos à vérifier, lieux proposés, commentaires, masquage des abus.

## Sauvegarder
Dans Supabase, exportez régulièrement les tables `lieux` et `signalements` en CSV.

## À savoir
- Un projet Supabase gratuit est mis en veille après environ une semaine presque sans activité. On le relance depuis le tableau de bord.
- Le fond de carte d'OpenStreetMap est gratuit pour un usage modéré, sans garantie de service. Si l'usage devient important, changez de fournisseur de carte.
- Les lieux importés sont sous licence ODbL : gardez la mention « © contributeurs OpenStreetMap » et partagez la base dérivée sous la même licence.
- RGPD et mentions légales : complétez le texte « À propos » (dans `app.js`) avec l'adresse de l'association, le responsable de publication, l'hébergeur et la durée de conservation. Ajoutez le traitement au registre de l'association.
- Photos : 1 Go gratuit, soit plusieurs milliers d'images réduites. Refusez celles où l'on reconnaît une personne.
