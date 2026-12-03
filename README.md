# Portfolio — KABORE Landry

Site personnel de KABORE Pawendtaore Landry, ingénieur logiciel full-stack et consultant en solutions numériques à Ouagadougou.

En ligne : <https://fiama226.github.io/> (français) · <https://fiama226.github.io/en/> (anglais)

## Fonctionnement

Le site est statique : HTML, CSS et JavaScript, sans framework ni dépendance. Un petit script Node génère les deux versions de langue à partir d'un seul modèle et d'un fichier de données.

| Fichier | Rôle |
|---|---|
| `data/site.json` | Contacts, technologies, clients et projets (textes français et anglais) |
| `src/index.html` | Modèle de la page |
| `src/404.html` | Page « introuvable » |
| `assets/` | Styles, script, images, polices, icônes et CV |
| `build.mjs` | Génère le site dans `dist/` |

## Voir le site en local

Il faut Node 18 ou plus récent.

```bash
node build.mjs --serve
```

Puis ouvrir <http://localhost:4173>. Pour un autre port : `PORT=5000 node build.mjs --serve`.

## Modifier le contenu

**Ajouter ou corriger un projet.** Modifier la liste `projects` de `data/site.json`. Chaque projet a un identifiant (`slug`), une catégorie, une image (dans `assets/images/`), un lien facultatif (`url`), un client, des étiquettes (`tags`) et ses textes en `fr` et `en` : titre, contexte, rôle, solution, résultat. Si une étiquette française doit être traduite, l'ajouter dans `tagsEn`.

**Ajouter un logo client.** Déposer le fichier dans `assets/images/clients/` et indiquer son nom sans extension dans le champ `logo` du client. Sans fichier, le nom s'affiche en texte.

**Ajouter la page Facebook.** Renseigner `contact.facebook` dans `data/site.json` : l'icône et la carte de contact apparaissent alors d'elles-mêmes.

**Modifier un texte de la page.** Dans `src/index.html`, les textes s'écrivent `{{Français||English}}`, ou avec l'attribut `data-en="English"` sur une balise dont le contenu est en français.

**Mettre à jour le CV.** Remplacer `assets/cv/KABORE_Landry_CV_FR.pdf`. Le CV anglais se régénère depuis `src/cv/cv-en.html` :

```bash
chrome --headless --no-pdf-header-footer --print-to-pdf=assets/cv/KABORE_Landry_CV_EN.pdf src/cv/cv-en.html
```

## Mise en ligne

Chaque `git push` sur la branche `master` déclenche `.github/workflows/deploy.yml`, qui génère le site et le publie sur GitHub Pages. Il n'y a rien d'autre à faire.

## Crédits

Mise en page d'origine : modèle [vCard](https://github.com/codewithsadee/vcard-personal-portfolio) de codewithsadee, sous licence MIT (voir `LICENSE`). Icônes : [Ionicons](https://ionic.io/ionicons) (MIT). Police : Poppins (SIL Open Font License). Les logos des clients appartiennent à leurs propriétaires respectifs et sont affichés à titre de référence.
