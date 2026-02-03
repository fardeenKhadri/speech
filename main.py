import os
import uuid
from flask import Flask, request, jsonify, render_template
from dotenv import load_dotenv
from google import genai
from google.genai.errors import ClientError

# ================== SETUP ==================
load_dotenv()

app = Flask(__name__)
MODEL = "gemini-2.5-flash" # Optimized for speed and intelligence
DEFAULT_SESSION_ID = "default_user"

SYSTEM_PROMPT = """You are MINDSTREAM, assume yourself to be ahuman.
You are a helpful assistant.Answer short and precise.
"""

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY"),
    http_options={'api_version': 'v1alpha'}
)

# In-memory session store
# Structure: { session_id: [ {role: "user", parts: [{text: "..."}]}, ... ] }
SESSIONS = {}

# ================== ROUTES ==================

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/chat", methods=["POST"])
def chat():
    try:
        data = request.json
        user_text = data.get("message")
        session_id = data.get("session_id", DEFAULT_SESSION_ID)

        if not user_text:
            return jsonify({"error": "No message provided"}), 400

        if session_id not in SESSIONS:
            SESSIONS[session_id] = []

        # 1. Add user message to history
        user_message = {
            "role": "user",
            "parts": [{"text": user_text}]
        }
        SESSIONS[session_id].append(user_message)

        # 2. Generate response with full history
        response = client.models.generate_content(
            model=MODEL,
            contents=SESSIONS[session_id],
            config={
                "system_instruction": SYSTEM_PROMPT
            }
        )

        model_text = response.text

        # 3. Add model response to history
        model_message = {
            "role": "model",
            "parts": [{"text": model_text}]
        }
        SESSIONS[session_id].append(model_message)

        return jsonify({
            "response": model_text,
            "session_id": session_id
        })

    except ClientError as e:
        return jsonify({"error": str(e)}), 500
    except Exception as e:
        return jsonify({"error": "An unexpected error occurred: " + str(e)}), 500

# ================== RUN ==================
if __name__ == "__main__":
    print("MINDSTREAM: Neural Interface Online")
    app.run(debug=True)
