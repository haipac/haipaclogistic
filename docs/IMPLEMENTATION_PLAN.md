# Plan intégré — HAIPAC Logistics

> Ce document consolide le goal HAIPAC déjà en cours et sa mise à jour ATLANTIO. Il ne remplace ni les décisions prises ni le travail déjà présent dans le dépôt. Toute nouvelle exigence confirmée s’ajoute à ce plan; toute valeur encore inconnue reste bloquée jusqu’à validation du propriétaire.

## 1. Objectif

Mettre en service une plateforme logistique HAIPAC adaptée à Haïti, avec un frontend statique HTML/CSS/JavaScript, un backend Firebase indépendant de Smart Cut Health, des parcours publics et authentifiés, des outils d’administration et des intégrations contrôlées. Le site doit reprendre avec une grande fidélité le langage graphique et les interactions du template [ATLANTIO — Services](https://atlantio-template.webflow.io/service), tout en conservant les règles métier HAIPAC et en montrant uniquement des opérations réellement disponibles.

Le site public ne doit pas annoncer une couverture, un tarif, une agence, une livraison, un partenaire, un avis client ou une fonctionnalité qui n’a pas été confirmée et configurée.

## État actuel du goal

- **Frontend et bêta Firebase : publiés.** La PR #43 a actualisé les cinq visuels générés, leurs textes alternatifs et le préchargement du hero, puis publié les WebP optimisés sur la bêta. CI `44603042248` et release `44603256111` réussies sur `92a214b8977a51af4eb2eff3a359898fcea5db17`; les cinq images, la CSS versionnée, la page d’accueil et `/api/v1/communes` répondent 200 sur `https://haipac-7e19d.web.app/`. Les anciens fichiers restent archivés dans le dépôt mais ne sont plus référencés sur ces cinq emplacements.
- **Code source actif :** les PR #39–#41 ont été fusionnées; `main` est au commit `533d888dc241ec9c60ab80286c32cb40c7adbf9b`. Elles ajoutent un précontrôle manuel en lecture seule, sans effet sur le déploiement bêta.
- **Domaine : en attente de l’étape manuelle du propriétaire.** `www.haipaclogistics.com` pointe encore vers `ext-sq.squarespace.com` et sert « Coming Soon ». La prochaine action autorisée est uniquement de changer le CNAME `www` vers `haipac-7e19d.web.app`, sans toucher aux records courrier ni aux A de l’apex.
- **Release complète : non prête.** Le précontrôle manuel GitHub `44604100235` (19 novembre) a confirmé sans lire les valeurs : cinq des six secrets requis ont une version active; `RESEND_API_KEY` est absent ou illisible. Le dépôt d’artefacts `gcf-artifacts` possède une configuration de nettoyage. `EMAIL_FROM` est maintenant défini dans l’environnement GitHub `production` avec l’adresse choisie sous le domaine Resend vérifié. `HAIPAC_PUBLIC_URL` reste absent et retombe sur l’URL bêta; les approbations juridique, opérationnelle et indexation restent fausses par défaut. Le CNAME `www` ne pointe pas encore vers Firebase. La CLI Firebase locale est connectée à `smartcutconnect509@gmail.com`, donc aucun déploiement Firebase HAIPAC ne sera tenté avec cette identité. Le barème, les communes/origine, les textes finaux et les procédures opérationnelles restent à approuver. Les garde-fous gardent devis, expéditions, emails et indexation fermés.
- **Prochaine séquence :** la mise à jour UI est déployée sur l’URL bêta; attendre le changement DNS manuel du CNAME `www`, vérifier Firebase/SSL, puis terminer les validations opérationnelles, juridiques et de secrets avant la release complète. Ne pas désactiver les garde-fous tant que les validations propriétaires manquent.

## 2. Décisions déjà validées

- HAIPAC est un projet autonome; il n’utilise ni le site ni le backend Smart Cut Health.
- Frontend : HTML, CSS et JavaScript statiques, source dans `site/`, compilation dans `dist/`.
- Code : dépôt GitHub privé `smartcutservices/haipac-logistics`; GitHub Actions gère les déploiements par OIDC.
- Hébergement : Firebase Hosting et projet Firebase `haipac-7e19d`. GitHub Pages et Vercel ne servent pas l’hébergement HAIPAC.
- Backend : Firebase Auth, Firestore, Storage et Cloud Functions dans le projet HAIPAC. L’API `haipac-api` et le worker d’e-mails `haipac-email` sont prévus en `us-east4`.
- URL bêta : `https://haipac-7e19d.web.app`. Domaine visé : `www.haipaclogistics.com`. Le domaine nu doit rediriger vers `www`.
- Le DNS est géré chez Squarespace. HAIPAC ne doit pas changer les enregistrements d’e-mail en place. Le propriétaire effectue les étapes DNS manuellement avec un accompagnement par captures d’écran.
- Le projet Firebase est passé à Blaze avec le compte de facturation choisi par le propriétaire. Toute évolution de coût d’usage doit être surveillée.
- L’arrondi du poids facturable est toujours au kilo supérieur; la tranche tarifaire se choisit après l’arrondi. Le propriétaire doit encore remettre le barème complet, y compris les poids supérieurs à 100 kg.
- La grille, les communes actives, la commune d’origine, les textes juridiques, la conservation des données et les procédures d’exploitation doivent être administrables. Leur activation reste soumise à approbation et à versionnement; aucune valeur de démonstration ne devient une règle de production.
- Le domaine `mail.haipaclogistics.com` a été déclaré vérifié dans Resend. L’adresse d’expéditeur autorisée doit être sous `haipaclogistics.com`; une adresse Gmail personnelle ne doit pas être utilisée comme expéditeur de production.
- La clé Resend et les secrets d’intégration vivent dans Secret Manager ou le gestionnaire configuré, jamais dans le dépôt, les journaux ou le frontend.
- L’intégration Smart Cut se limite aux commandes et colis explicitement définis. L’intégration future NEXARIS nécessite un contrat d’API signé par son propriétaire.

## 3. Périmètre fonctionnel HAIPAC

### 3.1 Parcours client

1. Une personne crée ou retrouve son compte par lien sécurisé envoyé à une adresse vérifiée.
2. Le compte reçoit un numéro de dossier distinct du numéro de colis. Exemple de format de dossier : `HPL460345`.
3. Chaque colis a son propre numéro de suivi de format `HPL0000000000`.
4. Le propriétaire du colis peut consulter les colis associés à son compte. Un destinataire peut rattacher un colis selon la procédure approuvée, à l’aide du numéro de dossier et de vérifications supplémentaires.
5. Le suivi public affiche uniquement les statuts et événements autorisés; il ne révèle jamais les coordonnées du destinataire.
6. Les adresses locales et les coordonnées de destination comprennent les champs obligatoires prévus. Les adresses de transfert à Miami par avion ou par bateau restent cachées tant que ces installations et flux ne sont pas opérationnels et approuvés.

### 3.2 Poids, couverture et tarifs

- Poids volumétrique en kg : `longueur × largeur × hauteur / 6000` avec unités confirmées et contrôlées.
- Poids facturable : maximum du poids réel et du poids volumétrique, arrondi au kilo supérieur.
- La tranche est déterminée après cet arrondi.
- La couverture classe les trajets selon la commune, le département et la commune d’origine activée par l’administrateur.
- L’administrateur peut rédiger et versionner une grille, modifier la couverture et l’origine. Une grille incomplète ne peut pas être activée.
- Chaque grille porte une date d’effet obligatoire et une date de fin facultative, toutes deux inclusives au fuseau `America/Port-au-Prince`. L’API refuse les devis avant la date d’effet et après la fin; l’interface et le serveur refusent aussi d’activer un brouillon hors de sa période. Une grille future reste un brouillon et doit être activée manuellement le jour d’effet; l’activation automatique n’est pas configurée.
- Le document de spécification comporte une grille provisoire jusqu’à 30 kg et de 31 à 100 kg, mais le propriétaire a annoncé qu’il fournira le barème complet. La discontinuité nationale entre 30,99 kg et 31 kg et le calcul au-delà de 100 kg doivent être résolus dans le barème approuvé avant tout devis réel.
- Aucun tarif ne doit être codé en dur ou présenté comme effectif. Les montants provisoires de la spécification ne sont pas activés.
- Les anciennes fiches sans dates d’effet valides échouent volontairement en mode fermé; une nouvelle version datée devra être enregistrée et activée après validation du barème, sans migration automatique des données métier.

### 3.3 Administration et exploitation

- L’administration doit permettre de gérer les tarifs, leur version, leur période de validité, les communes desservies, la commune d’origine, les textes publics, les durées de conservation et les procédures opérationnelles.
- Les brouillons, la publication et l’activation exigent un rôle autorisé, une confirmation explicite, une piste d’audit et une possibilité de retour à une version précédente.
- Le panneau tarifs doit réafficher le brouillon sauvegardé, garder l’activation désactivée après une modification non enregistrée et n’activer que la version persistée sélectionnée.
- Les opérateurs peuvent traiter les colis uniquement lorsque les procédures, la couverture et les politiques correspondantes sont approuvées.
- Les décisions de paiement (moyens acceptés, confirmation, remboursement, annulation, rapprochement et contestation) doivent être validées avant une mise en service transactionnelle.

### 3.4 Intégrations externes

- **Smart Cut Services** : vérification de paiement côté serveur, données produit/adresse/dimensions nécessaires, signature HMAC concordante, identifiant d’idempotence stable, validation de couverture et réponse tarifaire/numéro HPL. Les changements Smart Cut éventuels sont livrés depuis le dépôt Smart Cut approprié.
- **NEXARIS** : intégration future uniquement après réception du schéma, méthode d’authentification, contrat d’erreurs, règles de confidentialité, environnement et procédure d’essai.
- **Resend** : envoi transactionnel uniquement après adresse d’expéditeur vérifiée, contrôle SPF/DKIM/DMARC, secrets disponibles et autorisation opérationnelle.

## 4. Architecture et publication

| Élément | Emplacement ou service | Règle |
|---|---|---|
| Frontend statique | `site/` puis `dist/` | HTML/CSS/JS; fonctionne aussi sur mobile sans framework serveur |
| Firebase HAIPAC | Projet `haipac-7e19d` | Ne jamais substituer le projet Smart Cut |
| Firebase Hosting | `https://haipac-7e19d.web.app` | Bêta jusqu’à validation du domaine et accord de bascule |
| API Cloud Functions | Codebase `haipac-api`, `us-east4` | Réécritures Hosting `/api/**`; validation serveur et règles fail-closed |
| Worker d’e-mails | Codebase `haipac-email`, `us-east4` | Séparé de l’API; envoi désactivé tant que les conditions ne sont pas remplies |
| Dépôt Git | `smartcutservices/haipac-logistics` | Branche `main` protégée; Actions par identité OIDC limitée |
| Domaine web | Squarespace DNS → Firebase | Conserver la disponibilité et les valeurs de retour arrière; ne pas toucher aux enregistrements de courrier |
| Domaine Resend | `mail.haipaclogistics.com` | Sous-domaine d’envoi distinct du domaine web |

Les workflows de production ne doivent déployer que les codebases et ressources examinées. Ne pas déployer Firestore/Storage rules comme effet secondaire d’une mise à jour frontend. Ne jamais stocker de clé de compte de service JSON.

## 5. État du travail et preuves disponibles

### Présent dans le dépôt de travail

- Pages statiques présentes : accueil, connexion, fin de connexion, espace client, revendication de colis, administration, opérations, conditions, confidentialité et page 404.
- CSS et JavaScript dédiés aux menus, formulaires, sections de suivi, panneaux compte/admin/opérations, reveal au scroll et prise en compte de `prefers-reduced-motion`.
- L’accueil présente un suivi clairement marqué comme exemple fictif et conserve le formulaire fonctionnel de suivi HPL.
- Les photos actuellement utilisées montrent des lieux ou moyens de transport en Haïti, sont créditées dans la page et renvoient vers leurs licences Wikimedia Commons CC BY-SA 4.0. Elles sont illustratives, pas une preuve d’opérations HAIPAC.
- Les polices Space Grotesk et Inter sont locales avec leurs fichiers de licence; les icônes d’interface Remix sont des SVG locaux accompagnés de leur licence. Elles restent vectorielles pour conserver la netteté.
- Passage visuel ATLANTIO : palette, typographie, conteneurs, CTA, flèches, menu mobile sombre, FAQ et animations de révélation. Les captures de contrôle du frontend public ont couvert 320, 375, 390, 430, 768, 1024, 1440 et 1920 px; aucun débordement ni chevauchement évident n’apparaît dans les vues contrôlées. Les derniers ajustements ont resserré le titre de confidentialité à 320 px et le hero à 1024 px. Le menu a été ouvert puis fermé avec Échap; une question FAQ a été développée; la page de connexion mobile a été rendue. Les parcours protégés d’administration, d’opérations et de compte restent à vérifier avec un compte de test autorisé. Le commit fusionné `ea53caf91e1f5fe254e6c7d306c94aed8fca86c6` contient ces changements.
- Revue visuelle additionnelle du 19 novembre : accueil ATLANTIO et HAIPAC comparés à 1280 × 720; le hero, le cadrage éditorial et les CTA restent lisibles et cohérents. Les deux interfaces révèlent les blocs au scroll depuis un déplacement vertical d’environ 32 px; les panneaux photo démarrent à 90 % d’échelle, puis arrivent en environ 0,8 s. Les images locales chargées et polices Inter/Space Grotesk sont confirmées dans le navigateur; aucun débordement horizontal n’est observé à 1280 px.
- Itération locale du 19 novembre : l’admin choisit le brouillon sauvegardé au lieu de recopier l’actif, désactive l’activation si le formulaire est modifié, confirme la version persistée et présente les dates du barème. Les dates inclusives sont contrôlées côté serveur au fuseau haïtien; les devis avant/après la période échouent fermés et l’aperçu readiness marque un barème expiré. Aucun compte Firebase, DNS ou déploiement n’a été modifié pendant cette itération.
- Retouche visuelle locale du 19 novembre : l’accès rapide vertical du hero desktop a été replacé dans le conteneur du hero. La capture stabilisée à 974 × 864 confirme que les icônes ne recouvrent plus le titre, le texte descriptif ou les CTA; la FAQ s’ouvre et le lien Services met bien à jour l’ancre. La compilation statique passe. Les formats mobiles/tablette et la console ont ensuite été revérifiés dans la matrice décrite ci-dessous.
- Itération ATLANTIO du 19 novembre : le hero d’accueil centré a été remplacé par une composition éditoriale à deux colonnes sur desktop, avec texte et CTA à gauche et panneau de suivi fictif à droite. Les cartes décoratives superposées, qui masquaient du texte, sont masquées; les icônes d’accès rapides, l’avertissement de données fictives, les liens et le suivi réel restent présents. La feuille a une référence versionnée pour invalider le cache navigateur. `npm run build` et `git diff --check` passent; la capture locale stabilisée à 1265 × 720 montre un titre sur deux lignes et un panneau distinct sans chevauchement. La matrice exacte 320–1920 px a été reprise après cette itération le 19 novembre; détails et état restant ci-dessous.
- Ajustement mobile du 19 novembre : le titre d’accueil HAIPAC est passé à une interpolation de 39–58 px sur smartphone/tablette, avec une règle continue jusqu’à 390 px. Les captures locales à 320, 375, 390 et 430 px ne montrent ni titre coupé ni chevauchement; les CTA passent de la pile à la ligne selon l’espace disponible. La feuille CSS est maintenant épinglée par la référence `haipac-home-20261119-3`.
- Vérification d’interactions du 19 novembre : le menu mobile HAIPAC s’ouvre et se ferme avec Échap à 320 px; les images locales et polices se chargent; la console de l’accueil ne signale pas d’erreur. Une comparaison navigateur de l’accueil ATLANTIO et de sa page Services a été faite en émulation mobile à 320 px. Le hero HAIPAC reprend le traitement photo sombre et la hiérarchie éditoriale de l’accueil; le hero Services ATLANTIO est centré et reste une référence propre à cette page. Les reveals ATLANTIO/HAIPAC déjà observés gardent un déplacement proche de 32 px et une durée d’environ 0,8 s.
- À 390 px, la référence Webflow s’est affichée très rétrécie dans le navigateur de contrôle; HAIPAC conserve une composition lisible et pleine largeur au même format. Le débordement de titre aperçu sur la référence desktop/mobile n’est pas repris.
- Aucun plan antérieur `IMPLEMENTATION_PLAN.md` n’était présent dans le dépôt quand ce document a été créé.

### Publication et domaine : dernier état connu

- Le 19 novembre, la PR #32 a été fusionnée dans `main` après réussite de la CI GitHub `44489607086` (build statique, build Functions, tests unitaires et scénario signé en émulateur). Le workflow bêta `44489881602` a publié puis vérifié le nouveau frontend sur `https://haipac-7e19d.web.app/` : HTTP 200, titre HAIPAC, hero et feuille ATLANTIO visibles. Le rendu a été observé dans le navigateur; les liens de compte, FAQ et suivi restent visibles.
- **Précontrôle production en lecture seule**, livré par les PR #39–#41 : le workflow manuel `.github/workflows/haipac-production-preflight.yml` utilise OIDC et affiche des statuts sans lire les valeurs des secrets, sans modifier Firebase/DNS et sans déployer. Run `44604100235`, SHA `92a214b8977a51af4eb2eff3a359898fcea5db17`. Résultat : toutes les ressources de secrets sauf `RESEND_API_KEY` ont au moins une version active; nettoyage `gcf-artifacts` configuré; expéditeur sous le domaine HAIPAC reconnu; domaine `www` toujours sur Squarespace; URL publique finale absente; approbations légales, opérationnelles et indexation à `false` par défaut. Le succès du précontrôle atteste le bon déroulement des vérifications, pas la disponibilité pour production.
- La première tentative du workflow bêta a échoué à `Deploy beta API codebase` avec `Failed to list functions for haipac-7e19d`, avant l’envoi du code. Une reprise du job a ensuite réussi : Hosting et `haipac-api:api(us-east4)` ont été déployés, puis `/api/v1/communes` a passé la vérification intégrée. Le run `44489881602` est vert et cible le commit `ea53caf91e1f5fe254e6c7d306c94aed8fca86c6`.
- Vérification publique après le déploiement : `https://haipac-7e19d.web.app/`, `/robots.txt` et `/api/v1/communes` répondent tous en HTTP 200. La page sert le titre et la feuille ATLANTIO attendus. Le HTML reste `noindex,nofollow`, `robots.txt` conserve `Disallow: /` et aucun sitemap n’est publié tant que les validations juridiques/opérationnelles et le domaine ne sont pas prêts. Le rendu a été observé dans le navigateur.
- Verrou SEO ajouté au build de production : l’indexation reste désactivée par défaut en mode bêta comme production. L’activation exige `HAIPAC_INDEXING_ENABLED=true`, `LEGAL_CONTENT_APPROVED=true`, `OPERATIONS_READY=true` et `HAIPAC_PUBLIC_URL=https://www.haipaclogistics.com`; le build refuse les combinaisons incomplètes. Sans ces conditions, `robots.txt` bloque l’exploration, la page d’accueil garde `noindex` et aucun sitemap n’est généré. Une fois autorisée, seule la page d’accueil est mise dans le sitemap avec une URL canonique `www`; les routes de compte, connexion, revendication, admin et opérations conservent `noindex`. Les pages juridiques ne retirent leur `noindex` côté navigateur que si le paramètre d’indexation compilé est actif et que le document publié est chargé. Le workflow production transmet maintenant l’URL publique au build et aux liens d’intégration; il vérifie le contenu HAIPAC et l’API sur `www` avant et après déploiement. L’URL par défaut reste `web.app` jusqu’à la vérification DNS/SSL.
- Preuves CI relues le 19 novembre 2026 : le commit `df02f81136ff76b5db2ebb5f6e1bd99abce10fd0` sur `main` a réussi compilation statique, compilation Functions, tests unitaires et scénario intégré signé dans Firebase Emulators (run GitHub Actions `44223579260`). Le déploiement bêta du même commit a réussi et a vérifié Hosting et l’API (run `44223775559`). Après installation depuis les lockfiles, le build Functions et les 24 tests unitaires passent aussi localement. La machine locale utilise Node 24 alors que le projet exige Node 22; la CI du commit utilise Node 22. Aucun test d’émulateur n’a été lancé localement, car Java n’est pas installé; le scénario correspondant a réussi dans la CI.
- Vérification DNS antérieure du 19 novembre 2026 : les domaines personnalisés servaient encore Squarespace « Coming Soon »; les quatre A de l’apex pointaient sur Squarespace et `www` sur `ext-sq.squarespace.com`. Les TXT Firebase `hosting-site=haipac-7e19d` et `_acme-challenge` étaient visibles; le CNAME `send.mail` se résolvait. Le déploiement bêta ci-dessus n’a changé aucun DNS. Reconfirmer les réponses DNS avant la prochaine étape manuelle; ne pas modifier les enregistrements courrier.
- Prochaine action manuelle du propriétaire, une étape à la fois : dans Squarespace, modifier uniquement le CNAME `www` de `ext-sq.squarespace.com` vers la cible Firebase `haipac-7e19d.web.app`, enregistrer, puis attendre et vérifier le statut de `www` dans Firebase. Conserver les enregistrements `@` jusqu’à ce que `www` soit vérifié; les enregistrements A de l’apex et les TXT courrier ne sont pas inclus dans cette étape.
- Resend a affiché le domaine e-mail comme vérifié et Resend Forge comme prêt. Les DNS publics répondent pour `send.mail`, le TXT DKIM et DMARC; le CNAME `resend.mail` n’a pas répondu lors des requêtes du 19 novembre. Recontrôler l’état exact dans Resend si l’envoi est activé. L’identité d’expéditeur et l’envoi réel restent à confirmer.
- Les captures Squarespace/Firebase ont montré des enregistrements de vérification ajoutés, mais les anciennes routes DNS Squarespace provoquaient encore des échecs ACME/404. Le domaine web n’est donc pas considéré comme basculé ni certifié.
- Le guide de publication HAIPAC demeure la source d’autorité : `.github/DEPLOYMENT_GUIDE.md`. L’accès GitHub OIDC et les métadonnées des secrets exigés doivent être revérifiés avant le workflow de production. Aucune valeur de secret ne doit être copiée dans ce document.
- Dernière release bêta vérifiée le 19 novembre 2026 : la PR #34 a été fusionnée et la CI `44536097338` a réussi sur le commit `b58f593295f4b988b54494c0e3da3876c29e39bf`. Le workflow `44536339102` est vert sur ce même SHA; il a vérifié les métadonnées et versions actives des cinq secrets API, la politique de nettoyage Functions, déployé Firebase Hosting et `haipac-api`, puis validé `/api/v1/communes`. Les vérifications publiques après le run confirment le titre HAIPAC, les accès rapides et CTA attendus, la feuille ATLANTIO en HTTP 200, l’API en HTTP 200, `Disallow: /` dans `robots.txt` et aucun sitemap. L’e-mail worker n’a pas été déployé.
- État GitHub revérifié le 19 novembre : la PR #35 a été fusionnée dans `main` au commit `7a88ec58d35b480407e98724a900632d19619e0b`; la validation `44537521685` a réussi sur ce SHA, y compris les tests unitaires et le scénario signé en émulateurs décrit dans `.github/workflows/ci.yml`. Aucun nouveau déploiement Hosting n’a suivi cette fusion documentaire; la dernière publication bêta confirmée reste `b58f593` / run `44536339102`.
- État historique avant revue finale : la PR #36 était encore en brouillon pendant les derniers ajustements. Elle a depuis été examinée, fusionnée et déployée; voir la preuve du commit `d81f85b` et du workflow `44565855145` ci-dessus.
- Vérification DNS en lecture seule après cette release : les quatre A de `haipaclogistics.com` pointent toujours vers Squarespace et `www` reste un CNAME vers `ext-sq.squarespace.com`; `https://www.haipaclogistics.com/` répond 200 avec le titre « Coming Soon ». Le TXT de propriété Firebase et le TXT ACME restent visibles. Aucun DNS n’a été modifié par cette release.
- Nouveau contrôle public en lecture seule du 19 novembre 2026 : `www.haipaclogistics.com` pointe encore vers Squarespace (`ext-sq.squarespace.com` et ses A) et sert toujours « Coming Soon » en HTTP 200. La bêta `https://haipac-7e19d.web.app/` sert le site HAIPAC en HTTP 200; `/api/v1/communes` répond aussi 200. `send.mail` se résout vers Resend Forge; `resend.mail` ne se résout pas dans ce contrôle. Aucun DNS, donnée Firebase ni déploiement n’a été modifié.
- Configuration GitHub `production` relue en lecture seule le 19 novembre : seuls `GCP_SERVICE_ACCOUNT` et `GCP_WORKLOAD_IDENTITY_PROVIDER` sont listés comme secrets; aucune variable d’environnement n’est définie. La politique de branche de l’environnement autorise `main`. Les contraintes de confiance du fournisseur WIF et ses rôles IAM ne sont pas lisibles depuis cette vérification. `EMAIL_FROM`, `HAIPAC_PUBLIC_URL`, les approbations juridiques/opérationnelles et le drapeau d’indexation sont donc absents ici et restent désactivés par défaut. Le workflow de production exige six secrets Firebase avec une version active, dont `RESEND_API_KEY`; seules les cinq ressources API ont été vérifiées lors de la release bêta. Ne pas lancer le workflow de production avec ces prérequis manquants.
- Les enregistrements publics du courrier vérifiés sans afficher leurs valeurs incluent `send.mail`, DKIM et DMARC; le CNAME `resend.mail` et un TXT SPF sur `mail.haipaclogistics.com` ne sont pas visibles dans la réponse DNS actuelle. Resend avait indiqué le domaine vérifié et Forge prêt; revérifier ses enregistrements dans Squarespace/Resend avant d’activer l’envoi. `EMAIL_FROM` n’est pas défini aux niveaux dépôt/environnement vérifiés; la valeur organization-level reste inconnue. L’adresse Gmail communiquée n’est pas un expéditeur de production acceptable selon le guide.
- Contrôle visuel local complémentaire : les mesures DOM à 320, 375, 390, 430, 768, 1024, 1440 et 1920 px ne montrent pas de débordement horizontal sur l’accueil. Captures complémentaires à 320, 390, 768 et 1024 px; à 390 px, la page de connexion est lisible et les routes admin/opérations non authentifiées redirigent vers la connexion. Les interfaces métier authentifiées et leurs états d’erreur restent à inspecter avec des comptes synthétiques autorisés; aucune donnée réelle n’a été consultée.
- Preuve historique de la même itération avant la comparaison CDP finale : le build, les tests Functions et la CI de la PR #36 avaient réussi; les captures locales limitées à 1265 × 720 ne suffisaient pas pour valider le responsive. La matrice CDP aux huit largeurs, la comparaison ATLANTIO/HAIPAC à 1440 × 1000, la fusion et le déploiement ultérieurs sont documentés dans les preuves datées ci-dessus.
- Mise à jour après revue visuelle du 19 novembre : la PR #36 a été révisée et fusionnée au commit `d81f85b03f1d7f26961f63a34b79422db6aaa2d3`. La CI `44565302930` a réussi; le workflow bêta `44565855145` a réussi depuis `main` sur ce même SHA, avec les contrôles OIDC, secrets API, artefacts, Hosting et API. Après publication, `https://haipac-7e19d.web.app/`, la feuille `atl-design-system.css?v=haipac-atl-20261119-13` et `/api/v1/communes` répondent 200. `https://www.haipaclogistics.com/` répond encore « Coming Soon » depuis Squarespace; aucun changement DNS n’a été fait. Le bêta reste sans approbation juridique/opérationnelle et n’active ni e-mails ni expéditions.
- Prévol production relu le 19 novembre sans exposer de valeurs : l’environnement GitHub `production` contient les secrets OIDC requis (`GCP_SERVICE_ACCOUNT`, `GCP_WORKLOAD_IDENTITY_PROVIDER`) mais aucune variable. Le workflow complet attend notamment `EMAIL_FROM`; les approbations juridiques/opérationnelles et l’URL finale doivent également être configurées seulement après validation. `gcloud` n’est pas installé localement, donc je n’ai pas pu vérifier les six métadonnées Secret Manager depuis cette machine; le workflow de release reste la source de contrôle autorisée. La bêta a vérifié les cinq secrets API, pas `RESEND_API_KEY` du worker e-mail.
- Vérification navigateur supplémentaire après la bêta : accueil, connexion, conditions et confidentialité ont été chargés à 390 et 1440 px sans dépassement horizontal ni exception JavaScript. Les photos hors écran étaient encore en lazy-load pendant le premier contrôle; après chargement forcé à des fins de vérification, les trois fichiers photo et les SVG d’interface ont tous une largeur naturelle valide et répondent 200. Les pages Admin/Opérations restent protégées et redirigent une session non authentifiée vers Connexion.
- Interaction navigateur sur la bêta à 390 px : le menu s’ouvre (`aria-expanded=true`), Échap le ferme (`false`) et la FAQ bascule bien à la souris/clavier. Le H1 reste dans le viewport et la largeur du document est 390 px. Aucun compte ni enregistrement métier n’a été créé ou modifié.

## 6. Nouvelle référence visuelle ATLANTIO

Référence principale : [page Services](https://atlantio-template.webflow.io/service). Pages et composants observés : accueil, service, about, pricing, contact, blog, team, pages d’article/de membre, FAQ, tarifs comparatifs, formulaire, navigation et pied de page. La page de licence du template indique Space Grotesk et Inter; les icônes Remix sont autorisées selon les licences consultées. Les textes de démonstration, tarifs, témoignages, noms, coordonnées, liens sociaux et affirmations d’ATLANTIO ne sont pas réutilisés.

### Caractéristiques visuelles à reproduire

- Palette : fond blanc, texte presque noir, gris de lecture, trait gris très clair et accent corail `#F74B45`.
- Typographie : Space Grotesk pour titres, Inter pour corps; H1 80 px desktop et 56 px mobile, H2 56 px desktop, H3 24 px, valeurs fluides sur les formats étroits sans couper les mots.
- En-tête compact, alignements équilibrés, bouton accent arrondi, navigation mobile sombre en plein écran.
- Sections aérées, conteneur centré, alternance maîtrisée du blanc, du gris clair et de grandes zones foncées.
- Cartes et images aux proportions soignées; flèches et icônes alignées avec le texte.
- Apparition au scroll mesurée sur la référence : les blocs texte commencent à `opacity: 0`, avec un déplacement vertical de 32 px; les panneaux image commencent à `opacity: 0`, avec une échelle de 0,9. L’animation observée dure environ 0,8 s après un délai de l’ordre de 0,2 s. Le réglage final doit être comparé visuellement à la référence.
- Interactions de boutons observées avec transitions d’environ 0,3 s; images avec zoom progressif; menus, accordéons, onglets et formulaires sont testés lorsqu’ils existent.
- Respect obligatoire de `prefers-reduced-motion`; priorité à une navigation clavier utilisable et aux contrastes suffisants.

### Adaptation HAIPAC par écran/page

| Page ou composant HAIPAC | Adaptation attendue |
|---|---|
| Accueil | Hero photo sombre haïtienne, titre éditorial, navigation sobre, aperçu de suivi explicitement fictif, CTA HPL. Le suivi reste accessible sans détour. |
| Services/parcours/FAQ | Rythme éditorial ATLANTIO, photos authentiques créditées, étapes et accordéons sans faux chiffres ni promesses. |
| Connexion et fin de connexion | Formulaires dans la même palette, saisie lisible, erreurs/états accessibles, liens sécurisés inchangés. |
| Compte et revendication | Cartes, badges d’état et titres alignés sur le design system; aucune donnée privée dans une capture ou page publique. |
| Admin et opérations | Composants de tableau de bord cohérents, formulaires lisibles à 320 px et tableaux utilisables sans débordement; les fonctions métier et permissions restent inchangées. |
| Conditions et confidentialité | Colonne de lecture, hiérarchie typographique, version et statut visibles; contenu final soumis à approbation du propriétaire. |
| 404 | Message clair, même identité et retour à l’accueil. |

Les pages ATLANTIO About, Pricing, Contact, Blog et Team ont aussi été examinées pour leur structure. Leurs statistiques, tarifs, témoignages, bureaux, partenaires et biographies sont des contenus d’exemple; ils ne sont pas copiés ni transformés en affirmations HAIPAC. La page d’accueil HAIPAC et ses sections Services/Parcours/FAQ couvrent les parcours confirmés. Une page dédiée aux tarifs, agences, équipe ou articles attendra des données HAIPAC validées; les tarifs resteront masqués tant que le barème complet n’est pas approuvé.

### Photos et icônes

- Privilégier de véritables photos HAITI fournies ou légalement réutilisables; ne pas fabriquer ni présenter une image IA comme photographie réelle.
- Conserver la provenance, l’auteur, la licence, les liens d’attribution, le texte alternatif et le recadrage documentés. Vérifier la licence avant de récupérer une image ATLANTIO.
- Les photos HAIPAC déjà retenues sont des images locales Wikimedia Commons créditées. Des photos d’équipe, de dépôt ou de livraison HAIPAC ne doivent être publiées qu’après fourniture/validation par le propriétaire.
- Conserver les SVG Remix pour les pictogrammes de trait; produire un WebP transparent uniquement pour une ressource graphique qui doit réellement être rasterisée, sans dégrader la netteté des contrôles d’interface.

### Matrice responsive obligatoire

Comparer ATLANTIO et HAIPAC aux largeurs **320, 375, 390, 430, 768, 1024, 1440 et 1920 px**. À chaque largeur, vérifier la navigation, le retour clavier, les titres, le wrapping, images, grilles, champs, boutons, accordéons, tableaux, états d’erreur et pied de page. Aucun débordement horizontal, chevauchement, texte tronqué ni commande inaccessible. La page Services ATLANTIO présente un titre qui dépasse sur certains petits écrans : ne pas reproduire ce défaut.

## 7. Sécurité, données et confidentialité

- Séparer les données métier des contenus publics; appliquer le moindre privilège et des règles Firestore/Storage deny-by-default.
- Authentifier chaque action d’administration côté serveur. Journaliser qui a changé un tarif, une commune, une politique ou un statut, avec versions et horodatage.
- Les secrets fonctionnels requis dans Secret Manager comprennent les paramètres HMAC, chiffrement des jetons, codes de livraison, limitation de suivi, tâches planifiées et clé fournisseur e-mail. Seuls les noms de ressources peuvent être documentés ici; jamais leurs valeurs.
- Le numéro HPL n’est pas une autorisation d’accès au compte. Les liens/jetons de revendication sont à durée limitée, à usage unique lorsque prévu et protégés contre la réutilisation.
- Les règles de conservation/suppression, accès des employés, signalement d’incident, demandes de correction/suppression et sauvegardes doivent être définis dans les textes et procédures approuvés avant la mise en service réelle.
- N’utiliser que des comptes et données synthétiques pendant les vérifications bêta; ne pas modifier les documents Firebase de production pour de simples contrôles visuels.

## 8. Éléments bloquants à recevoir ou à vérifier

1. Barème complet approuvé : zones, toutes les tranches, calcul de 1 kg et kilogrammes additionnels, rupture 30/31 kg, poids supérieur à 100 kg, services supplémentaires, devise, date d’effet et traitement d’une modification en cours de devis.
2. Liste des communes actives, codes, départements, commune d’origine, points de dépôt réellement ouverts et règles des zones périphériques/nationales.
3. Procédures d’exploitation : réception, étiquetage, scans, pertes/avaries, tentative de livraison, confirmation et code de remise, retour, support et escalade.
4. Conditions et politique de confidentialité finales; base légale, rôles, durée de conservation par catégorie, rétention des journaux et processus d’exercice des droits.
5. Décisions paiement : fournisseur, statut faisant foi, annulation/remboursement, rapprochement, contestation, preuve et rapprochement comptable.
6. Expéditeur exact vérifié chez Resend, configuration d’envoi et tests de réception approuvés.
7. Pour Smart Cut : schéma définitif des données, noms d’en-têtes/signature côté serveur, identifiant d’idempotence, erreurs et comportement en indisponibilité.
8. Pour NEXARIS : documentation complète et environnement de test séparé.
9. Vérification de l’identité OIDC GitHub, des rôles IAM ciblés, des paramètres/versions Secret Manager et du compte de facturation HAIPAC avant release.
10. Bascule DNS manuelle approuvée par le propriétaire : records Firebase les plus récents, suppression uniquement des A/CNAME web contradictoires, conservation intégrale des enregistrements d’e-mail et procédure de retour Squarespace.

Tant que ces éléments ne sont pas approuvés, le site peut rester une bêta d’information et de suivi simulé/public contrôlé. Les devis, réservations, expéditions, paiements et e-mails transactionnels restent fermés.

## 9. Étapes et critères d’acceptation

### A. Terminer le frontend local

- Corriger la palette, la typographie, les espacements, la navigation et les icônes sur toutes les routes.
- Comparer chaque page disponible à la référence ATLANTIO sans copier de contenu fictif ni perdre les fonctions HAIPAC.
- Relever les animations par type : déclencheur, distance, durée, délai, easing, état final; effectuer au moins une comparaison directe de chaque type d’animation.
- **Frontend public vérifié** : le menu mobile (ouverture/fermeture Échap), la FAQ, la page de connexion et l’accueil/Services/conditions/confidentialité ont été contrôlés dans les parcours documentés. Les cinq visuels actuels sont générés avec ImageGen; le hero et chaque image indiquent qu’ils sont fictifs et ne documentent pas des opérations HAIPAC. Les anciens visuels Wikimedia restent dans le dépôt mais ne sont plus utilisés sur ces emplacements.
- **Comparaison ATLANTIO ajoutée le 19 novembre 2026** : les pages d’accueil et Services ATLANTIO, puis l’accueil HAIPAC, ont été observés dans le navigateur à la même taille de fenêtre (517 × 1032). L’accueil HAIPAC conserve les éléments fonctionnels tout en reprenant le hero photo sombre, la grande typographie éditoriale, le CTA corail, les icônes transport et les coins arrondis du template. La capture desktop ATLANTIO confirme aussi son logo centré, sa navigation à gauche et ses actions à droite; la même grille est conservée sur HAIPAC. Une règle du titre tablette qui imposait 80 px entre 681 et 900 px a été remplacée par une interpolation fluide. La matrice complète a été recontrôlée après les retouches du 19 novembre.
- **Licence ATLANTIO vérifiée** : sa page Licence autorise l’usage personnel et commercial des éléments graphiques; elle indique les icônes Remix Icon sous CC0 et les polices Inter/Space Grotesk utilisables commercialement. Les images actuelles HAIPAC sont des illustrations générées, identifiées comme telles; aucune photo de stock ATLANTIO n’a été reprise.
- **Matrice responsive du hero terminée le 19 novembre** : observation aux largeurs CSS 320, 375, 390, 430, 768, 1024, 1440 et 1920 px après le changement. Le titre, les CTA, la carte fictive et la navigation s’adaptent sans clipping ni chevauchement visible; la composition à deux colonnes est rétablie sur grand écran. Les vues 320–430 ont été contrôlées à nouveau après l’augmentation typographique mobile.
- **État de revue après CSS `haipac-atl-20261119-9` (historique)** : HAIPAC a été observé localement à 375 × 844; le H1 tenait sur trois lignes et le CTA restait dans le cadre. Le contrôle PC a échoué à cette étape; les comparaisons, versions de CSS et déploiements réalisés après cette itération sont consignés dans les entrées datées plus bas.
- **Itération de composition CSS `haipac-atl-20261119-11` (historique)** : le hero desktop centrait le titre et les CTA; cette composition a ensuite évolué pendant les retouches ATLANTIO finalisées en PR #36 et #37.
- **Suite visuelle locale `haipac-atl-20261119-13` (historique)** : cette version avait été observée aux huit largeurs CSS. Depuis, les changements `-14`/`-15`, la PR #37 et le déploiement bêta ont actualisé le hero et ses images; voir la preuve de publication ci-dessous. Les mesures de cette ancienne version ne valent pas validation complète de chaque route après `-15`.
- **Animations alignées en code, comparaison en attente** : les révélations de texte utilisent maintenant 32 px, 0,8 s et un délai initial d’environ 0,18 s; les panneaux photo `.faq-visual` et `.service-row-media` commencent à 90 % d’échelle. Les transitions de réduction de mouvement restent désactivées selon `prefers-reduced-motion`. Une comparaison visuelle de ces animations dans le navigateur reste nécessaire.
- **Mise à jour visuelle ATLANTIO du 19 novembre (`haipac-atl-20261119-14`, historique)** : cette itération a établi la composition desktop alignée à gauche et mobile centrée. Les photos étaient encore utilisées à cette étape; elles ont été remplacées par des images générées dans la PR #37. Aucun compte ni donnée Firebase n’a été touché pendant la vérification locale.
- **Comparaison navigateur après `-14`, 19 novembre** : ATLANTIO accueil et HAIPAC accueil ont été affichés à la même taille d’onglet (1270 × 716). Les deux rendent la photo sombre à bords arrondis, le logo centré dans la navigation, le titre éditorial à gauche et l’accent corail. HAIPAC place son CTA de suivi sous le texte, conserve les liens client et place les accès rapides transport en bas à gauche; la flèche de défilement reste centrée. Après rechargement, le H1, le descriptif et le CTA passent de leur état d’entrée à leur état visible. Les liens des accès rapides et du parcours sont présents dans l’arbre d’accessibilité. Le CSS local servi sur `127.0.0.1:8767` répond 200 et inclut le bloc `-14`. Cette inspection confirme le rendu du hero desktop; elle ne remplace pas la matrice des huit largeurs, la comparaison des autres pages ni la mesure exacte des animations ATLANTIO.
- **Différences de contenu à ne pas inventer** : aucun lien officiel HAIPAC vers Instagram/Facebook/X n’a été fourni, donc le rail social ATLANTIO n’est pas copié comme lien; les visuels actuels sont générés et explicitement fictifs, sans les images de stock du template. La licence ATLANTIO publiée permet l’usage commercial des éléments graphiques et des icônes Remix sous CC0; les SVG restent le bon format pour les icônes d’interface.
- **Revue navigateur supplémentaire du 19 novembre** : ATLANTIO `/service` a été parcouru du hero vers les rangées de services, statistiques, FAQ, articles et pied de page; une entrée FAQ a été ouverte dans le navigateur. Le parcours visuel confirmé comprend l’introduction en deux colonnes, les rangées image/titre/description/flèche corail, le panneau de statistiques en quatre cartes, puis la FAQ et les articles. La page `/contact` expose aussi les coordonnées de villes fictives, un formulaire, des cartes de support et une newsletter; ces données et formulaires de démonstration ne doivent pas être repris tels quels dans HAIPAC. Sur HAIPAC local, la section Services reprend les deux colonnes et rangées horizontales, avec illustrations ImageGen explicitement fictives, et la FAQ conserve ses réponses fonctionnelles. Les révélations au scroll ATLANTIO ont été vues en cours d’animation, mais leurs durées/easing/distances exacts n’ont pas été mesurés; aucune équivalence exacte n’est revendiquée.
- **À revalider après `-15`** : refaire la matrice responsive complète aux huit largeurs et contrôler les routes publiques après le remplacement d’images. Mesurer précisément les animations ATLANTIO reste une amélioration à vérifier; les écrans protégés Compte/Admin/Opérations exigent toujours un compte synthétique autorisé.
- **Retour visuel utilisateur sur les photos, 19 novembre** : au moment de cette note, les photos du Cap-Haïtien, de Miragoâne et de Jacmel étaient jugées insuffisamment professionnelles. La préférence initiale pour des photos documentaires sous licence a ensuite été explicitement remplacée le 19 novembre par la demande du propriétaire de générer les visuels avec ImageGen; voir la décision et les cinq fichiers intégrés plus bas. Les photos tierces non autorisées ne doivent pas être copiées, et aucun visuel ne doit être présenté comme une opération HAIPAC réelle.
- **Vérification pré-merge historique** : l’ancienne requête HEAD des domaines personnalisés ne prouvait ni leur service Firebase ni l’activation SSL. La release ultérieure de la PR #36 est vérifiée dans l’état actuel du goal ci-dessus; le domaine reste toutefois sur Squarespace jusqu’au changement DNS manuel.
- **Vérifications restantes** : contrôler les erreurs console sur les routes après déploiement bêta, car le serveur Python statique local ne réécrit pas `/api/**` vers Firebase Functions. Les pages Conditions et Confidentialité affichent leurs textes de travail, mais leur appel de contenu légal produit un 404 local attendu dans cet environnement. Vérifier les rôles admin/opérateur/compte avec un compte de test autorisé et des données synthétiques uniquement; aucune donnée réelle ne doit être utilisée.
- Les vérifications frontend de cette étape sont une compilation et une revue visuelle; aucun test automatisé frontend n’a été lancé. Les tests backend unitaires et l’intégration en émulateurs sont couverts séparément par la preuve CI ci-dessus.

### B. Valider les règles métier avec des données synthétiques

- Exercices de poids à la frontière : poids exact, poids fractionnaire, volume supérieur au réel, réel supérieur au volume, frontière entre tranches et >100 kg après réception du barème complet.
- Vérifier chaque zone et réponse « non desservi » sans accepter de tarif manquant.
- Tester création/consultation compte, numéro de dossier, suivi HPL, rattachement, rôle admin/opérateur, historique et masquage des coordonnées.
- Tester signature Smart Cut, idempotence, rejeu, expiration des liens/codes et limites anti-abus dans les émulateurs ou la bêta approuvée.
- Utiliser des scénarios factices et ne pas envoyer d’e-mails ou de paiements réels sans autorisation.

### C. Préparer la mise en production

- Relire `AGENTS.md`, `.github/DEPLOYMENT_GUIDE.md`, le guide Smart Cut parent et l’état Git exact avant chaque release.
- Préparer le changement et son examen sans remplacer aucun travail existant; sélectionner explicitement les chemins destinés à la release.
- Confirmer qu’OIDC est limité au dépôt et à `main`, que le projet ciblé est `haipac-7e19d`, que le nettoyage `gcf-artifacts` est configuré, et que les secrets sont présents par métadonnées sans en lire les valeurs.
- Maintenir les approbations juridiques et opérationnelles à false jusqu’à validation de la version finale par le propriétaire.
- Maintenir `HAIPAC_INDEXING_ENABLED` à false jusqu’à ce que les approbations juridique/opérationnelle soient vraies et que `www.haipaclogistics.com` soit servi par Firebase avec SSL vérifié.
- Déployer par le workflow approuvé; ne jamais utiliser `git push --force` ou `git reset --hard` et ne pas déployer les règles si elles n’ont pas changé et n’ont pas été relues.
- Vérifier le workflow, le commit déployé, la release Hosting, les révisions des fonctions, le projet Firebase, les routes/ressources publiques et les intégrations autorisées.
- Ne vérifier le domaine public final qu’après validation DNS/SSL; garder Squarespace et les valeurs de retour arrière disponibles.

### D. Déclarer la production terminée seulement si

- Tous les parcours fonctionnels et de sécurité sont vérifiés avec des scénarios approuvés.
- Les politiques, tarifs, couverture, commune d’origine, opérations, paiements et expéditeur sont activés et approuvés.
- Les fonctions, l’ordonnanceur e-mail et les secrets requis sont opérationnels dans le projet exact.
- Le domaine Firebase est vérifié, SSL actif, les enregistrements courrier intacts, le domaine nu redirige vers `www`, et chaque route publique fonctionne en HTTPS.
- Le workflow et les versions déployées correspondent au commit annoncé; une vérification de navigateur confirme le site public.

## 10. Protocole de suivi du goal

- Garder ce document comme plan unique et ajouter les nouvelles décisions au chapitre approprié.
- Maintenir un état `terminé`, `en cours`, `bloqué par le propriétaire` ou `à vérifier` pour chaque étape, sans transformer une hypothèse en fait.
- Après tout changement frontend important, exécuter la boucle **ATLANTIO → observation → HAIPAC à la même taille → correction → nouvelle comparaison**.
- Séparer clairement les défauts confirmés, les risques à vérifier et les améliorations facultatives.
- Aucune modification DNS, publication, activation de service, envoi réel ou modification de données Firebase n’est implicite dans une vérification visuelle.

- **Retour utilisateur sur la qualité des images, 19 novembre** : le propriétaire demande maintenant explicitement des visuels générés avec ImageGen. Cette décision remplace la préférence antérieure pour des photos documentaires sous licence. Cinq illustrations générées sont ajoutées à `site/assets/images/` : `generated-haitian-port.jpg`, `generated-parcel-team.jpg`, `generated-caribbean-freight.jpg`, `generated-local-delivery.jpg` et `generated-parcel-recipient.jpg`. Elles sont intégrées à l’accueil et accompagnées d’une mention visible qu’elles sont générées et fictives; elles ne prétendent pas montrer des sites ou opérations HAIPAC réels. Les anciens fichiers photo sont conservés dans le dépôt et ne sont plus utilisés dans ces emplacements.
- **Publication bêta des illustrations, 19 novembre 2026** : PR #37 fusionnée par squash au commit `1a61e0f03f1909edf4b7576a11773e9cca947732`. Validation CI `44595444105` verte, y compris compilation statique, compilation Functions, tests unitaires et flux signé dans Firebase Emulator. Release bêta `44595632944` verte; elle a vérifié OIDC, métadonnées des cinq secrets API, politique de nettoyage des artefacts, publication Hosting, API et communes. Contrôles HTTP après release : accueil 200 avec version CSS `haipac-atl-20261119-15` et mention visible, `generated-haitian-port.jpg` 200 (`image/jpeg`, 335 769 octets), `/api/v1/communes` 200. Le domaine `www` résout toujours vers `ext-sq.squarespace.com`; aucune bascule DNS n’a été faite. Le worker d’e-mails n’a pas été déployé.
- **État d’avancement vérifié le 19 novembre 2026 sur `db56940`** : `npm run build` réussit (mode émulateur local), `npm --prefix functions run build` réussit et les 29 tests unitaires passent. Le build Functions produit aussi `email-functions/lib/index.js`; `email-functions` n’a pas de script `build` autonome. Requêtes HTTPS bêta : `/`, `/conditions/`, `/confidentialite/`, `/connexion/`, `/compte/`, `/admin/`, `/operations/` et `/api/v1/communes` répondent 200. Les Services sont une section d’accueil (`#services`), pas une route `/services/` (404 attendu). Le préflight GitHub OIDC en lecture seule `44608206715` confirme les cinq secrets backend avec une version active, mais `RESEND_API_KEY` n’a aucune version active; `gcf-artifacts` est configuré. `EMAIL_FROM` est déclaré sous le domaine HAIPAC; `HAIPAC_PUBLIC_URL` est vide (l’URL bêta reste la valeur par défaut), les trois approbations juridique/opérationnelle/indexation restent false et le CNAME `www` n’est pas Firebase. Une vérification Firebase CLI locale confirme que l’identité CLI est Smart Cut et n’a pas les droits HAIPAC : ne pas l’utiliser pour déployer; les workflows GitHub OIDC ciblent correctement `haipac-7e19d`.
- **Préflight DNS élargi, 19 novembre 2026** : PR #46 fusionnée au commit `600bb4d7c7a6ed757e047d5a73520720969d4f9f`; CI `44610246915` verte. Le préflight en lecture seule `44610451516` confirme que `www` pointe toujours vers Squarespace et que l’apex conserve ses A web Squarespace, tandis que le TXT de propriété Firebase, les CNAME Resend de domaine/return-path, le TXT DKIM (valeur masquée) et le TXT DMARC sont présents. Le contrôle n’affiche pas les valeurs DKIM et ne modifie aucun enregistrement. Il reste nécessaire de remplacer les seuls enregistrements web après avoir vérifié les valeurs Firebase dans la console, puis de vérifier SSL et la redirection apex avant la mise en production.
