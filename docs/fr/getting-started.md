# Démarrer

[Documentation](README.md) | [In English](../en/getting-started.md)

Il faut un lieu TiBillet dont on est admin, et un n8n où on a le droit d'installer des nœuds.

## 1. Installer le nœud

Dans n8n, ouvrir *Settings* (paramètres), puis *Community nodes* (nœuds de la communauté), et cliquer sur *Install*. Écrire `n8n-nodes-tibillet`, cocher la case, puis cliquer sur *Install*.

<img src="../images/n8n-install.png" alt="Fenêtre de n8n pour installer un nœud, avec le nom n8n-nodes-tibillet" width="600">

n8n n'a pas encore vérifié ce nœud :

- Sur n8n Cloud, on ne peut pas l'installer pour l'instant
- À partir de la version 3 de n8n, ajouter d'abord la variable `N8N_UNVERIFIED_PACKAGES_ENABLED=true` au serveur

## 2. Créer une clé dans TiBillet

Dans l'admin du lieu, ouvrir *Paramètres* (1), puis l'onglet *Clés API* (2), et cliquer sur *Ajouter Clé API* (3). Dans un TiBillet plus ancien, les clés sont dans le menu *Outils externes*.

![Admin TiBillet : Paramètres, onglet Clés API, bouton Ajouter Clé API](../images/fr/tibillet-api-keys.png)

Donner à la clé un nom qu'aucune autre clé ne porte : TiBillet affiche une page d'erreur si le nom est déjà pris. Activer ensuite seulement les droits utiles.

![Formulaire d'une clé API de TiBillet, avec les droits à activer](../images/fr/tibillet-api-key-rights.png)

| Pour utiliser | Droit à activer |
|---|---|
| *Event* (événement) | *Évènements*, plus *Produits* pour tout ce qui touche aux tarifs : *Registration Price*, *Shared Rate to Link (Product UUID)*, *Link Product* |
| *Product (Rate)* (produit, tarif) | *Produits* |
| *Reservation* (réservation) | *Réservations* |
| *Membership* (adhésion) | *Adhésions* |
| *Volunteer Task*, *Volunteer Schedule*, *Volunteer Slot*, *Volunteer Registration* (bénévolat) | *Bénévolat* |
| *Wallet* (portefeuille) | *Recharge de portefeuille (actif)* : choisir l'actif |
| *Ticket (Legacy API)* (billet, ancienne API) | *Billets*, avec la clé d'un admin du lieu |
| *TiBillet Trigger* (déclencheur) | *Webhooks*, plus *Réservations* ou *Adhésions* |
| *Scan (Access Control)* (contrôle d'accès) | Aucun. Il utilise une autre clé, voir [Contrôle d'accès](access-control.md) |

Le droit *Webhooks* est nouveau, TiBillet ne l'a peut-être pas encore. Sans lui, le déclencheur se règle autrement, voir [Déclencheur](trigger.md#à-la-main-sans-identifiant).

Cliquer sur *Enregistrer*. TiBillet n'affiche la clé qu'une seule fois : la copier tout de suite.

![La nouvelle clé, affichée une seule fois en haut de la page](../images/fr/tibillet-api-key-created.png)

Cette clé donne accès aux données du lieu. La garder dans n8n, jamais dans un document ou une discussion.

## 3. Donner la clé à n8n

Dans n8n, créer un identifiant (*Credential*) de type *TiBillet API* :

- *Base URL* (adresse) : l'adresse du lieu, qui commence par `https://`
- *API Key* (clé API) : la clé copiée juste avant

Cliquer sur *Save* (enregistrer). n8n essaie la clé et affiche *Connection tested successfully* (connexion réussie).

![Identifiant TiBillet API dans n8n, connexion réussie](../images/n8n-credential.png)

Créer un identifiant par lieu, et un autre pour le lieu d'essai s'il y en a un.

## 4. Créer un premier événement

1. Créer un workflow et choisir *Trigger manually* (lancer à la main)
2. Ajouter un nœud, chercher TiBillet et choisir *Create an event (with an optional rate)* (créer un événement)

   <img src="../images/n8n-actions.png" alt="Liste des actions de TiBillet dans n8n" width="360">

3. Choisir l'identifiant, puis remplir *Name* (nom) et *Start Date* (date de début). Pour une inscription gratuite, écrire `0.00` dans *Registration Price* (prix d'inscription)
4. Cliquer sur *Execute step* (lancer l'étape)

![Création d'un événement : les champs au milieu, la réponse de TiBillet à droite](../images/n8n-event-create.png)

L'événement est en ligne. La réponse de TiBillet, à droite, contient :

- `identifier` : l'UUID de l'événement, à utiliser dans les nœuds suivants
- `url` : sa page sur le site du lieu
- `tarif_uuid` : l'UUID de son tarif, nécessaire pour réserver

Pour supprimer cet essai, utiliser *Event*, *Delete* (supprimer), avec cet `identifier`. Pour préparer un événement sans le montrer, activer *Unpublished* (non publié) dans *Additional Fields* (champs additionnels).

## La suite

- [Toutes les opérations](operations.md)
- [Lancer un workflow à chaque réservation](trigger.md)
- [Importer un exemple tout prêt](examples.md)
