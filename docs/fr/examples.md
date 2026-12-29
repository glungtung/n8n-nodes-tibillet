# Exemples

[Documentation](README.md) | [In English](../en/examples.md)

Trois workflows prêts à l'emploi. Ils ne contiennent aucune clé. Leurs textes sont en anglais, on peut les traduire après l'import.

Pour en importer un :

1. Ouvrir son fichier ci-dessous et cliquer sur *Download raw file* (télécharger) dans GitHub
2. Dans n8n, créer un workflow, ouvrir le menu *...* en haut à droite, puis importer le fichier
3. Choisir l'identifiant dans chaque nœud TiBillet

## Liste des événements à venir

Fichier : [upcoming-events.json](../examples/upcoming-events.json). Droit de la clé : *Évènements*.

![Workflow qui liste les événements à venir](../images/example-upcoming-events.png)

Il lit les événements à venir et garde leur nom, leur date, leur lieu et leur adresse web. Ajouter un nœud à la fin pour les envoyer par e-mail, ou pour les mettre sur un site ou dans une discussion. Pour le lancer chaque semaine, remplacer *Start* par un *Schedule Trigger* (déclencheur à heure fixe).

## Détails de chaque réservation

Fichier : [reservation-details.json](../examples/reservation-details.json). Droits de la clé : *Webhooks* et *Réservations*.

![Workflow qui lit les détails de chaque réservation](../images/example-reservation-details.png)

Il se lance à chaque réservation, lit ses détails, et garde l'événement, l'adresse e-mail, le nombre de places, le total et le statut. Ajouter son tableur ou sa base de données à la fin, et enregistrer par `uuid` : modifier la ligne si elle existe, car la même réservation peut arriver plusieurs fois.

Si TiBillet n'a pas le droit *Webhooks*, retirer l'identifiant du déclencheur et suivre [À la main, sans identifiant](trigger.md#à-la-main-sans-identifiant).

## Formulaire d'inscription

Fichier : [registration-form.json](../examples/registration-form.json). Droit de la clé : *Réservations*.

![Workflow avec un formulaire, une réservation et deux pages finales](../images/example-registration-form.png)

Un visiteur remplit un formulaire, et TiBillet réserve les places. Si TiBillet refuse, par exemple parce que l'événement est complet, le visiteur voit la raison :

![Le formulaire, la page après une inscription, et la page après un refus](../images/example-form-pages.png)

1. Dans *Create the reservation*, remplir *Rate (UUID)* avec un tarif gratuit
2. Cliquer sur *Execute workflow* (lancer le workflow) pour essayer le formulaire
3. Cliquer sur *Publish* (publier), puis partager l'adresse *Production URL* du formulaire

Cela marche grâce à *Continue (using error output)*, voir [Erreurs et problèmes courants](errors.md#choisir-quoi-faire-après-une-erreur).
