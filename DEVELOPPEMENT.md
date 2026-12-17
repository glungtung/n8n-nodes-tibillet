# Développement de n8n-nodes-tibillet

Pour utiliser le node, voir le [README](README.md).

## Compiler et tester

```bash
npm install
npm run build        # compile TS vers dist/ et copie l'icône
npm test             # compile puis vérifie les requêtes envoyées (sans réseau)
```

Batterie en conditions réelles, sur l'instance de démo. Elle supprime ses événements, ou les
dépublie s'ils ont des réservations. Les produits, réservations et adhésions de test restent,
l'API ne sait pas les supprimer :

```bash
TIBILLET_API_KEY=… npm run test:live
```

Variables facultatives : `TIBILLET_URL` (défaut : la démo), `TIBILLET_SCAN_KEY` (tests de
scan), `TIBILLET_MEMBERSHIP_PRICE` (tarif d'adhésion à tester), `TIBILLET_ASSET` avec
`TIBILLET_CREDIT_EMAIL` et `TIBILLET_CREDIT_AMOUNT` (crédit réel, à lancer seulement avec
l'accord du lieu). Hors démo, il faut en plus `TIBILLET_ALLOW_ANY_URL=1`.

## Tester dans un n8n local

```bash
# dans ce dossier
npm link
# dans le dossier des custom nodes de n8n
mkdir -p ~/.n8n/custom && cd ~/.n8n/custom
npm link n8n-nodes-tibillet
# puis (re)démarrer n8n : le node "TiBillet" apparaît dans la palette
```

## Publier une version

Changer `version` dans `package.json`, puis :

```bash
npm publish --access public
```

`npm publish` compile le paquet avant l'envoi. Seul le dossier `dist` est publié, avec le
README, la licence et `package.json`.

Ensuite, dans n8n : *Settings, Community nodes*, bouton *Update* sur `n8n-nodes-tibillet`.
