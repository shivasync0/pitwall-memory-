# F1 Pit Wall Strategy Intelligence Dashboard

An editorial-grade, light-themed Swiss-grid strategy dashboard that retrieves live-timing F1 telemetry data via **FastF1** and builds a strategy knowledge graph utilizing **Cognee Local Graph Memory**.

![F1 Pit Wall Strategy Dashboard](hero.png)

## 🏁 Key Features

1. **Swiss-Grid Editorial Stint Timeline**
   - High-contrast, clean grid layout.
   - Client-side dynamic SVG timeline scaling to session lap counts.
   - Accented exclusively by F1 compound colors:
     - **Soft:** Red (`#E10600`)
     - **Medium:** Yellow (`#FFD100`)
     - **Hard:** White border / Light Gray fill (`#FFFFFF` on light backgrounds)
     - **Intermediate:** Green (`#00A852`)
     - **Wet:** Blue (`#005AFF`)

2. **Cognee Graph Strategy Recall**
   - Query F1 session weather, stint strategies, and key race control incident history (safety cars, red flags) using natural language.
   - Employs **meta-llama/llama-4-scout-17b-16e-instruct** to dynamically index, build, and retrieve semantic facts.

3. **Strategic Feedback Loop Logger**
   - Captures calls and race decisions.
   - Commits outcome reports into the local graph database memory, enabling an optimization loop.

---

## 🛠️ Installation & Setup

### 1. Prerequisites
- Python 3.10+
- Node.js 18+

### 2. Backend Setup
1. Create a Python virtual environment and activate it:
   ```bash
   python -m venv venv
   source venv/bin/activate # On Windows: .\venv\Scripts\activate
   ```
2. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Set up the environment variables in a `.env` file in the root directory:
   ```env
   LLM_PROVIDER=openai
   LLM_MODEL=openai/meta-llama/llama-4-scout-17b-16e-instruct
   LLM_ENDPOINT=https://api.groq.com/openai/v1
   LLM_API_KEY=YOUR_GROQ_API_KEY
   LLM_INSTRUCTOR_MODE=json_mode
   ```
4. Run the data ingestion script to build the local strategy graph database:
   ```bash
   python ingest.py
   ```
5. Start the FastAPI backend:
   ```bash
   python -m uvicorn main:app --reload --port 8000
   ```

### 3. Frontend Setup
1. Navigate to the `frontend/` directory:
   ```bash
   cd frontend
   ```
2. Install frontend dependencies:
   ```bash
   npm install
   ```
3. Start the Next.js App Router dev server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.
