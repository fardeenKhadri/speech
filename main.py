import os
import base64
import uuid
from flask import Flask, request, jsonify, render_template
from dotenv import load_dotenv
from google import genai
from google.genai.errors import ClientError

# ================== SETUP ==================
load_dotenv()

app = Flask(__name__)
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

MODEL = "models/gemini-2.5-flash"
DEFAULT_SESSION_ID = "default_user"

# Ensure temp directory exists
TEMP_DIR = os.path.join("static", "temp")
os.makedirs(TEMP_DIR, exist_ok=True)

# In-memory session store
SESSIONS = {}

# ================== HELPERS ==================
def to_b64(file):
    return base64.b64encode(file.read()).decode()

# ================== ROUTES ==================

@app.route("/")
def index():
    return render_template("index.html")

# --------- AUDIO → TEXT (no image, no session) ----------
@app.route("/transcribe", methods=["POST"])
def transcribe():
    try:
        audio = request.files.get("audio")
        image = request.files.get("image")
        session_id = request.form.get("session_id", DEFAULT_SESSION_ID)

        if session_id not in SESSIONS:
            SESSIONS[session_id] = {"contents": [], "image_path": None}

        # 1. Speech → Text
        audio_b64 = to_b64(audio)
        transcript_resp = client.models.generate_content(
            model=MODEL,
            contents=[{
                "role": "user",
                "parts": [
                    {"text": "Transcribe the spoken audio accurately."},
                    {"inline_data": {"mime_type": "audio/webm", "data": audio_b64}}
                ]
            }]
        )
        transcript = transcript_resp.text.strip()

        # 2. Add transcript to history
        SESSIONS[session_id]["contents"].append({
            "role": "user",
            "parts": [{"text": transcript}]
        })

        # 3. Handle image if provided (Automatic capture)
        if image:
            image_b64 = to_b64(image)
            image_filename = f"{session_id}_auto.jpg"
            image_path = os.path.join(TEMP_DIR, image_filename)
            image.seek(0)
            image.save(image_path)
            SESSIONS[session_id]["image_path"] = image_path
            
            # Insert/Replace image in the current prompt context
            # For simplicity, we add it to the latest user part if it's not there
            SESSIONS[session_id]["contents"][-1]["parts"].append({
                "inline_data": {"mime_type": "image/jpeg", "data": image_b64}
            })

        # 4. Ask Gemini with full context
        response = client.models.generate_content(
            model=MODEL,
            contents=SESSIONS[session_id]["contents"]
        )

        SESSIONS[session_id]["contents"].append({
            "role": "model",
            "parts": [{"text": response.text}]
        })

        return jsonify({
            "transcript": transcript,
            "response": response.text,
            "image_url": f"/static/temp/{session_id}_auto.jpg" if image else None
        })

    except ClientError as e:
        return jsonify({"error": str(e)}), 500


# --------- START IMAGE-AWARE CHAT SESSION ----------
@app.route("/start_chat", methods=["POST"])
def start_chat():
    try:
        image = request.files["image"]
        prompt = request.form.get("prompt", "Describe what you see.")

        image_b64 = to_b64(image)
        session_id = str(uuid.uuid4())

        contents = [{
            "role": "user",
            "parts": [
                {
                    "inline_data": {
                        "mime_type": "image/jpeg",
                        "data": image_b64
                    }
                },
                {"text": prompt}
            ]
        }]

        response = client.models.generate_content(
            model=MODEL,
            contents=contents
        )

        # Save image temporarily for UI visualization
        image_filename = f"{session_id}.jpg"
        image_path = os.path.join(TEMP_DIR, image_filename)
        
        # Reset file pointer and save
        image.seek(0)
        image.save(image_path)

        # Save full context
        SESSIONS[session_id] = {
            "contents": contents + [{
                "role": "model",
                "parts": [{"text": response.text}]
            }],
            "image_path": image_path
        }

        return jsonify({
            "session_id": session_id,
            "response": response.text,
            "image_url": f"/static/temp/{image_filename}"
        })

    except ClientError as e:
        return jsonify({"error": str(e)}), 500


# --------- VOICE CHAT (image-aware OR general) ----------
@app.route("/chat_voice", methods=["POST"])
def chat_voice():
    try:
        session_id = request.form["session_id"]
        audio = request.files["audio"]

        if session_id not in SESSIONS:
            return jsonify({"error": "Invalid session"}), 400

        audio_b64 = to_b64(audio)

        # 1. Speech → Text
        transcript_resp = client.models.generate_content(
            model=MODEL,
            contents=[{
                "role": "user",
                "parts": [
                    {
                        "inline_data": {
                            "mime_type": "audio/webm",
                            "data": audio_b64
                        }
                    },
                    {"text": "Transcribe the spoken audio accurately."}
                ]
            }]
        )

        transcript = transcript_resp.text.strip()

        # 2. Append user text
        SESSIONS[session_id].append({
            "role": "user",
            "parts": [{"text": transcript}]
        })

        # 3. Ask Gemini with full context (image already included)
        response = client.models.generate_content(
            model=MODEL,
            contents=SESSIONS[session_id]["contents"]
        )

        SESSIONS[session_id]["contents"].append({
            "role": "model",
            "parts": [{"text": response.text}]
        })

        return jsonify({
            "transcript": transcript,
            "response": response.text
        })

    except ClientError as e:
        return jsonify({"error": str(e)}), 500

# ================== RUN ==================
if __name__ == "__main__":
    print("Flask multimodal app running")
    app.run(debug=True)
