# Opérations

[Documentation](README.md) | [In English](../en/operations.md)

Dans le nœud *TiBillet*, choisir *Resource* (sur quoi on agit), puis *Operation* (ce qu'on fait).

- [Event : événement](#event--événement)
- [Product (Rate) : produit et tarif](#product-rate--produit-et-tarif)
- [Reservation : réservation](#reservation--réservation)
- [Membership : adhésion](#membership--adhésion)
- [Bénévolat](#bénévolat) : tâches, plannings, créneaux et inscriptions
- [Wallet : portefeuille](#wallet--portefeuille)
- [Ticket (Legacy API) : billet, ancienne API](#ticket-legacy-api--billet-ancienne-api)
- *Scan (Access Control)* : voir la page [Contrôle d'accès](access-control.md)

Les opérations les plus courantes : *Create* (créer), *Get* (lire), *Get Many* (lister), *Update* (modifier), *Delete* (supprimer).

À savoir :

- Une étoile (*) signale un champ obligatoire
- Un champ accepte une valeur fixe ou une expression, par exemple `{{ $json.email }}`
- Le nœud agit une fois par élément reçu. *Get Many* donne un élément par résultat
- Dans les réponses de TiBillet, `identifier` est l'UUID à utiliser dans les nœuds suivants
- Une heure sans fuseau horaire est lue à l'heure du lieu

## Event : événement

Droit de la clé : *Évènements*, plus *Produits* pour *Registration Price*, *Shared Rate to Link (Product UUID)* et *Link Product*.

| Opération | Ce qu'elle fait |
|---|---|
| *Create* | Crée un événement et le publie |
| *Get* | Lit un événement, même non publié |
| *Get Many* | Liste les événements publiés |
| *Update* | Modifie seulement les champs ajoutés |
| *Unpublish (Cancel)* | Dépublie ou annule : l'événement est caché, rien n'est supprimé |
| *Republish* | Republie l'événement |
| *Link Product* | Propose un produit (tarif) existant sur l'événement |
| *Delete* | Supprime l'événement et ses actions. TiBillet refuse s'il y a une réservation, même annulée : utiliser *Unpublish (Cancel)* |

### Créer un événement

| Champ | En français | Quoi mettre |
|---|---|---|
| *Name* (*) | Nom | Le nom de l'événement |
| *Start Date* (*) | Date de début | Date et heure |
| *Registration Price* | Prix d'inscription | Vide : pas d'inscription. `0.00` : inscription gratuite. Plus de 0 : inscription payante, sur le site TiBillet |
| *Shared Rate to Link (Product UUID)* | Tarif partagé à lier | L'UUID d'un produit existant, pour réutiliser son tarif au lieu d'en créer un. Il passe avant *Registration Price* |

Dans *Additional Fields* (champs additionnels) :

| Champ | En français | Quoi mettre |
|---|---|---|
| *Description* | Description | Le texte complet |
| *End Date* | Date de fin | Date et heure |
| *Keywords* | Mots-clés | Des étiquettes séparées par des virgules |
| *Maximum Capacity* | Jauge maximale | Le nombre de places. Sans lui, TiBillet met 50 |
| *Parent Event (UUID)* | Événement parent | L'événement auquel cette action est rattachée |
| *Private* | Privé | À activer pour ne pas montrer l'événement dans l'agenda des autres lieux |
| *Short Description* | Description courte | Le résumé affiché sur la carte de l'événement, 250 caractères au plus |
| *Type* | Type | *Catering* (restauration), *Concert*, *Conference* (conférence), *Festival*, *Meeting* (réunion), *Workcamp* (chantier) ou *Action (Volunteering, With Parent)* (action de bénévolat, avec un parent). Sans lui, TiBillet classe l'événement en chantier |
| *Unpublished* | Non publié | À activer pour préparer l'événement sans le montrer |

Une action a besoin d'un événement parent. Et un événement qui a un parent devient toujours une action, quel que soit son type.

Si le tarif ne peut pas être créé, le nœud supprime l'événement, pour pouvoir recommencer de zéro.

Ce qui sort (en raccourci) :

```json
{
  "identifier": "11111111-1111-1111-1111-111111111111",
  "name": "Jam session",
  "startDate": "2027-01-22T19:30:00+01:00",
  "endDate": "2027-01-22T22:30:00+01:00",
  "url": "https://my-venue.example.org/event/jam-session-270122-1930-11111111/",
  "maximumAttendeeCapacity": 40,
  "eventStatus": "https://schema.org/EventScheduled",
  "tarif_uuid": "22222222-2222-2222-2222-222222222222"
}
```

`tarif_uuid` est l'UUID du tarif, à mettre dans *Rate (UUID)* pour créer une réservation.

### Lister les événements

Sans filtre, *Get Many* donne aussi les événements passés. Dans *Filters* (filtres) :

| Champ | En français | Quoi mettre |
|---|---|---|
| *Upcoming Only* | À venir seulement | Garde les événements qui commencent à partir d'hier, et ceux encore en cours |
| *Within the Next N Days* | Dans les N prochains jours | Pareil, jusqu'à N jours. Il passe avant *Upcoming Only* |
| *Search Text* | Texte recherché | Un texte à trouver dans le nom ou les descriptions |

### Modifier, cacher ou supprimer un événement

| Champ | En français | Quoi mettre |
|---|---|---|
| *UUID* (*) | UUID | L'`identifier` de l'événement. Son slug (la fin de son adresse web) marche aussi, sauf pour *Delete* et *Link Product* |
| *Product (UUID)* (*) | Produit | Pour *Link Product* : l'UUID du produit à proposer. La réponse contient `tarif_uuid` |

*Update* modifie seulement ce qu'on ajoute dans *Update Fields* (champs à modifier) :

| Champ | En français | Quoi mettre |
|---|---|---|
| *Name* | Nom | Il change aussi l'adresse web de l'événement |
| *Start Date*, *End Date* | Dates de début et de fin | Date et heure |
| *Description*, *Short Description* | Descriptions | Les nouveaux textes |
| *Keywords* | Mots-clés | Remplace toutes les étiquettes de l'événement |
| *Maximum Capacity* | Jauge maximale | Le nombre de places |
| *Status* | Statut | *Scheduled (Published)* (programmé, publié) ou *Cancelled (Unpublished)* (annulé, dépublié) |

## Product (Rate) : produit et tarif

Droit de la clé : *Produits*.

Un produit porte un ou plusieurs tarifs. *Get* et *Get Many* les donnent dans `offers` : l'`identifier` d'une offre est l'UUID du tarif, nécessaire pour une réservation ou une adhésion.

| Opération | Ce qu'elle fait |
|---|---|
| *Create* | Crée un produit avec un tarif, lié à un événement |
| *Get* | Lit un produit, avec son *UUID* |
| *Get Many* | Liste les produits publiés, adhésions comprises |

### Créer un tarif

| Champ | En français | Quoi mettre |
|---|---|---|
| *Name* (*) | Nom | Le nom du produit, en général celui de l'événement |
| *Linked Event (UUID)* (*) | Événement lié | L'événement ou l'action qui propose ce tarif |
| *Price* | Prix | `0.00` pour une inscription gratuite, 9999.99 au plus |
| *Currency* | Devise | `EUR` par défaut |
| *Rate Name* | Nom du tarif | Le nom vu par les gens qui réservent, `Inscription` par défaut |

Ce que donne *Get* (en raccourci) :

```json
{
  "identifier": "33333333-3333-3333-3333-333333333333",
  "name": "Adhésion",
  "offers": [
    { "identifier": "44444444-4444-4444-4444-444444444444", "name": "Annuelle", "price": "30.00" },
    { "identifier": "55555555-5555-5555-5555-555555555555", "name": "Mensuelle", "price": "3.00" }
  ]
}
```

## Reservation : réservation

Droit de la clé : *Réservations*.

| Opération | Ce qu'elle fait |
|---|---|
| *Create* | Réserve une ou plusieurs places. TiBillet envoie les billets par e-mail une fois la réservation confirmée |
| *Get* | Lit une réservation, avec son *UUID* |
| *Get Many* | Liste les réservations, la plus récente d'abord. Remplir *Event (UUID)* pour garder un seul événement |

![Création d'une réservation, avec le tarif et l'événement du nœud précédent](../images/n8n-reservation-create.png)

### Créer une réservation

| Champ | En français | Quoi mettre |
|---|---|---|
| *Email* (*) | E-mail | L'adresse de la personne qui réserve |
| *Rate (UUID)* (*) | Tarif | L'UUID du tarif, pas celui du produit. C'est `tarif_uuid` quand on crée un événement, ou `offers` avec *Product (Rate)*, *Get* |
| *Event (UUID)* | Événement | L'événement à réserver. S'il est vide, TiBillet le trouve d'après le tarif, à condition qu'un seul événement à venir propose ce tarif |
| *Quantity* | Quantité | Le nombre de places, 1 par défaut |

Dans *Additional Fields* (champs additionnels) :

| Champ | En français | Quoi mettre |
|---|---|---|
| *Already Paid (On Site)* | Déjà payé (sur place) | Pour un tarif payant réglé hors de TiBillet : *Cash* (espèces) ou *Bank Card* (carte bancaire). La réservation est confirmée tout de suite |
| *Custom Form (JSON)* | Formulaire complémentaire | Les réponses aux questions du produit, voir [Formulaire complémentaire](#formulaire-complémentaire) |

Pour un tarif payant sans *Already Paid (On Site)*, la réservation reste en attente, et TiBillet ne donne pas de lien de paiement.

Ce qui sort (en raccourci) :

```json
{
  "identifier": "66666666-6666-6666-6666-666666666666",
  "reservationFor": { "identifier": "11111111-1111-1111-1111-111111111111", "name": "Jam session" },
  "underName": { "email": "alex@example.org", "givenName": null, "familyName": null },
  "reservationStatus": "https://schema.org/ReservationConfirmed",
  "reservedTicket": [{ "identifier": "22222222-2222-2222-2222-222222222222", "ticketQuantity": 2 }],
  "totalPrice": "0.00",
  "priceCurrency": "EUR"
}
```

`reservationStatus` se termine par `ReservationConfirmed` (confirmée), `ReservationPending` (en attente) ou `ReservationCancelled` (annulée).

### Formulaire complémentaire

Si le produit pose des questions (taille de t-shirt, régime alimentaire...), donner les réponses dans *Custom Form (JSON)*. C'est pareil pour une réservation et pour une adhésion :

```json
{
  "taille-de-t-shirt": "M",
  "vegetarien": true
}
```

- La clé est la question en minuscules, sans accents ni ponctuation, avec des tirets à la place des espaces : « Taille de t-shirt » devient `taille-de-t-shirt`. Elle fait 64 caractères au plus
- Répondre `true` (oui) ou `false` (non) à une question oui / non
- Donner une seule réponse à une question à choix multiples
- TiBillet ignore une clé qu'il ne connaît pas, sans le dire. Vérifier les premières réponses dans l'admin
- TiBillet refuse si une question obligatoire n'a pas de réponse

## Membership : adhésion

Droit de la clé : *Adhésions*.

| Opération | Ce qu'elle fait |
|---|---|
| *Create (Free)* | Enregistre une adhésion comme offerte, même sur un tarif payant : le paiement se fait hors de TiBillet. TiBillet envoie un e-mail à l'adhérent |
| *Get* | Lit une adhésion, avec son *UUID*. Les réponses au formulaire complémentaire n'y sont pas : elles arrivent par le [déclencheur](trigger.md), dans `custom_form` |

### Créer une adhésion

| Champ | En français | Quoi mettre |
|---|---|---|
| *Email* (*) | E-mail | L'adresse de l'adhérent |
| *Membership Rate (UUID)* (*) | Tarif d'adhésion | L'UUID du tarif. Il est dans `offers` avec *Product (Rate)*, *Get Many* |

Dans *Additional Fields* (champs additionnels) :

| Champ | En français | Quoi mettre |
|---|---|---|
| *Custom Amount* | Montant libre | Le montant choisi par la personne, pour un tarif à prix libre |
| *Custom Form (JSON)* | Formulaire complémentaire | Les réponses aux questions du produit, voir [Formulaire complémentaire](#formulaire-complémentaire) |
| *First Name* | Prénom | S'il est vide, TiBillet écrit « API » |
| *Last Name* | Nom | S'il est vide, TiBillet écrit « Member » |
| *Valid Until* | Valable jusqu'au | Remplace la date de fin calculée par TiBillet |

## Bénévolat

Droit de la clé : *Bénévolat*.

| Ressource | Ce que c'est | Opérations |
|---|---|---|
| *Volunteer Task* | Une tâche, par exemple « Accueil » | *Create*, *Get*, *Get Many*, *Update*, *Delete* |
| *Volunteer Schedule* | Un planning : une page publique qui regroupe des créneaux | *Create*, *Get*, *Get Many*, *Update*, *Delete* |
| *Volunteer Slot* | Un créneau : une tâche, à une date, avec un nombre de bénévoles | *Create*, *Get*, *Get Many*, *Update*, *Delete* |
| *Volunteer Registration* | L'inscription d'un bénévole sur un créneau | *Create*, *Get*, *Get Many*, *Delete* |

Un créneau a besoin d'une tâche et d'un planning : créer ces deux-là d'abord.

*Get*, *Update* et *Delete* demandent l'*UUID* de l'objet. Pour un planning, son slug marche aussi. *Update* modifie seulement ce qu'on ajoute dans *Update Fields* (champs à modifier).

### Volunteer Task : tâche

| Champ | En français | Quoi mettre |
|---|---|---|
| *Name* (*) | Nom | Une seule ligne, qui sert aussi d'objet aux e-mails |
| *Description* | Description | Ce que les bénévoles doivent savoir |

Une tâche encore utilisée par un créneau ne peut pas être supprimée (erreur 409).

### Volunteer Schedule : planning

| Champ | En français | Quoi mettre |
|---|---|---|
| *Name* (*) | Nom | Le titre de la page |
| *Slug* (*) | Slug | La fin de son adresse web, en minuscules, chiffres et tirets |
| *Description* | Description | Dans *Additional Fields* : le texte de la page |
| *Published* | Publié | Dans *Additional Fields* : à activer pour que les bénévoles voient le planning et s'inscrivent |
| *Cancellation Deadline (Hours)* | Délai de désinscription (heures) | Dans *Additional Fields* : un bénévole ne peut plus annuler moins de N heures avant le créneau |

*Delete* supprime aussi les créneaux et les inscriptions du planning, sans prévenir les bénévoles.

### Volunteer Slot : créneau

| Champ | En français | Quoi mettre |
|---|---|---|
| *Schedule (UUID)* (*) | Planning | Le planning qui affiche le créneau. Il ne peut plus changer ensuite |
| *Task (UUID)* (*) | Tâche | Ce qu'il y a à faire |
| *Full Day* | Journée entière | À activer pour toute la journée : seule la date de *Start* compte |
| *Start* (*) | Début | Date et heure |
| *End* | Fin | Date et heure, moins de 24 heures après le début. Inutile pour une journée entière |
| *Volunteers Needed* | Bénévoles souhaités | Le nombre de bénévoles, 1 par défaut |

Pour changer les heures avec *Update*, toujours donner *Start*, et aussi *End* si ce n'est pas une journée entière.

*Get Many* accepte ces filtres (*Filters*) : *Schedule (UUID)*, *Task (UUID)*, *From* (à partir du) et *To* (jusqu'au).

### Volunteer Registration : inscription

| Champ | En français | Quoi mettre |
|---|---|---|
| *Slot (UUID)* (*) | Créneau | Un créneau à venir, dans un planning publié |
| *Email* (*) | E-mail | L'adresse du bénévole |
| *First Name*, *Last Name* | Prénom, nom | Obligatoires si TiBillet ne connaît pas encore le nom de cette personne |

- TiBillet envoie un e-mail de confirmation au bénévole
- Si la personne est déjà inscrite sur ce créneau, la réponse est l'inscription existante
- *Get Many* accepte ces filtres (*Filters*) : *Slot (UUID)* et *Schedule (UUID)*

## Wallet : portefeuille

Droit de la clé : *Recharge de portefeuille (actif)*, avec l'actif à créditer.

*Refill* (recharger) ajoute une monnaie cadeau, une monnaie temps ou des points de fidélité au portefeuille d'une personne. Jamais des euros.

| Champ | En français | Quoi mettre |
|---|---|---|
| *Email* (*) | E-mail | L'adresse de la personne |
| *Asset (UUID)* (*) | Actif | L'actif choisi sur la clé |
| *Amount* (*) | Montant | Un nombre entier, en centièmes : `100` ajoute 1,00 au portefeuille. 10000 au plus, donc 100,00 à la fois |
| *Idempotency Key* (*) | Clé d'unicité | Un texte unique pour cette recharge, par exemple l'UUID de l'inscription |

Si le workflow tourne deux fois avec la même *Idempotency Key*, la personne n'est créditée qu'une fois, et `alreadyCredited` vaut `true` la deuxième fois.

## Ticket (Legacy API) : billet, ancienne API

Droit de la clé : *Billets*, et la clé doit être celle d'un admin du lieu.

*Get (V1, Admin Key)* lit un billet avec son *UUID*. Pour lister ou valider des billets, utiliser plutôt le [contrôle d'accès](access-control.md).
