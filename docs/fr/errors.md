# Erreurs et problèmes courants

[Documentation](README.md) | [In English](../en/errors.md)

## Choisir quoi faire après une erreur

Par défaut, le workflow s'arrête quand TiBillet refuse. Pour changer cela, ouvrir le nœud, onglet *Settings* (réglages), *On Error* (en cas d'erreur) :

<img src="../images/n8n-on-error.png" alt="Réglage On Error du nœud" width="520">

| *On Error* | Ce qui se passe |
|---|---|
| *Stop Workflow* (arrêter) | Le workflow s'arrête et affiche le message |
| *Continue* (continuer) | Le nœud suivant reçoit `error` (le message) et `statusCode` (le code, par exemple 400) |
| *Continue (using error output)* (continuer par la sortie d'erreur) | L'erreur part par une deuxième sortie, avec `error` et les données reçues par le nœud |

Le troisième choix est le plus utile : un chemin pour ce qui marche, un autre pour ce qui est refusé. L'[exemple du formulaire](examples.md#formulaire-dinscription) s'en sert pour dire aux visiteurs pourquoi leur inscription est refusée.

## Les messages

Les messages du nœud sont en anglais. Ceux qui viennent de TiBillet sont souvent en français, par exemple « Il ne reste que 32 places pour cet événement. ».

| Dans le message | Ce que ça veut dire et quoi faire |
|---|---|
| `Invalid instance URL` | Dans l'identifiant, *Base URL* doit commencer par `https://` |
| `key refused` (erreur 403) | La clé est fausse, ou il lui manque un droit. Voir [les droits](getting-started.md#2-créer-une-clé-dans-tibillet) |
| `Invalid event UUID`, `Invalid reservation UUID`... | L'UUID est vide ou mal écrit. Souvent, le nœud précédent n'a pas donné le champ attendu |
| `Invalid price` | Écrire un nombre, par exemple 5 ou 7.50 |
| `An action must have a parent event` | Une action a besoin d'un parent : remplir *Parent Event (UUID)*, ou choisir un autre *Type* |
| `The rate could not be created` | Le tarif n'a pas pu être créé, la raison est entre parenthèses. L'événement a été supprimé, sauf si le message demande de le supprimer à la main |
| `TiBillet refused the deletion` | L'événement a sans doute une réservation. Utiliser *Unpublish (Cancel)* |
| `No field to update` | Ajouter au moins un champ dans *Update Fields* |
| `Custom form: invalid JSON` | Vérifier les guillemets et les virgules de *Custom Form (JSON)* |
| `End is required for a slot with times` | Remplir *End*, ou activer *Full Day* |
| `Start is required to change the times of a slot` | Ajouter *Start* dans *Update Fields* |
| `Idempotency Key is required` | Remplir *Idempotency Key*, par exemple avec l'UUID de l'inscription |
| `No ticket of reservation` | Cette réservation n'a pas de billet dans cet événement |
| `This TiBillet instance cannot create webhooks` | TiBillet ne sait pas encore le faire. Voir [À la main, sans identifiant](trigger.md#à-la-main-sans-identifiant) |
| `not found`, `No Reservation matches the given query`... (erreur 404) | L'objet n'existe pas dans ce lieu. Vérifier l'UUID et *Base URL* |
| `TiBillet returned error 500` | TiBillet a un problème, ou refuse sans dire pourquoi. Réessayer, puis demander à la personne qui gère TiBillet |

## Problèmes courants

**La réservation reste en attente.** Le tarif est payant. Si la personne a payé sur place, remplir *Already Paid (On Site)*.

**Le tarif est refusé, alors que l'UUID semble bon.** C'est sans doute l'UUID du produit. Celui du tarif est dans `offers`, avec *Product (Rate)*, *Get*.

**Une réponse au formulaire complémentaire manque dans TiBillet.** La clé ne correspond pas à la question. Voir [Formulaire complémentaire](operations.md#formulaire-complémentaire).

**L'événement s'affiche comme un chantier.** Choisir un *Type* en le créant.

**L'heure est décalée de quelques heures.** Une heure sans fuseau horaire est lue à l'heure du lieu. Si les données sont dans un autre fuseau, l'ajouter à la fin, par exemple `2027-01-22T19:30:00+04:00`.

**Le déclencheur ne se lance plus.** TiBillet a désactivé le webhook après un échec. Voir [Plus rien n'arrive](trigger.md#plus-rien-narrive).

**TiBillet affiche une page d'erreur quand on crée une clé.** Une autre clé porte déjà ce nom. En choisir un nouveau.

**n8n 3 refuse d'installer le nœud.** Ajouter `N8N_UNVERIFIED_PACKAGES_ENABLED=true` aux variables du serveur.

## Demander de l'aide

Ouvrir une [issue](https://github.com/glungtung/n8n-nodes-tibillet/issues), en français ou en anglais, avec la version du nœud, la version de n8n, l'opération et le message. Ne jamais y coller une clé, ni les données personnelles des membres.
