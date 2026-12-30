# Nouveautés

[Documentation](README.md) | [In English](../../CHANGELOG.md)

Les dates sont celles de la publication sur [npm](https://www.npmjs.com/package/n8n-nodes-tibillet?activeTab=versions).

## 0.10.0 (pas encore publiée)

Les workflows enregistrés continuent de marcher : les textes à l'écran changent, pas les valeurs derrière.

### Ajouté

- Déclencheur : avec un identifiant `TiBillet API`, le nœud crée ses webhooks quand le workflow est publié, et les supprime quand il est dépublié. TiBillet doit avoir le droit *Webhooks* sur ses clés API. Sans identifiant, rien ne change : copier l'adresse du déclencheur dans l'admin TiBillet
- Documentation complète en anglais et en français, avec des captures d'écran et trois workflows d'exemple. Le lien *Docs* de chaque nœud ouvre sa page

### Modifié

- Le nœud, ses messages d'erreur et son README sont en anglais, comme n8n le demande pour vérifier un nœud
- Le code est passé de GitLab à GitHub, qui publie sur npm avec une preuve de provenance

### Corrigé

- Avec le réglage *Continue (using error output)* (continuer, par la sortie d'erreur), un refus de TiBillet partait vers la sortie normale. Il part maintenant vers la sortie d'erreur
- Portefeuille : l'aide dit que le montant est en centièmes (100 ajoute 1,00) et que les points de fidélité sont acceptés

## 0.9.3 (28/12/2026)

- La clé API est testée quand on enregistre l'identifiant `TiBillet API`. Le test des deux clés (API et scan) passe toujours par `https://`

## 0.9.2 (24/12/2026)

- Une adresse en `http://` est refusée avant tout envoi, car chaque requête contient la clé API

## 0.9.1 (17/12/2026)

- README : la partie développement a sa propre page

## 0.9.0 (17/12/2026)

- Nouvelles ressources : adhésion, scan (contrôle d'accès, avec son propre identifiant) et bénévolat
- Événement : filtres dans la liste, dépublier, republier, lier un produit, supprimer avec ses actions
- Déclencheur : choix entre les réservations et les adhésions
- Portefeuille : la clé d'unicité est obligatoire, pour ne jamais faire deux fois la même recharge

## 0.8.0 (08/07/2026)

- Événement : la création peut utiliser le tarif d'un produit existant au lieu d'en créer un

## 0.5.0 à 0.7.1 (18/06/2026 et 19/06/2026)

- Événement : la création peut ajouter un tarif, gratuit ou payant, dans la même étape
- Nouvelles opérations : créer un produit, créer une réservation
- Les erreurs montrent le message de TiBillet et le code HTTP

## 0.1.0 à 0.4.0 (16/06/2026)

- Premières versions : événements, réservations, billets, portefeuilles, puis le nœud TiBillet Trigger
