# 🥊 Iron Ring

Jeu de boxe 3D en vue à la première personne, jouable en solo contre une IA ou en duel en ligne avec chat vocal. Disponible sur le web et en application mobile.

**Démo :** [boxing.pahae.online](https://boxing.pahae.online)

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-0.169-000000?logo=threedotjs)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)
![Flutter](https://img.shields.io/badge/Flutter-Android%20%7C%20iOS-02569B?logo=flutter)

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Stack technique](#stack-technique)
- [Installation](#installation)
- [Application mobile](#application-mobile)
- [Commandes](#commandes)
- [Règles du combat](#règles-du-combat)
- [Déploiement](#déploiement)
- [Structure du projet](#structure-du-projet)

## Fonctionnalités

- **Solo** contre une IA avec trois niveaux de difficulté
- **Multijoueur en ligne** : parties privées rejointes par un code à 5 caractères, avec revanche
- **Chat vocal** pair à pair (WebRTC), avec coupure du micro et du son adverse
- **Comptes joueurs** avec mots de passe hachés (scrypt)
- **Mobile** : mode paysage, joystick et boutons tactiles
- **Réglages** : sensibilité, volume, qualité graphique, ombres, difficulté

## Stack technique

| Partie | Technologies |
|---|---|
| Client web | React, Three.js, Tailwind CSS, Vite |
| Serveur | Node.js, WebSocket (`ws`), stockage JSON |
| Voix | WebRTC, signalisation via WebSocket |
| Mobile | Flutter (WebView et contrôles natifs) |

## Installation

Prérequis : Node.js 18 ou supérieur.

```bash
git clone <url-du-depot>
cd boxing-game
npm install
npm run dev
```

Le serveur de développement inclut l'API et le WebSocket. Ouvrez l'adresse affichée par Vite.

> Le micro n'est accessible que sur `localhost` ou en HTTPS.

## Application mobile

Prérequis : SDK Flutter, puis Android Studio ou Xcode.

```bash
cd mobile
flutter create --platforms=android,ios --project-name iron_ring .
flutter pub get
flutter run
```

Sur iOS, ajoutez dans `ios/Runner/Info.plist` :

```xml
<key>NSMicrophoneUsageDescription</key>
<string>Chat vocal avec votre adversaire</string>
```

L'application se connecte par défaut à `https://boxing.pahae.online` (voir `lib/constants.dart`). Pour utiliser un autre serveur :

```bash
flutter run --dart-define=BASE_URL=https://votre-domaine.com
```

## Commandes

| Action | PC | Mobile |
|---|---|---|
| Se déplacer | `Z` `Q` `S` `D` ou flèches | Joystick |
| Regarder et viser | Souris | Glisser sur l'écran |
| Jab | Clic gauche | **JAB** |
| Cross | Clic droit | **CROSS** |
| Garde | `Shift` (maintenir) | **GARDE** (maintenir) |
| Courir | `Espace` (maintenir) | **COURIR** (maintenir) |
| Micro (en ligne) | `V` | Icône micro |
| Pause | `Échap` | **II** |

## Règles du combat

- Chaque boxeur dispose de 20 points de vie et 20 points d'endurance.
- Le **jab** est rapide (1 dégât). Le **cross** est plus lent mais plus puissant (2 dégâts).
- Une **contre-attaque** bien placée double les dégâts.
- La **garde** réduit les dégâts reçus, mais ralentit les déplacements.
- La fatigue ralentit les frappes : gérez votre endurance.

## Déploiement

```bash
npm run build
npm start
```

Le serveur écoute sur le port `3000` (modifiable avec la variable `PORT`). En production :

- placez-le derrière un reverse proxy **HTTPS** qui transmet les connexions WebSocket sur `/ws` ;
- sauvegardez `server/data/`, qui contient les comptes et les sessions ;
- ajoutez un serveur **TURN** dans `src/voice.jsx` si la voix échoue sur certains réseaux.

## Structure du projet

```
boxing-game/
├── src/            # Client web (moteur de jeu, interface, IA, voix)
├── server/         # API, comptes, salons et relais WebSocket
├── public/         # Ressources statiques
└── mobile/         # Application Flutter
```
