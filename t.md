📘 Cahier des Charges
Projet : Maintenance Prédictive des Pannes Industrielles (Machine Learning)
1. 📌 Contexte du projet

Dans un environnement industriel, les pannes de machines entraînent des pertes financières importantes, des arrêts de production et une baisse de performance.

Ce projet vise à développer un système intelligent basé sur le Machine Learning permettant de prédire les pannes avant leur apparition, afin d’optimiser la maintenance et réduire les coûts.

2. 🎯 Objectifs
🎯 Objectif principal
Anticiper les pannes des machines industrielles à partir de données issues de capteurs.
🎯 Objectifs spécifiques
Analyser les données historiques des machines
Construire des variables pertinentes (feature engineering)
Développer un modèle de Machine Learning performant
Détecter les pannes ou anomalies potentielles
Fournir une interface de visualisation et de prédiction
3. 📊 Périmètre du projet
✅ Inclus :
Analyse des données industrielles
Prétraitement et feature engineering
Modélisation Machine Learning
Prédiction de panne (classification ou estimation du RUL)
Développement d’un dashboard de suivi
❌ Exclu :
Maintenance physique des machines
Installation réelle de capteurs IoT (simulation uniquement)
4. 📂 Description des données
🆔 Identifiants
udi : identifiant unique de chaque enregistrement
→ non utile pour le modèle (peut être supprimé après analyse)
product_id : identifiant de la machine ou du produit
→ utile pour l’analyse, mais souvent encodé ou supprimé
⚙️ Variables machine (features principales)
🌡️ air_temperature : température ambiante
→ influence le risque de surchauffe
🔥 process_temperature : température interne du processus
→ indicateur clé de surchauffe
🔄 rotational_speed (rpm) : vitesse de rotation
→ liée à l’usure et aux vibrations
⚡ torque : couple moteur
→ mesure l’effort mécanique
🧰 tool_wear : usure de l’outil
→ très important pour prédire une panne progressive
🚨 Variable cible (Target)
machine_failure
0 = fonctionnement normal
1 = panne

👉 Variable principale pour un problème de classification

🔍 Types de pannes (multi-label)

Ces colonnes décrivent les causes possibles de panne :

twf → Tool Wear Failure
hdf → Heat Dissipation Failure
pwf → Power Failure
osf → Overstrain Failure
rnf → Random Failure

👉 Ces variables peuvent être utilisées pour une analyse multi-label ou explicative, mais ne sont pas toujours la target principale.

5. 🧠 Approche Machine Learning
🎯 Types de problèmes possibles
🔹 Classification
Prédire : panne (1) / normal (0)
🔹 Régression
Estimer le temps restant avant panne (RUL)
🔹 Détection d’anomalies
Isolation Forest
Autoencoder
🤖 Algorithmes envisagés
Random Forest
XGBoost / LightGBM
Réseaux de neurones (LSTM pour séries temporelles)
6. ⚙️ Architecture du système
Capteurs / Données simulées
        ↓
Prétraitement & Feature Engineering
        ↓
Modèle Machine Learning
        ↓
API (Flask / FastAPI)
        ↓
Dashboard Web (React / HTML/CSS/JS)
7. 📈 Livrables attendus
Dataset nettoyé et préparé
Notebook d’analyse exploratoire (EDA)
Modèle ML entraîné et évalué
API de prédiction
Dashboard interactif
Documentation du projet