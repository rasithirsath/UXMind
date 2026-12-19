# UX Mind — ML-Powered User Experience Intelligence

**Understand user behavior. Detect friction. Build better digital experiences.**

UX Mind is a machine-learning-powered product experience analytics platform that helps teams understand how users interact with websites, identify potential friction points, analyze browsing sessions, and discover opportunities to improve the user experience.

It combines browser-based interaction tracking, session analytics, friction detection, click heatmaps, and intelligent experience insights in one platform.

---

## 🚀 Key Features

### 1. User Interaction Tracking
- Lightweight JavaScript SDK for website integration.
- Captures page views and click interactions.
- Tracks session IDs and event timestamps.
- Collects interaction metadata for behavioral analysis.
- Sends captured events to the FastAPI backend.

### 2. Session Explorer
- Explore recorded user sessions.
- View session duration and event counts.
- Analyze page views and click activity.
- Inspect individual session timelines.
- Understand how users navigate through a website.

### 3. ML-Powered Friction Detection
- Uses a Scikit-learn Random Forest classification model.
- Analyzes session-level behavioral features.
- Estimates potential user experience friction risk.
- Identifies sessions that may require further investigation.
- Includes a heuristic fallback when the trained model is unavailable.

### 4. Repeated Click Detection
- Detects repeated interactions within a short time window.
- Identifies repeated clicks on the same page and target element.
- Uses behavioral signals to identify possible interaction difficulties.

### 5. Click Heatmaps
- Visualizes where users click on a webpage.
- Stores click coordinates and element information.
- Helps identify interaction patterns and areas of interest.
- Uses a separate SQLite database for heatmap data.

### 6. AI Experience Insights
- Generates evidence-based experience recommendations.
- Uses locally implemented heuristic analysis.
- Highlights potential usability issues and improvement opportunities.
- Connects observed interaction patterns with actionable suggestions.

### 7. Analytics Dashboard
- Provides an overview of captured user activity.
- Displays session and event statistics.
- Helps monitor website interaction patterns.

---

## 🧠 Machine Learning Architecture

UX Mind uses a **Random Forest Classifier** implemented with Scikit-learn to estimate potential session-level friction risk.

### Model Training

The model is trained using a synthetic dataset containing 2,200 generated session records.

| Training Configuration | Value |
|---|---|
| Algorithm | Random Forest Classifier |
| Library | Scikit-learn |
| Training samples | 2,200 |
| Training / Testing split | 80% / 20% |
| Number of estimators | 100 |
| Maximum tree depth | 8 |
| Class weighting | Balanced |
| Random state | 42 |

### Features Used for Prediction

The model uses five session-level features:

| Feature | Description |
|---|---|
| Click Count | Total clicks recorded during a session |
| Rage Click Count | Repeated-click behavioral signals |
| Session Duration | Total session duration |
| Navigation Count | Number of page views or navigation events |
| Form Error Count | Number of detected form-error signals |

### Model Training Workflow

1. Generate synthetic session data using NumPy.
2. Create labels using a predefined friction-signal formula with added random noise.
3. Split the dataset into training and testing sets.
4. Train the Random Forest classifier.
5. Evaluate predictions using Scikit-learn's classification report.
6. Save the trained model using Joblib.
7. Load the model into the FastAPI backend for inference.

### Model Output

The backend uses `predict_proba()` to obtain the predicted probability for the friction-risk class and converts it into a percentage score.

The current risk classification thresholds are:

| Risk Score | Classification |
|---|---|
| Below 25% | Low |
| 25% – 59.9% | Medium |
| 60% and above | High |

**Important:** The current model is a prototype trained on synthetic data. Its predictions demonstrate the end-to-end ML pipeline and should not be interpreted as validated real-world user frustration detection or proven predictive accuracy. Actual classification metrics depend on the training evaluation output.

---

## 🏗️ System Architecture

```text
                  USER WEBSITE
                       |
                       |
              JavaScript Tracking SDK
                       |
                       |
              Capture User Events
                       |
                       v
                FastAPI Backend
                       |
          +------------+------------+
          |            |            |
          v            v            v
      Event Data   Session Data   Heatmap Data
          |            |            |
          v            v            v
       SQLite       Analytics    heatmaps.db
          |
          v
    Feature Extraction
          |
          v
   Random Forest Model
          |
          v
    Friction Risk Score
          |
          v
   Experience Insights
          |
          v
     React Dashboard
```

### Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, TypeScript |
| Backend | Python, FastAPI |
| Machine Learning | Scikit-learn, Random Forest |
| Data Processing | NumPy |
| Model Serialization | Joblib |
| Database | SQLite |
| Tracking | JavaScript SDK |
| Development | Node.js, Python |

