# TiBillet pour n8n : documentation

[English documentation](../en/README.md)

> Cette documentation décrit la version 0.10, pas encore publiée. La version 0.9.3, celle qu'on installe aujourd'hui, a ses libellés en français et ne crée pas ses webhooks toute seule.

[TiBillet](https://tibillet.org) gère les événements, les billets, les adhésions et les monnaies locales d'un lieu. [n8n](https://n8n.io) fait travailler des applications ensemble, sans écrire de code. Ce nœud relie les deux.

Quelques exemples :

- Publier ses événements depuis un tableur
- Enregistrer chaque réservation dans un tableur, ou l'annoncer dans une discussion
- Prendre des inscriptions avec son propre formulaire
- Enregistrer les adhésions payées hors de TiBillet
- Remplir un planning de bénévolat
- Contrôler les billets à l'entrée

## Les pages

1. [Démarrer](getting-started.md) : installer le nœud, créer une clé, créer un premier événement
2. [Opérations](operations.md) : toutes les ressources, les opérations et les champs
3. [Déclencheur](trigger.md) : lancer un workflow quand quelqu'un réserve ou adhère
4. [Contrôle d'accès](access-control.md) : lister, chercher et valider des billets
5. [Erreurs et problèmes courants](errors.md) : ce que disent les messages et quoi faire
6. [Exemples](examples.md) : trois workflows prêts à importer
7. [Nouveautés](changelog.md) : ce qui change à chaque version

## Les mots à connaître

| Mot | Ce que ça veut dire |
|---|---|
| Lieu | L'endroit qui utilise TiBillet. Chaque lieu a son adresse et ses clés |
| Événement | Une date dans l'agenda du lieu |
| Action | Un temps de bénévolat rattaché à un événement parent |
| Produit | Ce que les gens peuvent prendre : une inscription, un billet, une adhésion |
| Tarif | Un prix d'un produit. Un produit peut avoir plusieurs tarifs, et on réserve un tarif |
| UUID | L'identifiant d'un objet dans TiBillet, par exemple `11111111-1111-1111-1111-111111111111` |
| Webhook | Un message que TiBillet envoie tout seul quand il se passe quelque chose |

Cette documentation vaut à partir de la version 0.10 du nœud. Les mots *en italique* sont ceux affichés à l'écran. Le nœud est en anglais, comme n8n le demande pour sa [vérification officielle](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines). Chaque champ est donc donné en anglais, avec sa traduction.
