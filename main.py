import os
import uuid
import io
from PIL import Image
from flask import Flask, request, jsonify, render_template
from dotenv import load_dotenv
from google import genai
from google.genai import types
from google.genai.errors import ClientError

# ================== SETUP ==================
load_dotenv()

app = Flask(__name__)
MODEL = "gemini-2.5-flash" 
DEFAULT_SESSION_ID = "default_user"

SYSTEM_PROMPT = """You are MINDSTREAM, assume yourself to be ahuman.
You are a helpful assistant.Answer short and precise.
"""

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY"),
    http_options={'api_version': 'v1alpha'}
)

# In-memory session store
# Structure: { session_id: [ types.Content, ... ] }
SESSIONS = {}

# ================== ROUTES ==================

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/chat", methods=["POST"])
def chat():
    try:
        # Handle multipart form data for images
        if request.content_type.startswith('multipart/form-data'):
            user_text = request.form.get("message")
            session_id = request.form.get("session_id", DEFAULT_SESSION_ID)
            image_file = request.files.get("image")
        else:
            data = request.json
            user_text = data.get("message")
            session_id = data.get("session_id", DEFAULT_SESSION_ID)
            image_file = None

        if not user_text and not image_file:
            return jsonify({"error": "No message or image provided"}), 400

        if session_id not in SESSIONS:
            SESSIONS[session_id] = []

        # 1. Add user message to history using types.Content
        user_parts = []
        if user_text:
            user_parts.append(types.Part(text=user_text))
        
        if image_file:
            # Convert file to bytes and get mime type
            img_bytes = image_file.read()
            mime_type = image_file.content_type or "image/jpeg"
            user_parts.append(types.Part(inline_data=types.Blob(data=img_bytes, mime_type=mime_type)))

        user_message = types.Content(
            role="user",
            parts=user_parts
        )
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
        model_message = types.Content(
            role="model",
            parts=[types.Part(text=model_text)]
        )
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
