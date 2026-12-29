# Déclencheur

[Documentation](README.md) | [In English](../en/trigger.md)

Le nœud *TiBillet Trigger* lance un workflow quand TiBillet confirme une réservation ou une adhésion. Dans *Events*, choisir *Reservations* (réservations), *Memberships* (adhésions) ou *Reservations and Memberships* (les deux).

![Nœud TiBillet Trigger, avec l'adresse de production](../images/n8n-trigger.png)

Il y a deux façons de le relier à TiBillet.

## Automatique, avec un identifiant

1. Sur la clé TiBillet, activer *Webhooks*, plus *Réservations* ou *Adhésions*
2. Choisir l'identifiant *TiBillet API* dans le déclencheur
3. Cliquer sur *Publish* (publier)

Le nœud crée les webhooks dans TiBillet quand le workflow est publié, et les supprime quand il est dépublié. Il n'y a rien à copier.

Il faut que TiBillet ait le droit *Webhooks* sur ses clés. S'il ne l'a pas, ou si n8n affiche « This TiBillet instance cannot create webhooks through the API yet », faire à la main.

## À la main, sans identifiant

1. Laisser l'identifiant du déclencheur vide, et cliquer sur *Publish* (publier). Le faire en premier : TiBillet désactive un webhook qui n'a pas de réponse
2. Dans le déclencheur, ouvrir *Webhook URLs* et copier l'adresse *Production URL*
3. Dans l'admin TiBillet, ouvrir *Paramètres*, puis l'onglet *Webhooks*, et ajouter un webhook
4. Coller l'adresse dans *URL de destination* (1), choisir l'*Évènement* (2) et activer *Actif* (3)

![Formulaire d'un webhook dans l'admin TiBillet](../images/fr/tibillet-webhook.png)

Pour recevoir les réservations et les adhésions, ajouter deux webhooks avec la même adresse, un par évènement.

## Ce que le workflow reçoit

| *Évènement* dans TiBillet | Ce qui arrive |
|---|---|
| *Réservation confirmée* | `object`, `uuid`, `state` et `datetime` |
| *Abonnement confirmé* | Toute l'adhésion : `uuid`, `email`, `first_name`, `last_name`, `product_name`, `price_name`, `contribution_value`, `deadline`, `custom_form`... |

`object` vaut `reservation` ou `membership`. Avec *Reservations and Memberships*, il sert à séparer les deux.

Une réservation arrive comme ceci :

```json
{
  "object": "reservation",
  "uuid": "66666666-6666-6666-6666-666666666666",
  "state": "V",
  "datetime": "2027-01-10 17:05:12.482913+00:00"
}
```

`state` vaut `V` (confirmée), `FA` (gratuite, adresse e-mail vérifiée) ou `P` (payée). `datetime` est l'heure de la réservation, pas celle de l'événement.

Pour le nom de l'événement, l'adresse e-mail ou le nombre de places, ajouter un nœud *TiBillet* : *Reservation*, *Get*, avec `{{ $json.uuid }}` dans *UUID*. Le [deuxième exemple](examples.md#détails-de-chaque-réservation) le fait.

## À savoir

- La même réservation ou adhésion peut arriver plusieurs fois, par exemple quand elle change. L'enregistrer par `uuid` : modifier la ligne si elle existe, au lieu d'en ajouter une
- TiBillet attend 2 secondes au plus, et désactive le webhook au premier échec, par exemple si n8n est arrêté
- Les webhooks ne sont pas signés : toute personne qui connaît l'adresse du déclencheur peut l'appeler. Ne pas la diffuser
- Une réservation ajoutée dans l'admin TiBillet, ou vendue à la caisse, n'envoie pas de webhook
- Pour l'instant, TiBillet peut perdre le webhook d'une réservation, voir l'[issue 555](https://github.com/TiBillet/Lespass/issues/555). Pour ne rien manquer, lancer aussi chaque jour un workflow avec *Reservation*, *Get Many*

## Plus rien n'arrive

Dans l'admin TiBillet, *Paramètres*, onglet *Webhooks*, regarder *Actif* et *Dernière réponse*. Si le webhook est désactivé :

- Avec un identifiant, dépublier le workflow, puis le publier de nouveau
- À la main, activer de nouveau *Actif*
