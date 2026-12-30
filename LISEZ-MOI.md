# n8n-nodes-tibillet

[English](README.md) | **Français**

Nœud n8n pour [TiBillet](https://tibillet.org), un outil libre pour les lieux. Il utilise l'API de TiBillet (Lespass) : événements et actions, tarifs, réservations, adhésions, contrôle d'accès (scan), bénévolat, et recharge des portefeuilles Fedow (monnaie cadeau, monnaie temps, points de fidélité).

**[Documentation complète, avec des captures d'écran](docs/fr/README.md)**

À partir de la version 0.10, le nœud est en anglais, comme n8n le demande pour sa [vérification officielle](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines). La documentation en français donne chaque mot affiché à l'écran avec sa traduction.

![Création d'un événement dans n8n, avec la réponse de TiBillet](docs/images/n8n-event-create.png)

## Installation

Dans n8n : *Settings* (paramètres), *Community nodes* (nœuds de la communauté), *Install* (installer), puis le nom du paquet, `n8n-nodes-tibillet`. Voir [Démarrer](docs/fr/getting-started.md).

## Opérations

- **Événement** (*Event*) : créer (avec un tarif si besoin, l'événement est supprimé si le tarif échoue), lister (à venir, dans les N prochains jours, par recherche), lire, modifier, dépublier (annuler), republier, lier un produit, supprimer (avec ses actions, TiBillet refuse s'il y a une réservation)
- **Produit, tarif** (*Product (Rate)*) : créer (gratuit ou payant), lister, lire
- **Réservation** (*Reservation*) : créer (formulaire complémentaire, paiement sur place, pas de lien de paiement en ligne), lire, lister (par événement)
- **Adhésion** (*Membership*) : créer (offerte, avec formulaire complémentaire), lire
- **Contrôle d'accès** (*Scan (Access Control)*) : lister les événements, lister les billets, chercher des billets, valider un billet, valider une réservation (tous ses billets), compter les billets valides et scannés
- **Bénévolat** (*Volunteer Task*, *Volunteer Schedule*, *Volunteer Slot*, *Volunteer Registration*) : tâches, plannings, créneaux (lister, lire, créer, modifier, supprimer) et inscriptions (lister, lire, créer, supprimer)
- **Portefeuille** (*Wallet*) : recharger (jamais deux fois avec la même clé d'unicité)
- **Billet, ancienne API** (*Ticket (Legacy API)*) : lire (v1, avec la clé d'un admin du lieu)

Le nœud **TiBillet Trigger** (déclencheur) lance un workflow à chaque réservation ou adhésion confirmée.

Tous les champs sont décrits dans [Opérations](docs/fr/operations.md), [Déclencheur](docs/fr/trigger.md) et [Contrôle d'accès](docs/fr/access-control.md).

## Identifiants

- `TiBillet API` : *Base URL*, l'adresse du lieu, qui commence par `https://`, et *API Key*, la clé créée dans l'admin TiBillet avec [les droits utiles](docs/fr/getting-started.md#2-créer-une-clé-dans-tibillet)
- `TiBillet Scan API` (contrôle d'accès seulement) : la clé d'[un appareil de scan](docs/fr/access-control.md)

## Compatibilité

Essayé avec n8n 2.19.2. Le déclencheur crée ses webhooks tout seul si TiBillet a le droit *Webhooks* sur ses clés API. Sinon, copier son adresse de production dans l'admin TiBillet.

## Utilisation

[Trois workflows d'exemple](docs/fr/examples.md) sont prêts à importer : lister les événements à venir, lire les détails de chaque réservation, et un formulaire d'inscription. Si quelque chose échoue, voir [Erreurs et problèmes courants](docs/fr/errors.md).

## Ressources

- [Référence de l'API TiBillet](https://github.com/TiBillet/Lespass/blob/main/api_v2/README.md)
- [Installer un nœud de la communauté dans n8n](https://docs.n8n.io/integrations/community-nodes/installation/) (en anglais)
- [Nouveautés de chaque version](docs/fr/changelog.md)
- [Compiler, tester et publier ce nœud](DEVELOPMENT.md) (en anglais)
