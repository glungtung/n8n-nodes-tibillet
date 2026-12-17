# n8n-nodes-tibillet

Node communautaire n8n pour l'API [TiBillet](https://tibillet.org) (Lespass) : événements et actions, tarifs, réservations, adhésions, contrôle d'accès (scan), bénévolat, et crédit des portefeuilles Fedow (monnaie cadeau, monnaie temps).

Référence de l'API : [api_v2/README.md](https://github.com/TiBillet/Lespass/blob/main/api_v2/README.md) du dépôt Lespass.

## Opérations

- **Événement** : Créer (avec tarif optionnel, supprimé si le tarif échoue), Lister (à venir, N prochains jours, recherche), Lire, Modifier, Dépublier (annuler), Republier, Lier un produit, Supprimer (avec ses actions, refusé par TiBillet si une réservation existe)
- **Produit (tarif)** : Créer (gratuit = « free booking », payant = « ticket booking »), Lister, Lire
- **Réservation** : Créer (formulaire complémentaire, paiement sur place, pas de lien de paiement en ligne), Lire, Lister (par événement)
- **Adhésion** : Créer (offerte, avec formulaire complémentaire), Lire
- **Scan (contrôle d'accès)** : Lister les événements, Lister les billets, Chercher des billets, Valider un billet, Valider une réservation (tous ses billets), Statistiques
- **Bénévolat** : tâches, plannings, créneaux (Lister, Lire, Créer, Modifier, Supprimer) et inscriptions (Lister, Lire, Créer, Supprimer)
- **Portefeuille** : Créditer (`wallet-refills`, Idempotency-Key obligatoire, `alreadyCredited` sur un rejeu)
- **Billet (ancienne API)** : Lire (v1, clé d'un admin du lieu)

Plus un déclencheur **TiBillet Trigger** : reçoit les webhooks TiBillet et démarre le workflow, pour les réservations, les adhésions ou les deux.

- Réservation confirmée : `object`, `uuid`, `state`, `datetime`
- Adhésion confirmée : toute la fiche, dont `custom_form` (réponses au formulaire complémentaire, par libellé de question). Le webhook repart à chaque modification de l'adhésion : enregistrer par `uuid`

Les webhooks TiBillet ne sont pas signés : l'URL du déclencheur sert de secret. TiBillet attend 2 s au plus et désactive le webhook au premier échec.

## Credentials

- `TiBillet API` : **Base URL** de l'instance (ex. `https://lespass.demo-tibillet.ovh`) et **API Key**. Dans l'admin, cocher les droits des ressources utilisées (Événements, Produits, Réservations, Adhésions, Bénévolat) et, pour créditer, l'actif autorisé
- `TiBillet Scan API` (ressource Scan seulement) : clé d'un appareil de scan. Créer l'appareil dans l'admin, ouvrir dans les 5 minutes l'adresse `https://<lieu>/scan/<jeton>/pair` de son QR code d'appairage : la réponse contient `api_key` (utilisable une seule fois)

Une credential par instance (démo / prod).

## Développement local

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

Tester dans un n8n local (le plus simple) :

```bash
# dans ce dossier
npm link
# dans le dossier des custom nodes de n8n
mkdir -p ~/.n8n/custom && cd ~/.n8n/custom
npm link n8n-nodes-tibillet
# puis (re)démarrer n8n : le node "TiBillet" apparaît dans la palette
```

## Publication (quand validé)

```bash
npm publish --access public
```

Ensuite, en prod : *Settings, Community Nodes, Install* `n8n-nodes-tibillet`.
