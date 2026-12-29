# Contrôle d'accès

[Documentation](README.md) | [In English](../en/access-control.md)

La ressource *Scan (Access Control)* liste, cherche et valide des billets, comme l'application de scan de TiBillet. Elle utilise sa propre clé : celle d'un appareil de scan.

## 1. Créer un appareil de scan

Dans l'admin TiBillet, ouvrir *Agenda et Billetterie*, puis *Application de Scan*, et ajouter un appareil. Écrire son nom dans *Nom de l'application*, par exemple « n8n », puis cliquer sur *Enregistrer et continuer les modifications* : son *Code d'appairage* apparaît.

![Appareil de scan dans l'admin TiBillet, avec son QR code d'appairage](../images/fr/tibillet-scan-device.png)

## 2. Obtenir sa clé

1. Lire le QR code avec un téléphone, ou avec n'importe quel lecteur de QR code. Il contient une adresse comme `https://my-venue.example.org/scan/TOKEN/pair`
2. Ouvrir cette adresse dans un navigateur dans les 5 minutes. Elle ne marche qu'une fois
3. La page affiche un petit texte avec `api_key` : c'est la clé

Si les 5 minutes sont passées, recharger la page de l'appareil pour avoir un nouveau code.

## 3. Donner la clé à n8n

Dans n8n, créer un identifiant (*Credential*) de type *TiBillet Scan API* :

- *Base URL* (adresse) : l'adresse du lieu, qui commence par `https://`
- *Scan API Key* (clé de scan) : la valeur de `api_key`

Pour bloquer cette clé plus tard, activer *Archivée* sur l'appareil.

## Les opérations

| Opération | Ce qu'elle fait |
|---|---|
| *Get Many Events* | Liste les événements à scanner |
| *Get Many Tickets* | Liste les billets d'un événement |
| *Search Tickets* | Cherche dans les billets d'un événement, 50 résultats au plus |
| *Validate Ticket* | Valide un billet |
| *Validate Reservation* | Valide tous les billets d'une réservation qui ne sont pas encore scannés |
| *Get Statistics* | Compte les billets valides (`valid_tickets`) et les billets scannés (`scanned_tickets`) |

| Champ | En français | Quoi mettre |
|---|---|---|
| *Event (UUID)* (*) | Événement | L'événement, pour toutes les opérations sauf *Get Many Events* |
| *Ticket (UUID)* (*) | Billet | Pour *Validate Ticket* : l'`uuid` du billet |
| *Reservation (UUID)* (*) | Réservation | Pour *Validate Reservation* : `uuid` dans le déclencheur, `identifier` dans la ressource *Reservation* |
| *Search Text* (*) | Texte recherché | Pour *Search Tickets* : nom, prénom, adresse e-mail, tarif, produit, ou début de l'UUID du billet ou de la réservation |
| *Return All* | Tout récupérer | Pour *Get Many Tickets* : à désactiver pour lire la liste page par page |

*Get Many Tickets* a aussi des *Options* :

| Champ | En français | Quoi mettre |
|---|---|---|
| *Page* | Page | La page à lire. Ignorée si *Return All* est activé |
| *Tickets per Page* | Billets par page | 40 par défaut. Ignoré si *Return All* est activé |
| *Sort By* | Trier par | *First Name* (prénom), *Last Name* (nom), *Reservation* (réservation), *Reservation Date* (date de réservation), *Status* (statut) ou *Ticket UUID* (UUID du billet) |
| *Direction* | Sens | *Ascending* (croissant) ou *Descending* (décroissant) |

## Lire la réponse

![Validation d'une réservation : la réponse de TiBillet à droite](../images/n8n-scan.png)

Un billet refusé n'est pas une erreur dans n8n : le workflow continue. Lire `success` et `code` dans la réponse, par exemple avec un nœud *If* :

| `code` | `success` | Ce que ça veut dire |
|---|---|---|
| `ticket_scanned` | `true` | Le billet est validé |
| `reservation_validated` | `true` | Les billets de la réservation sont validés. `validated_count` dit combien |
| `ticket_already_scanned` | `false` | Le billet était déjà scanné |
| `ticket_canceled` | `false` | Le billet est annulé |
| `ticket_not_valid` | `false` | Le billet n'est pas valable, par exemple pas payé |
| `nothing_to_validate` | `false` | La réservation n'a plus de billet à valider |

Un événement, un billet ou une réservation que TiBillet ne connaît pas donne une erreur, voir [Erreurs et problèmes courants](errors.md).

Le QR code signé des billets n'apparaît jamais dans n8n : le nœud le retire, car il permettrait à n'importe qui de copier un billet.