---

## 📂 Project Structure

The following is a suggested high-level structure. Adjust the paths to match your actual repository.

```text
UX-Mind/
│
├── backend/
│   ├── app.py
│   ├── models/
│   │   └── friction.joblib
│   ├── train.py
│   ├── requirements.txt
│   ├── uxmind.db
│   └── heatmaps.db
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── demo-site/
│   └── index.html
│
├── .gitignore
└── README.md
```

---

## ⚙️ Installation & Setup

### Prerequisites

Install the following before running UX Mind:

- Python 3.11 or later
- Node.js and npm
- Git

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd UX-Mind
```

### 2. Set Up the Backend

Navigate to the backend directory:

```bash
cd backend
```

Create a Python virtual environment:

```bash
python -m venv venv
```

Activate it on Windows:

```bash
venv\Scripts\activate
```

Install the required dependencies:

```bash
pip install -r requirements.txt
```

### 3. Train the Machine Learning Model

If the trained model is not already available, execute:

```bash
python train.py
```

The training script generates the synthetic dataset, trains the Random Forest classifier, evaluates the model, and saves it to:

```text
backend/models/friction.joblib
```

### 4. Start the Backend

From the `backend/` directory:

```bash
uvicorn app:app --reload --port 8000
```

Backend API:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### 5. Set Up the Frontend

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Frontend:

```text
http://localhost:5173
```

### 6. Start the Demo Website

Open another terminal:

```bash
cd demo-site
```

Start the local server:

```bash
python -m http.server 5500
```

Open:

```text
http://localhost:5500
```

The demo website can be used to test the UX Mind tracking SDK and generate sample interaction data.

---

## 🔌 API Endpoints

The backend provides endpoints for event collection, session analytics, friction analysis, heatmaps, and insights.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/events` | Ingest website interaction events |
| GET | `/api/analytics/sessions` | Retrieve recorded sessions |
| GET | `/api/analytics/sessions-summary` | Retrieve session summaries |
| GET | `/api/analytics/sessions/{session_id}` | Retrieve individual session details |
| GET | `/api/analytics/friction` | Retrieve friction analysis |
| GET | `/api/analytics/friction/{session_id}` | Analyze friction for a specific session |
| GET | `/api/analytics/overview` | Retrieve analytics overview |
| GET | `/api/analytics/heatmaps` | Retrieve heatmap information |
| GET | `/api/analytics/insights` | Retrieve experience insights |
| GET | `/api/analytics/insights/{page_path}` | Retrieve insights for a specific page |

SDK resources:

```text
/sdk/uxmind.js
/sdk/heatmap.js
```

---

## 🔍 How UX Mind Works

**Step 1 — Data Collection**

The JavaScript SDK captures website interaction events, including clicks and page views, along with session identifiers and timestamps.

**Step 2 — Event Processing**

The FastAPI backend receives the events and stores them in the SQLite database.

**Step 3 — Session Analysis**

Events are grouped by session to calculate behavioral metrics such as click counts, navigation activity, and session duration.

**Step 4 — Feature Engineering**

The backend extracts five features required by the Random Forest model.

**Step 5 — ML Inference**

The trained model estimates the potential friction risk based on the extracted session features.

**Step 6 — Visualization & Insights**

The React dashboard presents session analytics, friction analysis, heatmaps, and experience recommendations.

---

## 🛡️ Privacy & Data Considerations

UX Mind is designed to analyze interaction behavior rather than collect sensitive user information.

When integrating the SDK:
- Do not capture passwords.
- Do not capture payment information.
- Do not collect typed form values.
- Avoid collecting personally identifiable or sensitive information.
- Apply appropriate consent and privacy requirements before tracking real users.

---

## ⚠️ Current Limitations

- The friction model is trained using synthetic data rather than real-world labeled sessions.
- ML predictions are experimental and require validation against real user behavior.
- Experience insights are generated through local heuristic logic, not an external generative AI model.
- Heatmap data is stored separately from the primary event database.
- UX Mind is currently a local development project and is not deployed as a production service.

---

## 🎯 Project Objective

The goal of UX Mind is to make website experience analytics more intelligent by combining behavioral event tracking, machine learning, and actionable insights.

Instead of simply showing what users do, UX Mind aims to help identify where users may experience difficulties and which areas deserve further investigation.

---

## 👨‍💻 Development

Built using Python, Scikit-learn, FastAPI, React, TypeScript, and SQLite.

**UX Mind — ML-Powered User Experience Intelligence.**

---

## 📄 License

Add your preferred open-source license before distributing this project. If no license is included, the repository's default copyright protections apply.
