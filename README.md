# UX Mind local starter

Requires Python 3.11+ and Node.js 20+. No Docker, hosting, or paid APIs.

Backend PowerShell:
```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python train.py
uvicorn app:app --reload --port 8000
```
Frontend in another terminal:
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. API docs: http://localhost:8000/docs.

Open demo-site/index.html through a local web server (`python -m http.server 5500`) and interact with it. Synthetic training data is for demonstrating the pipeline only; scores are experimental, not validated probabilities or evidence of emotion. Never capture passwords, payment details, typed values, or sensitive data.