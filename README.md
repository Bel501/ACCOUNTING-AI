# ACCOUNTING AI AGENT — Tunisia

Plateforme SaaS d'automatisation comptable par agents IA conçue pour les cabinets comptables et PME en Tunisie (précision en millimes `TND`, gestion TVA `19% / 13% / 7% / 0%`, timbre fiscal `1.000 TND`, retenue à la source mensuelle et archivage légal 10 ans).

## Fonctionnalités principales

- **Pipeline multi-agents IA** :
  1. **Extraction OCR & structuration de factures** (PDF, JPG, PNG, CSV, TXT en FR / AR / EN).
  2. **Rapprochement bancaire** entre factures et relevés bancaires tunisiens (CSV / Excel).
  3. **Détection d'anomalies comptables** (TVA atypique, doublons, matricule fiscal manquant, écarts HT + TVA + Timbre vs TTC).
  4. **Assistant RAG multilingue** (Français, Arabe, Derja tunisienne, Anglais) avec citations vérifiables.
  5. **Synthèse financière CFO & Déclarations mensuelles TVA / Retenue à la source** calculées exclusivement sur les écritures validées.
- **Validation humaine obligatoire & RBAC multi-tenant** (`cabinet_admin`, `accountant`, `collaborator`, `read_only`).
- **Exports Excel (`.xlsx`) & PDF** et archivage documentaire chiffré (SHA-256 + conservation 10 ans).
- **Pages légales & conformité** : Mentions légales, CGU et politique de confidentialité (INPDP / RGPD).

## Stack technique

- **Frontend** : React 19, TypeScript, Vite, Tailwind CSS v4, Three.js
- **Backend** : Node.js, Express, `@google/genai`
- **Base de données & Authentification** : Firebase (Firestore, Auth, Storage)

## Installation & démarrage local

1. Installer les dépendances :
   ```bash
   npm install
   ```
2. Copier `.env.example` vers `.env` et renseigner vos clés privées (`GEMINI_API_KEY`, `APP_URL`, `VITE_FIREBASE_*`, ainsi que `KONNECT_*` si activé). Optionnellement, vous pouvez aussi copier `firebase.config.example.json` vers `firebase.config.json`. Les fichiers `.env*` et `firebase.config.json` sont ignorés par Git pour rester privés sur GitHub.
3. Lancer le serveur de développement :
   ```bash
   npm run dev
   ```
4. Compiler pour la production :
   ```bash
   npm run build
   npm start
   ```

## Tests & vérification

```bash
npm run lint
npx tsx --test src/server/aiAgents.test.ts src/lib/Client.test.ts src/utils/*.test.ts src/lib/i18n.test.ts firestore.rules.test.ts
```
